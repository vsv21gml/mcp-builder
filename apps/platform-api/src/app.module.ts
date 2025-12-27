import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Deployment } from "./entities/deployment.entity";
import { Project } from "./entities/project.entity";
import { CodeSnapshot } from "./entities/snapshot.entity";
import { QueueModule } from "./queue/queue.module";
import { DeploymentsModule } from "./deployments/deployments.module";
import { ProjectsModule } from "./projects/projects.module";

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRoot({
      type: "postgres",
      url: process.env.DATABASE_URL,
      entities: [Project, CodeSnapshot, Deployment],
      synchronize: true,
      autoLoadEntities: true
    }),
    QueueModule,
    ProjectsModule,
    DeploymentsModule
  ]
})
export class AppModule {}
