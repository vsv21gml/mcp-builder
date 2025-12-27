import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { QUEUE_DEPLOYMENTS } from "@mcp-builder/shared";
import { CreateDeploymentDto, CreateSnapshotDto } from "./dto";
import { QueueService } from "../queue/queue.service";
import { Deployment } from "../entities/deployment.entity";
import { CodeSnapshot } from "../entities/snapshot.entity";
import { Project } from "../entities/project.entity";
import { DeploymentStatus } from "../entities/status.enum";

const appendLog = (current?: string | null, next?: string | null) => {
  if (!next) return current ?? null;
  if (!current) return next;
  return `${current}\n${next}`;
};

@Injectable()
export class DeploymentsService {
  constructor(
    @InjectRepository(Deployment) private readonly deployments: Repository<Deployment>,
    @InjectRepository(CodeSnapshot) private readonly snapshots: Repository<CodeSnapshot>,
    @InjectRepository(Project) private readonly projects: Repository<Project>,
    private readonly queues: QueueService
  ) {}

  async createSnapshot(input: CreateSnapshotDto) {
    const project = await this.ensureProject(input.projectId);
    const latest = await this.snapshots.findOne({ where: { projectId: input.projectId }, order: { version: "DESC" } });
    const nextVersion = (latest?.version || 0) + 1;
    const snap = this.snapshots.create({
      projectId: input.projectId,
      runtime: input.runtime,
      entryPoint: input.entryPoint,
      files: input.files as any,
      version: nextVersion
    });
    const saved = await this.snapshots.save(snap);
    await this.projects.update(project.id, { updatedAt: new Date() });
    return saved;
  }

  async deleteSnapshot(snapshotId: string) {
    const snap = await this.snapshots.findOne({ where: { id: snapshotId } });
    if (!snap) throw new NotFoundException("Snapshot not found");
    await this.snapshots.delete({ id: snapshotId });
    return true;
  }

  async listSnapshots(projectId: string) {
    await this.ensureProject(projectId);
    return this.snapshots.find({ where: { projectId }, order: { version: "DESC" } });
  }

  async createDeployment(input: CreateDeploymentDto) {
    const snapshot = await this.ensureSnapshot(input.snapshotId, input.projectId);
    const latest = await this.deployments.findOne({ where: { projectId: input.projectId }, order: { version: "DESC" } });
    const nextVersion = (latest?.version || 0) + 1;

    const dep = this.deployments.create({
      projectId: input.projectId,
      snapshotId: input.snapshotId,
      endpointUrl: input.endpointUrl,
      status: DeploymentStatus.pending,
      buildLogs: "Queued",
      version: nextVersion
    });
    const saved = await this.deployments.save(dep);

    const job = await this.queues.deploymentQueue.add(QUEUE_DEPLOYMENTS, {
      deploymentId: saved.id,
      projectId: saved.projectId,
      snapshotId: saved.snapshotId,
      runtime: snapshot.runtime,
      entryPoint: snapshot.entryPoint,
      files: snapshot.files
    });

    await this.deployments.update(saved.id, {
      buildLogs: appendLog(saved.buildLogs, `Job ${job.id} queued`),
      status: DeploymentStatus.building
    });

    return { ...saved, jobId: job.id };
  }

  async updateDeployment(id: string, status: DeploymentStatus, data?: { endpointUrl?: string; buildLogs?: string; error?: string }) {
    const current = await this.deployments.findOne({ where: { id } });
    if (!current) throw new NotFoundException("Deployment not found");
    await this.deployments.update(id, {
      status,
      endpointUrl: data?.endpointUrl,
      buildLogs: appendLog(current.buildLogs, data?.buildLogs || undefined),
      error: data?.error ?? current.error
    });
    return this.deployments.findOne({ where: { id } });
  }

  async deleteDeployment(id: string) {
    const current = await this.deployments.findOne({ where: { id } });
    if (!current) throw new NotFoundException("Deployment not found");
    await this.deployments.delete({ id });
    return true;
  }

  async listDeployments(projectId: string) {
    await this.ensureProject(projectId);
    return this.deployments.find({ where: { projectId }, order: { createdAt: "DESC" } });
  }

  async getDeployment(id: string) {
    const dep = await this.deployments.findOne({ where: { id } });
    if (!dep) throw new NotFoundException("Deployment not found");
    return dep;
  }

  private async ensureProject(id: string) {
    const project = await this.projects.findOne({ where: { id } });
    if (!project) throw new NotFoundException("Project not found");
    return project;
  }

  private async ensureSnapshot(id: string, projectId: string) {
    const snap = await this.snapshots.findOne({ where: { id } });
    if (!snap || snap.projectId !== projectId) throw new NotFoundException("Snapshot not found for project");
    return snap;
  }
}
