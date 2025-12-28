import express from "express";
import http from "http";
import { WebSocketServer } from "ws";

const app = express();
app.use(express.json({ limit: "2mb" }));
// UTF-8 enforce + simple request logging
app.use((req, res, next) => {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  console.log(`[mcp-server] ${req.method} ${req.url}`);
  next();
});

const platformApi = process.env.PLATFORM_API_URL || "http://localhost:4001";
const port = Number(process.env.PORT || 4100);

const defaultFiles = [
  { path: "src/index.ts", content: "export const handle = async (req, res) => ({ ok: true, message: 'hello MCP' });\n" },
  { path: "package.json", content: JSON.stringify({ name: "mcp-handler", type: "module" }, null, 2) }
];

const ok = (data: any, message?: string) => ({ ok: true, data, message });

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    const text = await res.text();
    console.error("[mcp-server] fetch error", url, res.status, text);
    throw new Error(text || res.statusText);
  }
  const body = await res.json();
  return (body as any)?.data ?? (body as any);
}

// -------- REST helpers --------
app.get("/health", (_req, res) => res.json(ok({ status: "ok" })));
app.get("/projects", async (_req, res) => res.json(ok(await fetchJson(`${platformApi}/projects`))));
app.get("/projects/:projectId/deployments", async (req, res) => res.json(ok(await fetchJson(`${platformApi}/projects/${req.params.projectId}/deployments`))));
app.get("/projects/:projectId/snapshots", async (req, res) => res.json(ok(await fetchJson(`${platformApi}/projects/${req.params.projectId}/snapshots`))));

// -------- MCP (JSON-RPC over WebSocket) --------
type RpcRequest = { id?: string | number; method: string; params?: any };
type RpcResponse = { id?: string | number; result?: any; error?: { message: string } };

type FileEntry = { path: string; content: string };

type ResourceRef = { uri: string; name: string; mimeType?: string };

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/mcp" });

wss.on("connection", (ws) => {
  ws.on("message", async (raw) => {
    try {
      const req: RpcRequest = JSON.parse(raw.toString());
      const res: RpcResponse = { id: req.id };
      res.result = await handleRpc(req);
      ws.send(JSON.stringify(res));
    } catch (err: any) {
      ws.send(JSON.stringify({ error: { message: err?.message || "rpc error" } } satisfies RpcResponse));
    }
  });
});

function normalizeFiles(incoming: any): FileEntry[] {
  if (Array.isArray(incoming)) return incoming as any;
  return Object.entries(incoming || {}).map(([path, content]) => ({ path, content: String(content) }));
}

async function latestFiles(projectId: string) {
  const snaps = await fetchJson<any[]>(`${platformApi}/projects/${projectId}/snapshots`);
  const latest = snaps?.[0];
  const files = normalizeFiles(latest?.files || defaultFiles);
  return { files, runtime: latest?.runtime || "node", entryPoint: latest?.entryPoint || "src/index.ts" };
}

function makeResourceUri(projectId: string, filePath: string) {
  return `project/${projectId}/code/${filePath.replace(/^\//, "")}`;
}

function parseResourceUri(uri: string): { projectId: string; path: string } {
  const parts = uri.split("/").filter(Boolean);
  if (parts.length < 3 || parts[0] !== "project" || parts[2] !== "code") {
    throw new Error("Invalid resource uri; expected project/<id>/code/<path>");
  }
  const projectId = parts[1];
  const path = parts.slice(3).join("/");
  if (!path) throw new Error("Invalid resource uri: missing path");
  return { projectId, path };
}

async function handleRpc(req: RpcRequest) {
  const { method, params = {} } = req;

  switch (method) {
    case "meta.list":
      return [
        "project.list","project.create","project.update","project.delete",
        "code.get","code.save",
        "snapshot.list","snapshot.delete",
        "deploy.list","deploy.create","deploy.delete",
        "resource.list","resource.get"
      ];

    case "project.list":
      return fetchJson(`${platformApi}/projects`);
    case "project.create":
      return fetchJson(`${platformApi}/projects`, post(params));
    case "project.update": {
      const { projectId, ...rest } = params;
      return fetchJson(`${platformApi}/projects/${projectId}`, post(rest, "PUT"));
    }
    case "project.delete":
      return fetchJson(`${platformApi}/projects/${params.projectId}`, { method: "DELETE" });

    case "code.get": {
      return latestFiles(params.projectId);
    }

    case "code.save": {
      const { projectId, files, runtime = "node", entryPoint = "src/index.ts" } = params;
      if (!Array.isArray(files)) throw new Error("files[] required");
      return fetchJson(`${platformApi}/projects/${projectId}/snapshots`, post({ files, runtime, entryPoint }));
    }

    case "snapshot.list":
      return fetchJson(`${platformApi}/projects/${params.projectId}/snapshots`);
    case "snapshot.delete":
      return fetchJson(`${platformApi}/projects/${params.projectId}/snapshots/${params.snapshotId}`, { method: "DELETE" });

    case "deploy.list":
      return fetchJson(`${platformApi}/projects/${params.projectId}/deployments`);
    case "deploy.create": {
      const { projectId, snapshotId, files, runtime = "node", entryPoint = "src/index.ts" } = params;
      let snapId = snapshotId as string | undefined;
      if (!snapId) {
        if (!Array.isArray(files)) throw new Error("Provide snapshotId or files[]");
        const snap = await fetchJson<any>(`${platformApi}/projects/${projectId}/snapshots`, post({ files, runtime, entryPoint }));
        snapId = snap.id;
      }
      return fetchJson(`${platformApi}/projects/${projectId}/deployments`, post({ snapshotId: snapId }));
    }
    case "deploy.delete":
      return fetchJson(`${platformApi}/projects/${params.projectId}/deployments/${params.deploymentId}`, { method: "DELETE" });

    case "resource.list": {
      const { projectId } = params;
      if (!projectId) throw new Error("projectId required");
      const { files } = await latestFiles(projectId);
      const resources: ResourceRef[] = files.map((f) => ({ uri: makeResourceUri(projectId, f.path), name: f.path, mimeType: "text/plain" }));
      return resources;
    }

    case "resource.get": {
      const { uri } = params;
      if (!uri) throw new Error("uri required");
      const { projectId, path } = parseResourceUri(uri);
      const { files } = await latestFiles(projectId);
      const found = files.find((f) => f.path === path);
      if (!found) throw new Error("resource not found in latest snapshot");
      return { uri, path, content: found.content, mimeType: "text/plain" };
    }

    default:
      throw new Error(`Unknown method ${method}`);
  }
}

function post(body: any, method: string = "POST"): RequestInit {
  return { method, headers: { "Content-Type": "application/json; charset=utf-8" }, body: JSON.stringify(body) } as any;
}

server.listen(port, () => {
  console.log(`[mcp-server] listening http://localhost:${port} (REST) and ws path /mcp -> platform ${platformApi}`);
});
