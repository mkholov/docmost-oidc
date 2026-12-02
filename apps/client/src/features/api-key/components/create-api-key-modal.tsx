import { useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  Group,
  Modal,
  Select,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useTranslation } from "react-i18next";
import CopyTextButton from "@/components/common/copy.tsx";
import { useCreateApiKeyMutation } from "../queries/api-key-query.ts";

const EXPIRY_OPTIONS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "180", label: "180 days" },
  { value: "365", label: "1 year" },
  { value: "never", label: "Never" },
];

export function CreateApiKeyModal({
  opened,
  onClose,
}: {
  opened: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const mutation = useCreateApiKeyMutation();
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState("90");
  const [readOnly, setReadOnly] = useState(false);
  const [token, setToken] = useState<string | null>(null);

  const close = () => {
    setName("");
    setExpiry("90");
    setReadOnly(false);
    setToken(null);
    onClose();
  };

  const submit = async () => {
    const expiresAt =
      expiry === "never"
        ? null
        : new Date(Date.now() + Number(expiry) * 86400000).toISOString();
    const result = await mutation.mutateAsync({
      name: name.trim(),
      expiresAt,
      scopes: readOnly ? ["read"] : ["read", "write"],
    });
    setToken(result.token);
  };

  return (
    <Modal
      opened={opened}
      onClose={close}
      title={token ? t("API key created") : t("Create API key")}
      size={520}
    >
      {token ? (
        <Stack>
          <Alert color="yellow" variant="light">
            {t(
              "Copy the key now. For security reasons it will not be shown again.",
            )}
          </Alert>
          <TextInput
            value={token}
            readOnly
            variant="filled"
            rightSection={<CopyTextButton text={token} />}
            onFocus={(e) => e.currentTarget.select()}
          />
          <Text size="xs" c="dimmed">
            {t("Use it as a bearer token: Authorization: Bearer <key>")}
          </Text>
          <Group justify="flex-end">
            <Button onClick={close}>{t("Done")}</Button>
          </Group>
        </Stack>
      ) : (
        <Stack>
          <TextInput
            label={t("Name")}
            placeholder={t("e.g. CI pipeline")}
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            maxLength={100}
            data-autofocus
          />
          <Select
            label={t("Expiration")}
            data={EXPIRY_OPTIONS.map((o) => ({ ...o, label: t(o.label) }))}
            value={expiry}
            onChange={(v) => v && setExpiry(v)}
            allowDeselect={false}
          />
          <Checkbox
            label={t("Read-only")}
            description={t("The key can read content but cannot change it.")}
            checked={readOnly}
            onChange={(e) => setReadOnly(e.currentTarget.checked)}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={close}>
              {t("Cancel")}
            </Button>
            <Button
              onClick={submit}
              disabled={!name.trim()}
              loading={mutation.isPending}
            >
              {t("Create")}
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  );
}
