import { apiRequest } from "./client";

export interface HostedZone {
  id: string;
  name: string;
  zone_type: "public" | "private";
  description: string | null;
  record_count: number;
  created_at: string;
  updated_at: string;
}

interface PageResponse<T> { items: T[]; total: number; offset: number; limit: number }
export interface HostedZoneInput { name: string; zone_type: "public" | "private"; description: string | null }

export async function listHostedZones(): Promise<HostedZone[]> {
  const pageSize = 100;
  const items: HostedZone[] = [];
  let total = Number.POSITIVE_INFINITY;
  while (items.length < total) {
    const result = await apiRequest<PageResponse<HostedZone>>(`/hosted-zones?limit=${pageSize}&offset=${items.length}`);
    items.push(...result.items);
    total = result.total;
    if (result.items.length === 0) break;
  }
  return items;
}

export function createHostedZone(input: HostedZoneInput): Promise<HostedZone> {
  return apiRequest<HostedZone>("/hosted-zones", { method: "POST", body: JSON.stringify(input) });
}

export function updateHostedZone(id: string, input: HostedZoneInput): Promise<HostedZone> {
  return apiRequest<HostedZone>(`/hosted-zones/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deleteHostedZone(id: string): Promise<void> {
  return apiRequest<void>(`/hosted-zones/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function getHostedZone(id: string): Promise<HostedZone> {
  return apiRequest<HostedZone>(`/hosted-zones/${encodeURIComponent(id)}`);
}
