import { IsArray, IsIn, IsNotEmpty, IsOptional, IsString } from "class-validator";
import { ProjectCodeFile } from "@mcp-builder/contracts";

export class CreateSnapshotDto {
  @IsString()
  @IsNotEmpty()
  projectId!: string;

  @IsArray()
  files!: ProjectCodeFile[];

  @IsIn(["node", "python"])
  runtime!: "node" | "python";

  @IsString()
  entryPoint!: string;
}

export class CreateDeploymentDto {
  @IsString()
  @IsNotEmpty()
  projectId!: string;

  @IsString()
  @IsNotEmpty()
  snapshotId!: string;

  @IsOptional()
  @IsString()
  endpointUrl?: string;
}
