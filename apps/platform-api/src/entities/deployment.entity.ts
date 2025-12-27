import { Column, CreateDateColumn, Entity, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { CodeSnapshot } from "./snapshot.entity";
import { Project } from "./project.entity";
import { DeploymentStatus } from "./status.enum";

@Entity({ name: "deployments" })
export class Deployment {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "int", default: 1 })
  version!: number;

  @Column({ type: "uuid" })
  projectId!: string;

  @Column({ type: "uuid" })
  snapshotId!: string;

  @Column({ type: "enum", enum: DeploymentStatus, default: DeploymentStatus.pending })
  status!: DeploymentStatus;

  @Column({ type: "varchar", length: 512, nullable: true })
  endpointUrl?: string | null;

  @Column({ type: "text", nullable: true })
  buildLogs?: string | null;

  @Column({ type: "text", nullable: true })
  error?: string | null;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;

  @ManyToOne(() => Project, (project) => project.deployments, { onDelete: "CASCADE" })
  project!: Project;

  @ManyToOne(() => CodeSnapshot, (snap) => snap.deployments, { onDelete: "CASCADE" })
  snapshot!: CodeSnapshot;
}
