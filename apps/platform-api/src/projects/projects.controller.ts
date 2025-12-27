import { Body, Controller, Delete, Get, Param, Post, Put } from "@nestjs/common";
import { ok } from "@mcp-builder/shared";
import { CreateProjectDto, UpdateProjectDto } from "./dto";
import { ProjectsService } from "./projects.service";

@Controller("projects")
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  async list() {
    const data = await this.projects.findAll();
    return ok(data);
  }

  @Post()
  async create(@Body() body: CreateProjectDto) {
    const data = await this.projects.create(body);
    return ok(data);
  }

  @Get(":id")
  async get(@Param("id") id: string) {
    const data = await this.projects.findOne(id);
    return ok(data);
  }

  @Put(":id")
  async update(@Param("id") id: string, @Body() body: UpdateProjectDto) {
    const data = await this.projects.update(id, body);
    return ok(data);
  }

  @Delete(":id")
  async delete(@Param("id") id: string) {
    await this.projects.remove(id);
    return ok(true, "deleted");
  }
}
