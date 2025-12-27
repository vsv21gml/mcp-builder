import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { CreateProjectInput, UpdateProjectInput } from "@mcp-builder/contracts";
import { Repository } from "typeorm";
import { Project } from "../entities/project.entity";
import { DeploymentStatus } from "../entities/status.enum";

@Injectable()
export class ProjectsService {
  constructor(@InjectRepository(Project) private readonly repo: Repository<Project>) {}

  findAll(): Promise<Project[]> {
    return this.repo.find({ order: { createdAt: "DESC" } });
  }

  async findOne(id: string): Promise<Project> {
    const project = await this.repo.findOne({ where: { id } });
    if (!project) throw new NotFoundException("Project not found");
    return project;
  }

  create(input: CreateProjectInput): Promise<Project> {
    const project = this.repo.create({
      name: input.name,
      description: input.description,
      status: DeploymentStatus.pending
    });
    return this.repo.save(project);
  }

  async update(id: string, input: UpdateProjectInput): Promise<Project> {
    await this.ensureExists(id);
    await this.repo.update({ id }, input);
    return this.findOne(id);
  }

  async remove(id: string): Promise<void> {
    await this.ensureExists(id);
    await this.repo.delete({ id });
  }

  private async ensureExists(id: string) {
    const found = await this.repo.findOne({ where: { id } });
    if (!found) throw new NotFoundException("Project not found");
  }
}
