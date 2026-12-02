import { queryClient } from "@/main.tsx";
import {
  getBilling,
  getBillingPlans,
} from "@/ee/billing/services/billing-service.ts";
import { getSpaces } from "@/features/space/services/space-service.ts";
import { getGroups } from "@/features/group/services/group-service.ts";
import { QueryParams } from "@/lib/types.ts";
import { getWorkspaceMembers } from "@/features/workspace/services/workspace-service.ts";
import { getLicenseInfo } from "@/ee/licence/services/license-service.ts";
import { getSsoProviders } from "@/ee/security/services/security-service.ts";
import { getShares } from "@/features/share/services/share-service.ts";
import { listApiKeys } from "@/features/api-key/services/api-key-service";
import { API_KEYS_KEY } from "@/features/api-key/queries/api-key-query";
import { getAuditEventTypes } from "@/features/audit-log/services/audit-log-service";
import { AUDIT_LOG_KEY } from "@/features/audit-log/queries/audit-log-query";
import { listVerifications } from "@/features/page-verification/services/page-verification-service";
import { VERIFICATION_LIST_KEY } from "@/features/page-verification/queries/page-verification-query";
import { getScimTokens } from "@/ee/scim/services/scim-token-service";

export const prefetchWorkspaceMembers = () => {
  const params: QueryParams = { limit: 100, query: "", status: "active" };
  queryClient.prefetchQuery({
    queryKey: ["workspaceMembers", params],
    queryFn: () => getWorkspaceMembers(params),
  });
};

export const prefetchSpaces = () => {
  queryClient.prefetchQuery({
    queryKey: ["spaces", {}],
    queryFn: () => getSpaces({}),
  });
};

export const prefetchGroups = () => {
  queryClient.prefetchQuery({
    queryKey: ["groups", {}],
    queryFn: () => getGroups({}),
  });
};

export const prefetchBilling = () => {
  queryClient.prefetchQuery({
    queryKey: ["billing"],
    queryFn: () => getBilling(),
  });

  queryClient.prefetchQuery({
    queryKey: ["billing-plans"],
    queryFn: () => getBillingPlans(),
  });
};

export const prefetchLicense = () => {
  queryClient.prefetchQuery({
    queryKey: ["license"],
    queryFn: () => getLicenseInfo(),
  });
};

export const prefetchSsoProviders = () => {
  queryClient.prefetchQuery({
    queryKey: ["sso-providers"],
    queryFn: () => getSsoProviders(),
  });
};

export const prefetchShares = () => {
  queryClient.prefetchQuery({
    queryKey: ["share-list", {}],
    queryFn: () => getShares({}),
  });
};

export const prefetchApiKeys = () => {
  queryClient.prefetchQuery({
    queryKey: [API_KEYS_KEY, { all: false }],
    queryFn: () => listApiKeys(false),
  });
};

export const prefetchApiKeyManagement = () => {
  queryClient.prefetchQuery({
    queryKey: [API_KEYS_KEY, { all: true }],
    queryFn: () => listApiKeys(true),
  });
};

export const prefetchAuditLogs = () => {
  queryClient.prefetchQuery({
    queryKey: [AUDIT_LOG_KEY, "events"],
    queryFn: getAuditEventTypes,
  });
};

export const prefetchVerifiedPages = () => {
  const params = { page: 1, limit: 50 };
  queryClient.prefetchQuery({
    queryKey: [VERIFICATION_LIST_KEY, params],
    queryFn: () => listVerifications(params),
  });
};

export const prefetchScimTokens = () => {
  queryClient.prefetchQuery({
    queryKey: ["scim-token-list", { cursor: undefined }],
    queryFn: () => getScimTokens({}),
  });
};
