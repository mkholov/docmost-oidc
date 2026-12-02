import { Alert, Button, Group, Paper, Switch, Text } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { IconPlus } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import SettingsTitle from "@/components/settings/settings-title";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import useUserRole from "@/hooks/use-user-role.tsx";
import { getAppUrl } from "@/lib/config.ts";
import {
  useApiKeys,
  useApiSettings,
  useUpdateApiSettingsMutation,
} from "../queries/api-key-query.ts";
import { ApiKeyTable } from "../components/api-key-table.tsx";
import { CreateApiKeyModal } from "../components/create-api-key-modal.tsx";

/** "account" = my keys; "workspace" = every key in the workspace (admins) */
export function ApiKeysPage({ mode }: { mode: "account" | "workspace" }) {
  const { t } = useTranslation();
  const { isAdmin } = useUserRole();
  const all = mode === "workspace";
  const { data: keys } = useApiKeys(all);
  const { data: settings } = useApiSettings();
  const updateSettings = useUpdateApiSettingsMutation();
  const [opened, { open, close }] = useDisclosure(false);

  const title = all ? t("API management") : t("API keys");
  const canCreate = !settings?.restrictToAdmins || isAdmin;

  if (all && !isAdmin) {
    return (
      <Text c="dimmed">{t("Only administrators can manage API keys.")}</Text>
    );
  }

  return (
    <>
      <DocumentTitle title={title} />
      <SettingsTitle title={title} />

      {all ? (
        <Paper withBorder p="md" radius="md" mb="lg">
          <Group justify="space-between" wrap="nowrap">
            <div>
              <Text fw={500}>{t("Restrict API access to administrators")}</Text>
              <Text size="sm" c="dimmed">
                {t(
                  "When enabled, only owners and admins can create and use API keys. Keys of other members stop working.",
                )}
              </Text>
            </div>
            <Switch
              checked={!!settings?.restrictToAdmins}
              disabled={!settings || updateSettings.isPending}
              onChange={(e) => updateSettings.mutate(e.currentTarget.checked)}
            />
          </Group>
        </Paper>
      ) : (
        <Text size="sm" c="dimmed" mb="md">
          {t(
            "API keys let scripts and integrations call the Docmost API on your behalf, with your permissions.",
          )}{" "}
          <Text span size="sm" ff="monospace">
            {getAppUrl()}/api
          </Text>
        </Text>
      )}

      {!all && !canCreate && (
        <Alert color="gray" variant="light" mb="md">
          {t("API access is restricted to administrators in this workspace.")}
        </Alert>
      )}

      {!all && canCreate && (
        <Group justify="flex-end" mb="md">
          <Button leftSection={<IconPlus size={16} />} onClick={open}>
            {t("Create API key")}
          </Button>
        </Group>
      )}

      <ApiKeyTable keys={keys ?? []} showCreator={all} />
      <CreateApiKeyModal opened={opened} onClose={close} />
    </>
  );
}

export function UserApiKeysPage() {
  return <ApiKeysPage mode="account" />;
}

export function WorkspaceApiKeysPage() {
  return <ApiKeysPage mode="workspace" />;
}
