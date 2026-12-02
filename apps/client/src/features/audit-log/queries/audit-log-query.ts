import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import {
  getAuditEventTypes,
  getAuditLog,
  getRetentionSettings,
  IAuditLogParams,
  updateRetentionSettings,
} from "../services/audit-log-service.ts";

export const AUDIT_LOG_KEY = "community-audit-log";

export function useAuditLog(params: Omit<IAuditLogParams, "cursor">) {
  return useInfiniteQuery({
    queryKey: [AUDIT_LOG_KEY, params],
    queryFn: ({ pageParam }) =>
      getAuditLog({ ...params, cursor: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function useAuditEventTypes() {
  return useQuery({
    queryKey: [AUDIT_LOG_KEY, "events"],
    queryFn: getAuditEventTypes,
  });
}

export function useRetentionSettings() {
  return useQuery({
    queryKey: [AUDIT_LOG_KEY, "settings"],
    queryFn: getRetentionSettings,
  });
}

export function useUpdateRetentionMutation() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateRetentionSettings,
    onSuccess: (data) => {
      qc.setQueryData([AUDIT_LOG_KEY, "settings"], data);
      notifications.show({ message: t("Settings saved") });
    },
    onError: (err: any) =>
      notifications.show({
        message: err?.response?.data?.message ?? t("Something went wrong"),
        color: "red",
      }),
  });
}
