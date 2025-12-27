import { Column, CreateDateColumn, Entity, OneToMany, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { Deployment } from "./deployment.entity";
import { CodeSnapshot } from "./snapshot.entity";
import { DeploymentStatus } from "./status.enum";

@Entity({ name: "projects" })
export class Project {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column()
  name!: string;

  @Column({ type: "text", nullable: true })
  description?: string | null;

  @Column({ type: "enum", enum: DeploymentStatus, default: DeploymentStatus.pending })
  status!: DeploymentStatus;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @UpdateDateColumn({ type: "timestamptz" })
  updatedAt!: Date;

  @OneToMany(() => CodeSnapshot, (snap) => snap.project, { cascade: true })
  codeSnapshots?: CodeSnapshot[];

  @OneToMany(() => Deployment, (dep) => dep.project, { cascade: true })
  deployments?: Deployment[];
}
