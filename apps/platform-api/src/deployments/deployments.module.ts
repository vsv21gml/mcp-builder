import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Deployment } from "../entities/deployment.entity";
import { Project } from "../entities/project.entity";
import { CodeSnapshot } from "../entities/snapshot.entity";
import { DeploymentsController } from "./deployments.controller";
import { DeploymentsService } from "./deployments.service";

@Module({
  imports: [TypeOrmModule.forFeature([Deployment, CodeSnapshot, Project])],
  controllers: [DeploymentsController],
  providers: [DeploymentsService]
})
export class DeploymentsModule {}
