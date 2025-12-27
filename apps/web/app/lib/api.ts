import { CreateProjectInput, Project, ProjectCode, ProjectCodeFile, UpdateProjectInput } from "@mcp-builder/contracts";

const platformBase = process.env.NEXT_PUBLIC_PLATFORM_API_URL || "http://localhost:4001";
const runtimeBase = process.env.NEXT_PUBLIC_RUNTIME_API_URL || "http://localhost:4002";

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  return res.json();
}

export async function listProjects(): Promise<Project[]> {
  const res = await fetch(`${platformBase}/projects`, { cache: "no-store" });
  const body = await handleResponse<{ data: Project[] }>(res);
  return body.data;
}

export async function getProject(id: string): Promise<Project> {
  const res = await fetch(`${platformBase}/projects/${id}`, { cache: "no-store" });
  const body = await handleResponse<{ data: Project }>(res);
  return body.data;
}

export async function createProject(payload: CreateProjectInput): Promise<Project> {
  const res = await fetch(`${platformBase}/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const body = await handleResponse<{ data: Project }>(res);
  return body.data;
}

export async function updateProject(id: string, payload: UpdateProjectInput): Promise<Project> {
  const res = await fetch(`${platformBase}/projects/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const body = await handleResponse<{ data: Project }>(res);
  return body.data;
}

export async function deleteProject(id: string): Promise<void> {
  const res = await fetch(`${platformBase}/projects/${id}`, { method: "DELETE" });
  await handleResponse(res);
}

export async function createSnapshot(projectId: string, code: ProjectCode) {
  const res = await fetch(`${platformBase}/projects/${projectId}/snapshots`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(code)
  });
  const body = await handleResponse<{ data: any }>(res);
  return body.data;
}

export async function deleteSnapshot(projectId: string, snapshotId: string) {
  const res = await fetch(`${platformBase}/projects/${projectId}/snapshots/${snapshotId}`, { method: "DELETE" });
  await handleResponse(res);
}

export async function listSnapshots(projectId: string) {
  const res = await fetch(`${platformBase}/projects/${projectId}/snapshots`, { cache: "no-store" });
  const body = await handleResponse<{ data: any }>(res);
  return body.data as any[];
}

export async function createDeployment(projectId: string, snapshotId: string) {
  const res = await fetch(`${platformBase}/projects/${projectId}/deployments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ snapshotId })
  });
  const body = await handleResponse<{ data: any }>(res);
  return body.data;
}

export async function deleteDeployment(projectId: string, deploymentId: string) {
  const res = await fetch(`${platformBase}/projects/${projectId}/deployments/${deploymentId}`, { method: "DELETE" });
  await handleResponse(res);
}

export async function listDeployments(projectId: string) {
  const res = await fetch(`${platformBase}/projects/${projectId}/deployments`, { cache: "no-store" });
  const body = await handleResponse<{ data: any }>(res);
  return body.data;
}

export async function deployViaRuntime(projectId: string, code: ProjectCode): Promise<any> {
  const res = await fetch(`${runtimeBase}/deployments`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...code, projectId })
  });
  const body = await handleResponse<{ data: any }>(res);
  return body.data;
}

export async function listRuntimeDeployments(projectId: string) {
  const res = await fetch(`${runtimeBase}/deployments/project/${projectId}`, { cache: "no-store" });
  const body = await handleResponse<{ data: any }>(res);
  return body.data;
}

const githubEntry = `import type { IncomingMessage, ServerResponse } from "http";

const GITHUB_TOKEN = process.env.GITHUB_TOKEN || "";

async function gh(path: string) {
  if (!GITHUB_TOKEN) throw new Error("GITHUB_TOKEN이 필요합니다");
  const res = await fetch("https://api.github.com" + path, {
    headers: {
      Authorization: "Bearer " + GITHUB_TOKEN,
      "User-Agent": "mcp-github",
      Accept: "application/vnd.github+json"
    }
  });
  if (!res.ok) throw new Error("GitHub API 오류: " + res.status);
  return res.json();
}

export const handle = async (req: IncomingMessage, res: ServerResponse) => {
  const url = new URL(req.url || "/", "http://localhost");
  if (url.pathname === "/repos") {
    const user = url.searchParams.get("user") || "octocat";
    const data = await gh("/users/" + user + "/repos");
    return data.map((r: any) => ({ name: r.name, private: r.private, url: r.html_url }));
  }
  if (url.pathname === "/issues") {
    const owner = url.searchParams.get("owner");
    const repo = url.searchParams.get("repo");
    if (!owner || !repo) throw new Error("owner, repo가 필요합니다");
    const data = await gh("/repos/" + owner + "/" + repo + "/issues");
    return data.map((i: any) => ({ title: i.title, number: i.number, state: i.state, url: i.html_url }));
  }
  return { ok: true, message: "GitHub MCP server ready" };
};
`;

export const sampleGithubFiles: ProjectCodeFile[] = [
  { path: "src/index.ts", content: githubEntry },
  {
    path: "package.json",
    content: `{
  "name": "mcp-github",
  "type": "module"
}`
  }
];

// 기존 간단 샘플 (사용하려면 sampleFiles 사용)
export const sampleFiles: ProjectCodeFile[] = [
  { path: "src/index.ts", content: "export const handle = async () => { return 'hello MCP'; }" },
  { path: "package.json", content: "{\n  \"name\": \"mcp-handler\",\n  \"type\": \"module\"\n}" }
];
