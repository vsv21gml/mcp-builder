import { All, Body, Controller, Get, Param, Post, Req, Res } from "@nestjs/common";
import { ok } from "@mcp-builder/shared";
import { DeploymentStatus } from "@prisma/client";
import type { Request, Response } from "express";
import { DeploymentsService } from "./deployments.service";

@Controller("deployments")
export class DeploymentsController {
  constructor(private readonly deployments: DeploymentsService) {}

  // Read-only status mirrored from platform API
  @Get("project/:projectId")
  async byProject(@Param("projectId") projectId: string) {
    const result = await this.deployments.getByProject(projectId);
    return ok(result);
  }

  @Get(":deploymentId/project/:projectId")
  async get(@Param("deploymentId") deploymentId: string, @Param("projectId") projectId: string) {
    const result = await this.deployments.get(deploymentId, projectId);
    return ok(result);
  }

  // Simple proxy to active deployment (all methods)
  @All("proxy/:projectId/*")
  async proxyAny(@Param("projectId") projectId: string, @Req() req: Request, @Res() res: Response) {
    const result = await this.deployments.proxyForward(projectId, req);
    res.status(result.status).set(result.headers).send(result.body);
  }

  // Optional: status update passthrough (for testing)
  @Post(":deploymentId/project/:projectId/status")
  async update(
    @Param("deploymentId") deploymentId: string,
    @Param("projectId") projectId: string,
    @Body() body: { status: DeploymentStatus; endpointUrl?: string; buildLogs?: string; error?: string }
  ) {
    return ok({ deploymentId, projectId, ...body });
  }
}
