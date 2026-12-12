import { apiGet } from "./client";

export interface HealthStatus {
  status: string;
  database: string;
}

export function fetchHealthStatus(): Promise<HealthStatus> {
  return apiGet<HealthStatus>("/healthz");
}

