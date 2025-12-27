export type MCPDeploymentStatus = "pending" | "building" | "deploying" | "active" | "failed";

export interface Project {
  id: string;
  name: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  status: MCPDeploymentStatus;
}

export interface ProjectCodeFile {
  path: string;
  content: string;
}

export interface ProjectCode {
  projectId: string;
  files: ProjectCodeFile[];
  runtime: "node" | "python";
  entryPoint: string;
}

export interface DeploymentRequest {
  projectId: string;
  code: ProjectCode;
}

export interface DeploymentResult {
  projectId: string;
  status: MCPDeploymentStatus;
  endpointUrl?: string;
  buildLogs?: string;
  error?: string;
}

export interface CreateProjectInput {
  name: string;
  description?: string;
}

export interface UpdateProjectInput {
  name?: string;
  description?: string;
}
