import { ApiError, apiRequest } from "./client";

export const DNS_RECORD_TYPES = ["A", "AAAA", "CNAME", "TXT", "MX", "NS", "PTR", "SRV", "CAA"] as const;
export type DnsRecordType = typeof DNS_RECORD_TYPES[number];
export interface DnsRecord { id: string; hosted_zone_id: string; name: string; type: DnsRecordType; ttl: number; values: Array<Record<string, string | number>>; created_at: string; updated_at: string }
export interface DnsRecordInput { name: string; type: DnsRecordType; ttl: number; values: Array<Record<string, string | number>> }
interface PageResponse<T> { items: T[]; total: number; offset: number; limit: number }

export async function listDnsRecords(zoneId: string): Promise<DnsRecord[]> {
  const pageSize = 100;
  const items: DnsRecord[] = [];
  let total = Number.POSITIVE_INFINITY;
  while (items.length < total) {
    const result = await apiRequest<PageResponse<DnsRecord>>(`/hosted-zones/${encodeURIComponent(zoneId)}/records?limit=${pageSize}&offset=${items.length}`);
    items.push(...result.items);
    total = result.total;
    if (result.items.length === 0) break;
  }
  return items;
}

export function createDnsRecord(zoneId: string, input: DnsRecordInput): Promise<DnsRecord> {
  return apiRequest<DnsRecord>(`/hosted-zones/${encodeURIComponent(zoneId)}/records`, { method: "POST", body: JSON.stringify(input) });
}

export function createDnsRecords(zoneId: string, records: DnsRecordInput[]): Promise<DnsRecord[]> {
  return apiRequest<DnsRecord[]>(`/hosted-zones/${encodeURIComponent(zoneId)}/records/bulk`, {
    method: "POST",
    body: JSON.stringify({ records }),
  }).catch(async (cause: unknown) => {
    // Older API instances may not have the atomic bulk route yet. Fall back to
    // the original single-record endpoint so the create form remains usable.
    if (!(cause instanceof ApiError) || cause.status !== 405) throw cause;
    const created: DnsRecord[] = [];
    for (const record of records) created.push(await createDnsRecord(zoneId, record));
    return created;
  });
}

export function updateDnsRecord(zoneId: string, id: string, input: DnsRecordInput): Promise<DnsRecord> {
  return apiRequest<DnsRecord>(`/hosted-zones/${encodeURIComponent(zoneId)}/records/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(input) });
}

export function deleteDnsRecord(zoneId: string, id: string): Promise<void> {
  return apiRequest<void>(`/hosted-zones/${encodeURIComponent(zoneId)}/records/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function bulkDeleteDnsRecords(zoneId: string, ids: string[]): Promise<{ deleted_count: number }> {
  return apiRequest<{ deleted_count: number }>(`/hosted-zones/${encodeURIComponent(zoneId)}/records/bulk-delete`, { method: "POST", body: JSON.stringify({ ids }) });
}

export function importBindRecords(zoneId: string, contents: string): Promise<DnsRecord[]> {
  return apiRequest<DnsRecord[]>(`/hosted-zones/${encodeURIComponent(zoneId)}/records/import-bind`, {
    method: "POST",
    body: JSON.stringify({ contents }),
  });
}
