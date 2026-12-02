import api from "@/lib/api-client";

export type VerificationStatus =
  | "verified"
  | "expiring"
  | "expired"
  | "invalidated";
export type PeriodUnit = "day" | "week" | "month" | "year";

export interface IVerifier {
  id: string;
  name: string;
  email: string;
  avatarUrl: string | null;
}

export interface IPageVerificationInfo {
  pageId: string;
  verification: {
    id: string;
    status: VerificationStatus;
    periodAmount: number | null;
    periodUnit: PeriodUnit | null;
    verifiedAt: string | null;
    expiresAt: string | null;
    invalidatedAt: string | null;
    verifiedBy: { id: string; name: string; avatarUrl: string | null } | null;
  } | null;
  verifiers: IVerifier[];
  canManage: boolean;
  canVerify: boolean;
}

export interface IUpsertVerification {
  pageId: string;
  periodAmount: number | null;
  periodUnit: PeriodUnit | null;
  verifierIds: string[];
}

export interface IVerificationListItem {
  id: string;
  pageId: string;
  spaceId: string;
  title: string | null;
  slugId: string;
  icon: string | null;
  spaceName: string;
  spaceSlug: string;
  verifiedAt: string | null;
  expiresAt: string | null;
  verifiedByName: string | null;
  status: VerificationStatus;
}

export interface IVerificationListParams {
  spaceId?: string;
  status?: VerificationStatus;
  query?: string;
  page?: number;
  limit?: number;
}

export async function getVerificationInfo(
  pageId: string,
): Promise<IPageVerificationInfo> {
  const req = await api.post("/page-verification/info", { pageId });
  return req.data;
}

export async function createVerification(data: IUpsertVerification) {
  const req = await api.post("/page-verification/create", data);
  return req.data as IPageVerificationInfo;
}

export async function updateVerification(data: IUpsertVerification) {
  const req = await api.post("/page-verification/update", data);
  return req.data as IPageVerificationInfo;
}

export async function deleteVerification(pageId: string) {
  await api.post("/page-verification/delete", { pageId });
}

export async function verifyPage(pageId: string) {
  const req = await api.post("/page-verification/verify", { pageId });
  return req.data as IPageVerificationInfo;
}

export async function listVerifications(
  params: IVerificationListParams,
): Promise<{ items: IVerificationListItem[]; page: number; hasMore: boolean }> {
  const req = await api.post("/page-verification/list", params);
  return req.data;
}
