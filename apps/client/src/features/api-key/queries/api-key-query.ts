import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { useTranslation } from "react-i18next";
import {
  createApiKey,
  getApiSettings,
  listApiKeys,
  renameApiKey,
  revokeApiKey,
  updateApiSettings,
} from "../services/api-key-service.ts";

export const API_KEYS_KEY = "community-api-keys";

export function useApiKeys(all = false) {
  return useQuery({
    queryKey: [API_KEYS_KEY, { all }],
    queryFn: () => listApiKeys(all),
  });
}

export function useApiSettings(enabled = true) {
  return useQuery({
    queryKey: [API_KEYS_KEY, "settings"],
    queryFn: getApiSettings,
    enabled,
  });
}

function useApiKeyMutation<T, R>(fn: (v: T) => Promise<R>, message?: string) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [API_KEYS_KEY] });
      if (message) notifications.show({ message: t(message) });
    },
    onError: (err: any) =>
      notifications.show({
        message: err?.response?.data?.message ?? t("Something went wrong"),
        color: "red",
      }),
  });
}

export const useCreateApiKeyMutation = () => useApiKeyMutation(createApiKey);
export const useRenameApiKeyMutation = () =>
  useApiKeyMutation(
    (v: { id: string; name: string }) => renameApiKey(v.id, v.name),
    "API key updated",
  );
export const useRevokeApiKeyMutation = () =>
  useApiKeyMutation((id: string) => revokeApiKey(id), "API key revoked");
export const useUpdateApiSettingsMutation = () =>
  useApiKeyMutation(
    (restrict: boolean) => updateApiSettings(restrict),
    "Settings saved",
  );
