import api from "@/lib/api-client";

export type ApiKeyScope = "read" | "write";

export interface IApiKey {
  id: string;
  name: string | null;
  scopes: ApiKeyScope[];
  expiresAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  creatorId: string;
  creatorName: string;
  creatorEmail: string;
  creatorAvatarUrl: string | null;
}

export interface ICreateApiKey {
  name: string;
  expiresAt?: string | null;
  scopes: ApiKeyScope[];
}

export async function listApiKeys(all = false): Promise<IApiKey[]> {
  const req = await api.post("/community-api-keys", { all });
  return req.data;
}

export async function createApiKey(
  data: ICreateApiKey,
): Promise<IApiKey & { token: string }> {
  const req = await api.post("/community-api-keys/create", data);
  return req.data;
}

export async function renameApiKey(apiKeyId: string, name: string) {
  await api.post("/community-api-keys/update", { apiKeyId, name });
}

export async function revokeApiKey(apiKeyId: string) {
  await api.post("/community-api-keys/revoke", { apiKeyId });
}

export async function getApiSettings(): Promise<{ restrictToAdmins: boolean }> {
  const req = await api.post("/community-api-keys/settings");
  return req.data;
}

export async function updateApiSettings(restrictToAdmins: boolean) {
  const req = await api.post("/community-api-keys/settings/update", {
    restrictToAdmins,
  });
  return req.data as { restrictToAdmins: boolean };
}
