import { Injectable } from "@nestjs/common";
import type { Request } from "express";

const platformBase = process.env.PLATFORM_API_URL || "http://localhost:4001";

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || res.statusText);
  }
  return res.json();
}

@Injectable()
export class DeploymentsService {
  async getByProject(projectId: string) {
    const res = await fetch(`${platformBase}/projects/${projectId}/deployments`, { cache: "no-store" } as any);
    const body = await handle<{ data: any[] }>(res);
    return body.data;
  }

  async get(deploymentId: string, projectId: string) {
    const deployments = await this.getByProject(projectId);
    return deployments.find((d) => d.id === deploymentId) || null;
  }

  async proxy(projectId: string) {
    const deployments = await this.getByProject(projectId);
    const active = deployments.find((d) => d.status === "active" && d.endpointUrl);
    return active?.endpointUrl || null;
  }

  async proxyForward(projectId: string, req: Request) {
    const endpoint = await this.proxy(projectId);
    if (!endpoint) {
      return { status: 502, headers: {}, body: JSON.stringify({ error: "No active deployment" }) };
    }
    const prefix = `/deployments/proxy/${projectId}`;
    const suffix = req.originalUrl.substring(prefix.length);
    const targetUrl = `${endpoint.replace(/\/$/, "")}${suffix}`;

    const headers: Record<string, string> = {};
    for (const [key, value] of Object.entries(req.headers)) {
      if (!value) continue;
      if (key.toLowerCase() === "host") continue;
      headers[key] = Array.isArray(value) ? value.join(",") : String(value);
    }

    let body: any = undefined;
    if (req.method !== "GET" && req.method !== "HEAD") {
      if (typeof req.body === "object" && req.body !== null) {
        body = JSON.stringify(req.body);
        if (!headers["content-type"]) headers["content-type"] = "application/json";
      } else if (typeof req.body === "string") {
        body = req.body;
      }
    }

    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body
    } as any);

    const text = await upstream.text();
    const responseHeaders: Record<string, string> = {};
    upstream.headers.forEach((v, k) => {
      if (k.toLowerCase() === "transfer-encoding") return;
      responseHeaders[k] = v;
    });

    return { status: upstream.status, headers: responseHeaders, body: text };
  }
}
