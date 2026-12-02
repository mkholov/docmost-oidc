import api from "@/lib/api-client";

export interface IAuditLogEntry {
  id: string;
  event: string;
  resourceType: string;
  resourceId: string | null;
  spaceId: string | null;
  actorId: string | null;
  actorType: string;
  changes: {
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
  } | null;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  actorName: string | null;
  actorEmail: string | null;
  actorAvatarUrl: string | null;
  spaceName: string | null;
}

export interface IAuditLogParams {
  event?: string;
  resourceType?: string;
  actorId?: string;
  spaceId?: string;
  from?: string;
  to?: string;
  cursor?: string;
  limit?: number;
}

export interface IRetentionSettings {
  auditRetentionDays: number | null;
  trashRetentionDays: number | null;
  defaultAuditRetentionDays: number;
  defaultTrashRetentionDays: number;
}

export async function getAuditLog(
  params: IAuditLogParams,
): Promise<{ items: IAuditLogEntry[]; nextCursor: string | null }> {
  const req = await api.post("/audit-log", params);
  return req.data;
}

export async function getAuditEventTypes(): Promise<string[]> {
  const req = await api.post("/audit-log/events");
  return req.data;
}

export async function getRetentionSettings(): Promise<IRetentionSettings> {
  const req = await api.post("/audit-log/settings");
  return req.data;
}

export async function updateRetentionSettings(
  data: Partial<
    Pick<IRetentionSettings, "auditRetentionDays" | "trashRetentionDays">
  >,
): Promise<IRetentionSettings> {
  const req = await api.post("/audit-log/settings/update", data);
  return req.data;
}
