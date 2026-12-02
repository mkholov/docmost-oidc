import { ActionIcon, Badge, Group, Table, Text, Tooltip } from "@mantine/core";
import { modals } from "@mantine/modals";
import { IconTrash } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { IApiKey } from "../services/api-key-service.ts";
import { useRevokeApiKeyMutation } from "../queries/api-key-query.ts";

export function ApiKeyTable({
  keys,
  showCreator,
}: {
  keys: IApiKey[];
  showCreator?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const revoke = useRevokeApiKeyMutation();
  const fmt = (v: string | null) =>
    v ? new Date(v).toLocaleDateString(i18n.language) : "—";

  const confirmRevoke = (key: IApiKey) =>
    modals.openConfirmModal({
      title: t("Revoke API key"),
      children: (
        <Text size="sm">
          {t(
            "Apps and scripts using “{{name}}” will lose access immediately.",
            { name: key.name },
          )}
        </Text>
      ),
      labels: { confirm: t("Revoke"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => revoke.mutate(key.id),
    });

  if (keys.length === 0) {
    return (
      <Text size="sm" c="dimmed" ta="center" py="xl">
        {t("No API keys yet")}
      </Text>
    );
  }

  return (
    <Table.ScrollContainer minWidth={600}>
      <Table verticalSpacing="sm">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{t("Name")}</Table.Th>
            {showCreator && <Table.Th>{t("Owner")}</Table.Th>}
            <Table.Th>{t("Access")}</Table.Th>
            <Table.Th>{t("Last used")}</Table.Th>
            <Table.Th>{t("Expires")}</Table.Th>
            <Table.Th />
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {keys.map((k) => {
            const expired =
              !!k.expiresAt && new Date(k.expiresAt).getTime() < Date.now();
            return (
              <Table.Tr key={k.id}>
                <Table.Td>
                  <Text size="sm" fw={500}>
                    {k.name}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {t("Created")} {fmt(k.createdAt)}
                  </Text>
                </Table.Td>
                {showCreator && (
                  <Table.Td>
                    <Group gap={6} wrap="nowrap">
                      <CustomAvatar
                        avatarUrl={k.creatorAvatarUrl}
                        name={k.creatorName}
                        size={20}
                      />
                      <Text size="sm">{k.creatorName}</Text>
                    </Group>
                  </Table.Td>
                )}
                <Table.Td>
                  {k.scopes.includes("write") ? (
                    <Badge variant="light">{t("Read & write")}</Badge>
                  ) : (
                    <Badge variant="light" color="gray">
                      {t("Read-only")}
                    </Badge>
                  )}
                </Table.Td>
                <Table.Td>
                  <Text size="sm">
                    {k.lastUsedAt ? fmt(k.lastUsedAt) : t("Never")}
                  </Text>
                </Table.Td>
                <Table.Td>
                  {expired ? (
                    <Badge color="red" variant="light">
                      {t("Expired")}
                    </Badge>
                  ) : (
                    <Text size="sm">
                      {k.expiresAt ? fmt(k.expiresAt) : t("Never")}
                    </Text>
                  )}
                </Table.Td>
                <Table.Td>
                  <Tooltip label={t("Revoke")}>
                    <ActionIcon
                      variant="subtle"
                      color="red"
                      onClick={() => confirmRevoke(k)}
                      aria-label={t("Revoke")}
                    >
                      <IconTrash size={16} />
                    </ActionIcon>
                  </Tooltip>
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Table.ScrollContainer>
  );
}
