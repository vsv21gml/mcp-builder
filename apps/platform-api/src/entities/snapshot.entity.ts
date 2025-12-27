import { Column, CreateDateColumn, Entity, ManyToOne, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { Project } from "./project.entity";
import { Deployment } from "./deployment.entity";

@Entity({ name: "code_snapshots" })
export class CodeSnapshot {
  @PrimaryGeneratedColumn("uuid")
  id!: string;

  @Column({ type: "int", default: 1 })
  version!: number;

  @Column()
  runtime!: string;

  @Column()
  entryPoint!: string;

  @Column({ type: "jsonb" })
  files!: Record<string, any>;

  @CreateDateColumn({ type: "timestamptz" })
  createdAt!: Date;

  @Column()
  projectId!: string;

  @ManyToOne(() => Project, (project) => project.codeSnapshots, { onDelete: "CASCADE" })
  project!: Project;

  @OneToMany(() => Deployment, (dep) => dep.snapshot)
  deployments?: Deployment[];
}
