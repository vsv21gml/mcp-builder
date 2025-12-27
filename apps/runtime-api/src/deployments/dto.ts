import { IsArray, IsIn, IsNotEmpty, IsString } from "class-validator";

export class CodeFileDto {
  @IsString()
  @IsNotEmpty()
  path!: string;

  @IsString()
  content!: string;
}

export class DeploymentDto {
  @IsString()
  @IsNotEmpty()
  projectId!: string;

  @IsArray()
  files!: CodeFileDto[];

  @IsIn(["node", "python"])
  runtime!: "node" | "python";

  @IsString()
  entryPoint!: string;
}
