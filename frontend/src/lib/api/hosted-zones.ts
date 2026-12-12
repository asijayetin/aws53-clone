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

export function bulkDeleteHostedZones(ids: string[]): Promise<{ deleted_count: number }> {
  return apiRequest<{ deleted_count: number }>("/hosted-zones/bulk-delete", { method: "POST", body: JSON.stringify({ ids }) });
}

export function getHostedZone(id: string): Promise<HostedZone> {
  return apiRequest<HostedZone>(`/hosted-zones/${encodeURIComponent(id)}`);
}

export async function exportHostedZone(id: string, format: "json" | "bind"): Promise<void> {
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api"}/hosted-zones/${encodeURIComponent(id)}/export?format=${format}`, {
    cache: "no-store",
    credentials: "include",
  });
  if (!response.ok) throw new Error(`Could not export hosted zone (${response.status})`);
  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = `${id}.${format === "bind" ? "zone" : "json"}`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}
