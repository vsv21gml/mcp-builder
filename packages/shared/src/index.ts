export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export const ok = <T>(data: T, message?: string): ApiResponse<T> => ({ data, message });

export { QUEUE_DEPLOYMENTS } from "./queue";
