import "dotenv/config";
import { Worker } from "bullmq";
import { QUEUE_DEPLOYMENTS } from "@mcp-builder/shared";
import http from "http";
import { URL } from "url";

const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";
const platformApi = process.env.PLATFORM_API_URL || "http://localhost:4001";
const runtimeHost = process.env.RUNTIME_HOST || "http://localhost";
const gatewayPort = Number(process.env.RUNTIME_PORT || process.env.RUNTIME_PORT_START || 9100);
const webhookSecret = process.env.DEPLOYMENT_WEBHOOK_SECRET || "";

const deployments = new Map<string, { handler: Handler; info: string }>();
let gatewayServer: http.Server | null = null;

interface JobData {
  deploymentId: string;
  projectId: string;
  snapshotId: string;
  runtime: string;
  entryPoint: string;
  files: { path: string; content: string }[];
}

type Handler = (req: http.IncomingMessage, res: http.ServerResponse) => Promise<void> | void;

const log = (...args: any[]) => console.log("[build-worker]", ...args);

async function updateStatus(deploymentId: string, projectId: string, body: any) {
  await fetch(`${platformApi}/projects/${projectId}/deployments/${deploymentId}/status`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-webhook-secret": webhookSecret },
    body: JSON.stringify(body)
  });
}

function sanitizeEntry(content: string): string {
  // drop import lines and common export patterns
  let sanitized = content
    .replace(/^import[^\n]*$/gm, "")
    .replace(/export\s+const\s+handle\s*=\s*/g, "const handle = ")
    .replace(/export\s+async\s+function\s+handle/g, "async function handle")
    .replace(/export\s+function\s+handle/g, "function handle")
    .replace(/export\s+default\s+async\s+function\s+handle/g, "async function handle")
    .replace(/export\s+default\s+function\s+handle/g, "function handle")
    .replace(/export\s+default\s+handle\s*;/g, "handle;");
  sanitized += "\nif (typeof handle !== 'undefined') { globalThis.handle = globalThis.handle || handle; module.exports.handle = module.exports.handle || handle; exports.handle = exports.handle || handle; }";
  return sanitized;
}

function buildHandler(entryContent: string): Handler {
  const sanitized = sanitizeEntry(entryContent);
  return async (req, res) => {
    try {
      const exports: any = {};
      const module = { exports } as any;
      const fn = new Function(
        "require",
        "module",
        "exports",
        "req",
        "res",
        `${sanitized}; return module.exports.handle || exports.handle || globalThis.handle;`
      );
      const handle = fn(require, module, exports, req, res);
      if (typeof handle !== "function") {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end("No handler found in entry file");
        return;
      }
      const result = await handle(req, res);
      if (!res.writableEnded) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(typeof result === "string" ? result : JSON.stringify(result ?? {}));
      }
    } catch (err: any) {
      log("handler error", err?.message);
      if (!res.writableEnded) {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end(err?.message || "handler error");
      }
    }
  };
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
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Deployment not found");
  });
  gatewayServer.listen(gatewayPort, () => {
    log(`Runtime gateway listening on ${runtimeHost}:${gatewayPort}`);
  });
}

function findEntryFile(files: { path: string; content: string }[], entryPoint: string): string | null {
  const normalized = entryPoint.replace(/^\.\//, "");
  const direct = files.find((f) => f.path === normalized || f.path === entryPoint);
  if (direct) return direct.content;
  return null;
}

async function processJob(job: { data: JobData; id?: string }) {
  const { deploymentId, projectId, entryPoint, files } = job.data;
  const logPrefix = `[deploy ${deploymentId}]`;
  log(`Job received ${deploymentId} for project ${projectId}`);
  await updateStatus(deploymentId, projectId, { status: "building", buildLogs: `${logPrefix} building...` });

  ensureGatewayServer();
  log("Ensured gateway server active");

  await new Promise((res) => setTimeout(res, 400));
  await updateStatus(deploymentId, projectId, { status: "deploying", buildLogs: `${logPrefix} launching runtime...` });

  const entryContent = findEntryFile(files, entryPoint);
  if (!entryContent) {
    log("Entry file not found", entryPoint);
    await updateStatus(deploymentId, projectId, { status: "failed", error: "Entry file not found" });
    throw new Error("Entry file not found");
  }

  try {
    const handler = buildHandler(entryContent);
    deployments.set(deploymentId, { handler, info: entryPoint });
    log(`Deployment ${deploymentId} mounted at ${runtimeHost}:${gatewayPort}/${deploymentId}`);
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
