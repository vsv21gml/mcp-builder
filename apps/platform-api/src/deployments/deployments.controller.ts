import { Body, Controller, Delete, Get, Headers, Param, Post } from "@nestjs/common";
import { ok } from "@mcp-builder/shared";
import { DeploymentStatus } from "../entities/status.enum";
import { CreateDeploymentDto, CreateSnapshotDto } from "./dto";
import { DeploymentsService } from "./deployments.service";

@Controller("projects/:projectId")
export class DeploymentsController {
  constructor(private readonly deployments: DeploymentsService) {}

  @Get("snapshots")
  async listSnapshots(@Param("projectId") projectId: string) {
    const data = await this.deployments.listSnapshots(projectId);
    return ok(data);
  }

  @Post("snapshots")
  async createSnapshot(@Param("projectId") projectId: string, @Body() body: Omit<CreateSnapshotDto, "projectId">) {
    const data = await this.deployments.createSnapshot({ ...body, projectId });
    return ok(data);
  }

  @Delete("snapshots/:snapshotId")
  async deleteSnapshot(@Param("snapshotId") snapshotId: string) {
    await this.deployments.deleteSnapshot(snapshotId);
    return ok(true, "deleted");
  }

  @Get("deployments")
  async listDeployments(@Param("projectId") projectId: string) {
    const data = await this.deployments.listDeployments(projectId);
    return ok(data);
  }

  @Post("deployments")
  async createDeployment(@Param("projectId") projectId: string, @Body() body: Omit<CreateDeploymentDto, "projectId">) {
    const data = await this.deployments.createDeployment({ ...body, projectId });
    return ok(data);
  }

  @Delete("deployments/:deploymentId")
  async deleteDeployment(@Param("deploymentId") deploymentId: string) {
    await this.deployments.deleteDeployment(deploymentId);
    return ok(true, "deleted");
  }

  @Post("deployments/:deploymentId/status")
  async updateStatus(
    @Param("deploymentId") deploymentId: string,
    @Param("projectId") projectId: string,
    @Headers("x-webhook-secret") secret: string,
    @Body() body: { status: DeploymentStatus; endpointUrl?: string; buildLogs?: string; error?: string }
  ) {
    const expected = process.env.DEPLOYMENT_WEBHOOK_SECRET;
    if (expected && secret !== expected) {
      throw new Error("Invalid webhook secret");
    }
    const data = await this.deployments.updateDeployment(deploymentId, body.status, {
      endpointUrl: body.endpointUrl,
      buildLogs: body.buildLogs,
      error: body.error
    });
    return ok(data);
  }
}
