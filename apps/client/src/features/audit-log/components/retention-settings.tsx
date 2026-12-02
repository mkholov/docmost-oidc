import { useEffect, useState } from "react";
import { Button, Group, NumberInput, Paper, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  useRetentionSettings,
  useUpdateRetentionMutation,
} from "../queries/audit-log-query.ts";

/** how long audit entries and trashed pages are kept */
export function RetentionSettings() {
  const { t } = useTranslation();
  const { data } = useRetentionSettings();
  const mutation = useUpdateRetentionMutation();
  const [audit, setAudit] = useState<number | string>("");
  const [trash, setTrash] = useState<number | string>("");

  useEffect(() => {
    if (!data) return;
    setAudit(data.auditRetentionDays ?? "");
    setTrash(data.trashRetentionDays ?? "");
  }, [data]);

  const toValue = (v: number | string) =>
    v === "" || v == null ? null : Number(v);

  const dirty =
    !!data &&
    (toValue(audit) !== data.auditRetentionDays ||
      toValue(trash) !== data.trashRetentionDays);

  return (
    <Paper withBorder p="md" radius="md">
      <Text fw={500} mb={4}>
        {t("Data retention")}
      </Text>
      <Text size="sm" c="dimmed" mb="sm">
        {t(
          "Older audit entries and pages in trash are deleted automatically once a day. Leave empty to use the default.",
        )}
      </Text>
      <Group align="flex-end" gap="md">
        <NumberInput
          label={t("Keep audit log, days")}
          placeholder={String(data?.defaultAuditRetentionDays ?? 365)}
          min={7}
          max={3650}
          value={audit}
          onChange={(v) => setAudit(v as number | string)}
          w={200}
        />
        <NumberInput
          label={t("Keep pages in trash, days")}
          placeholder={String(data?.defaultTrashRetentionDays ?? 30)}
          min={1}
          max={3650}
          value={trash}
          onChange={(v) => setTrash(v as number | string)}
          w={200}
        />
        <Button
          disabled={!dirty}
          loading={mutation.isPending}
          onClick={() =>
            mutation.mutate({
              auditRetentionDays: toValue(audit),
              trashRetentionDays: toValue(trash),
            })
          }
        >
          {t("Save")}
        </Button>
      </Group>
    </Paper>
  );
}
