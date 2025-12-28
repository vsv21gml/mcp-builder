import "dotenv/config";
import { Worker } from "bullmq";
import { QUEUE_DEPLOYMENTS } from "@mcp-builder/shared";
import http from "http";
import { URL } from "url";
import path from "path";
import os from "os";
import fs from "fs";
import { exec } from "child_process";
import { promisify } from "util";
import { build } from "esbuild";

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
const platformApi = process.env.PLATFORM_API_URL || "http://localhost:4001";
const runtimeHost = process.env.RUNTIME_HOST || "http://localhost";
const gatewayPort = Number(process.env.RUNTIME_PORT || process.env.RUNTIME_PORT_START || 9100);
const webhookSecret = process.env.DEPLOYMENT_WEBHOOK_SECRET || "";
const bootstrapIntervalMs = 30000;

const deployments = new Map<string, { handler: Handler; info: string; projectId: string }>();
let gatewayServer: http.Server | null = null;
const execAsync = promisify(exec);
const tmpRoot = path.join(os.tmpdir(), "mcp-builder");
fs.mkdirSync(tmpRoot, { recursive: true });
const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
const logMounted = (prefix: string) => log(`${prefix} deployments mounted: ${Array.from(deployments.keys()).join(", ") || "none"}`);

interface JobData {
  deploymentId: string;
  projectId: string;
  snapshotId: string;
  runtime: string;
  entryPoint: string;
  files: { path: string; content: string }[];
}

type Handler = (req: http.IncomingMessage, res: http.ServerResponse) => Promise<void> | void;

type Snapshot = {
  id: string;
  projectId: string;
  entryPoint: string;
  runtime: string;
  files: { path: string; content: string }[] | Record<string, any>;
};

type Deployment = {
  id: string;
  projectId: string;
  snapshotId: string;
  status: string;
  endpointUrl?: string | null;
  buildLogs?: string | null;
  createdAt?: string;
  version?: number;
};

type Project = { id: string };

const log = (...args: any[]) => console.log("[build-worker]", ...args);

async function updateStatus(deploymentId: string, projectId: string, body: any) {
  await fetch(`${platformApi}/projects/${projectId}/deployments/${deploymentId}/status`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-webhook-secret": webhookSecret },
    body: JSON.stringify(body)
  });
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  log("fetch", url);
  const res = await fetch(url, init);
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  const body = await res.json();
  return (body as any)?.data ?? (body as any);
}

function ensureGatewayServer() {
  if (gatewayServer) return;
  gatewayServer = http.createServer(async (req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    const seg = url.pathname.split("/").filter(Boolean)[0];
    if (seg && deployments.has(seg)) {
      log(`incoming request for deployment ${seg} -> ${url.pathname}`);
      await deployments.get(seg)!.handler(req!, res!);
      return;
    }
    log(`gateway 404 ${url.pathname}`);
    logMounted("gateway 404");
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Deployment not found");
  });
  gatewayServer.listen(gatewayPort, () => {
    log(`Runtime gateway listening on ${runtimeHost}:${gatewayPort}`);
  });
}

function safeResolve(workdir: string, filePath: string) {
  const cleaned = filePath.replace(/^([/\\])+/g, "").replace(/^\.\//, "");
  const abs = path.resolve(workdir, cleaned);
  if (!abs.startsWith(workdir)) throw new Error("Invalid file path");
  return abs;
}

async function prepareWorkdir(deploymentId: string, files: { path: string; content: string }[]) {
  const workdir = path.join(tmpRoot, deploymentId);
  await fs.promises.rm(workdir, { recursive: true, force: true });
  await fs.promises.mkdir(workdir, { recursive: true });

  let hasPackageJson = false;
  for (const file of files) {
    const target = safeResolve(workdir, file.path);
    await fs.promises.mkdir(path.dirname(target), { recursive: true });
    await fs.promises.writeFile(target, file.content ?? "", "utf8");
    if (path.basename(target) === "package.json") hasPackageJson = true;
  }

  return { workdir, hasPackageJson };
}

async function installDependencies(workdir: string, hasPackageJson: boolean, logPrefix: string) {
  if (!hasPackageJson) {
    log(`${logPrefix} no package.json provided, skipping npm install`);
    return;
  }
  const lockExists = fs.existsSync(path.join(workdir, "package-lock.json"));
  const args = lockExists ? ["ci", "--omit=dev", "--ignore-scripts"] : ["install", "--omit=dev", "--ignore-scripts"];
  const cmd = `${npmCmd} ${args.join(" ")}`;
  log(`${logPrefix} installing dependencies (${cmd}) in ${workdir}`);
  try {
    const { stdout, stderr } = await execAsync(cmd, { cwd: workdir, shell: true } as any);
    if (stdout) log(`${logPrefix} npm stdout: ${stdout}`);
    if (stderr) log(`${logPrefix} npm stderr: ${stderr}`);
  } catch (err: any) {
    log(`${logPrefix} npm install failed`, err?.message);
    throw new Error(`npm install failed: ${err?.message || "unknown error"}`);
  }
}

async function bundleEntry(workdir: string, entryPoint: string) {
  const entryAbs = safeResolve(workdir, entryPoint);
  if (!fs.existsSync(entryAbs)) {
    throw new Error(`Entry file not found: ${entryPoint}`);
  }
  const outFile = path.join(workdir, "dist", "bundle.js");
  await fs.promises.mkdir(path.dirname(outFile), { recursive: true });

  await build({
    entryPoints: [entryAbs],
    bundle: true,
    platform: "node",
    target: ["node18"],
    format: "cjs",
    outfile: outFile,
    sourcemap: "inline",
    logLevel: "silent"
  });

  return outFile;
}

function buildHandlerFromBundle(bundlePath: string, deploymentId: string, projectId: string, logPrefix: string): Handler {
  delete require.cache[bundlePath];
  const mod = require(bundlePath);
  const handle = mod?.handle || mod?.default || (mod?.default && mod.default.handle);

  if (typeof handle !== "function") {
    throw new Error("No exported handle function found in bundle");
  }

  return async (req, res) => {
    const originalLog = console.log;
    const captured: string[] = [];
    console.log = (...args: any[]) => {
      const line = args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" ");
      captured.push(line);
      originalLog.apply(console, ["[deployment]", deploymentId, ...args]);
    };

    try {
      const result = await handle(req, res);
      if (!res.writableEnded) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(typeof result === "string" ? result : JSON.stringify(result ?? {}));
      }
    } catch (err: any) {
      log("handler error", err?.message);
      captured.push(`error: ${err?.message || "handler error"}`);
      if (!res.writableEnded) {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end(err?.message || "handler error");
      }
    } finally {
      console.log = originalLog;
      if (captured.length) {
        try {
          await updateStatus(deploymentId, projectId, { buildLogs: `${logPrefix} ${captured.join("\n")}` });
        } catch (err: any) {
          log("failed to push runtime logs", err?.message);
        }
      }
    }
  };
}

function normalizeFiles(files: Snapshot["files"]): { path: string; content: string }[] {
  if (Array.isArray(files)) return files as any;
  return Object.entries(files || {}).map(([path, content]) => ({ path, content: String(content) }));
}

async function restoreDeployment(dep: Deployment, snapshot: Snapshot) {
  const logPrefix = `[restore ${dep.id}]`;
  try {
    if (deployments.has(dep.id)) {
      log(`${logPrefix} already mounted, skipping restore`);
      return;
    }
    const files = normalizeFiles(snapshot.files);
    const { workdir, hasPackageJson } = await prepareWorkdir(dep.id, files);
    await installDependencies(workdir, hasPackageJson, logPrefix);
    const bundlePath = await bundleEntry(workdir, snapshot.entryPoint);
    const handler = buildHandlerFromBundle(bundlePath, dep.id, dep.projectId, logPrefix);
    deployments.set(dep.id, { handler, info: snapshot.entryPoint, projectId: dep.projectId });
    await updateStatus(dep.id, dep.projectId, {
      status: "active",
      endpointUrl: `${runtimeHost}:${gatewayPort}/${dep.id}`,
      buildLogs: `${logPrefix} restored`
    });
    log(`Restored deployment ${dep.id} at ${runtimeHost}:${gatewayPort}/${dep.id}`);
    logMounted("after restore");
  } catch (err: any) {
    log(`Failed to restore deployment ${dep.id}`, err?.message);
    try {
      await updateStatus(dep.id, dep.projectId, { status: "failed", error: err?.message || "restore failed" });
    } catch {}
  }
}

async function bootstrapActiveDeployments() {
  log("bootstrap: start");
  try {
    const projects = await fetchJson<Project[]>(`${platformApi}/projects`);
    log(`bootstrap: projects ${projects.length}`);
    for (const project of projects) {
      try {
        const [deploys, snaps] = await Promise.all([
          fetchJson<Deployment[]>(`${platformApi}/projects/${project.id}/deployments`),
          fetchJson<Snapshot[]>(`${platformApi}/projects/${project.id}/snapshots`)
        ]);
        const snapMap = new Map(snaps.map((s) => [s.id, s]));
        const active = deploys.filter((d) => d.status === "active");
        log(`bootstrap project ${project.id}: active ${active.length}, snaps ${snaps.length}`);
        for (const dep of active) {
          const snap = snapMap.get(dep.snapshotId);
          if (!snap) {
            log(`bootstrap project ${project.id}: snapshot not found for dep ${dep.id}`);
            continue;
          }
          await restoreDeployment(dep, snap);
        }
      } catch (err: any) {
        log(`bootstrap project ${project.id} failed`, err?.message);
      }
    }
  } catch (err: any) {
    log("bootstrapActiveDeployments failed", err?.message);
  }
  logMounted("bootstrap done");
}

async function processJob(job: { data: JobData; id?: string }) {
  const { deploymentId, projectId, entryPoint, files } = job.data;
  const logPrefix = `[deploy ${deploymentId}]`;
  log(`Job received ${deploymentId} for project ${projectId}`);
  await updateStatus(deploymentId, projectId, { status: "building", buildLogs: `${logPrefix} building...` });

  ensureGatewayServer();
  log("Ensured gateway server active");

  await new Promise((res) => setTimeout(res, 400));
  await updateStatus(deploymentId, projectId, { status: "deploying", buildLogs: `${logPrefix} preparing build env...` });

  const { workdir, hasPackageJson } = await prepareWorkdir(deploymentId, files);

  try {
    await installDependencies(workdir, hasPackageJson, logPrefix);
    const bundlePath = await bundleEntry(workdir, entryPoint);
    const handler = buildHandlerFromBundle(bundlePath, deploymentId, projectId, logPrefix);
    deployments.set(deploymentId, { handler, info: entryPoint, projectId });
    log(`Deployment ${deploymentId} bundled and mounted at ${runtimeHost}:${gatewayPort}/${deploymentId}`);
    logMounted("after deploy");
  } catch (err: any) {
    log("Handler build failed", err?.message);
    await updateStatus(deploymentId, projectId, { status: "failed", error: err?.message || "handler build failed" });
    throw err;
  }

  const endpointUrl = `${runtimeHost}:${gatewayPort}/${deploymentId}`;
  await updateStatus(deploymentId, projectId, {
    status: "active",
    endpointUrl,
    buildLogs: `${logPrefix} deployed to ${endpointUrl}`
  });
  log(`Deployment ${deploymentId} active at ${endpointUrl}`);
}

ensureGatewayServer();
bootstrapActiveDeployments();
setInterval(bootstrapActiveDeployments, bootstrapIntervalMs);

const worker = new Worker<JobData>(
  QUEUE_DEPLOYMENTS,
  async (job) => {
    try {
      await processJob(job);
    } catch (err: any) {
      await updateStatus(job.data.deploymentId, job.data.projectId, {
        status: "failed",
        error: err?.message || "unknown error"
      });
      log("Job failed", err?.message);
      throw err;
    }
  },
  { connection: { url: redisUrl } }
);

worker.on("completed", (job) => {
  log(`Deployment job ${job.id} completed`);
});

worker.on("failed", (job, err) => {
  log(`Deployment job ${job?.id} failed`, err?.message);
});
