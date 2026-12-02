import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Divider,
  Group,
  Loader,
  Modal,
  Select,
  Stack,
  Text,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import { useTranslation } from "react-i18next";
import useCurrentUser from "@/features/user/hooks/use-current-user.ts";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import {
  useCreateVerificationMutation,
  useDeleteVerificationMutation,
  usePageVerificationInfo,
  useUpdateVerificationMutation,
  useVerifyPageMutation,
} from "../queries/page-verification-query.ts";
import { PeriodUnit } from "../services/page-verification-service.ts";
import { UserMultiSelect } from "./user-multi-select.tsx";
import { formatDate, VerificationStatusBadge } from "./verification-status.tsx";

const PERIODS: { value: string; label: string }[] = [
  { value: "1-week", label: "Every week" },
  { value: "2-week", label: "Every 2 weeks" },
  { value: "1-month", label: "Every month" },
  { value: "3-month", label: "Every 3 months" },
  { value: "6-month", label: "Every 6 months" },
  { value: "1-year", label: "Every year" },
  { value: "never", label: "Never expires" },
];

function toPeriodValue(amount: number | null, unit: PeriodUnit | null) {
  if (!amount || !unit) return "never";
  return `${amount}-${unit}`;
}

function fromPeriodValue(value: string) {
  if (value === "never") return { periodAmount: null, periodUnit: null };
  const [amount, unit] = value.split("-");
  return { periodAmount: Number(amount), periodUnit: unit as PeriodUnit };
}

export function PageVerificationModal({
  pageId,
  opened,
  onClose,
}: {
  pageId: string;
  opened: boolean;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const { data: currentUser } = useCurrentUser();
  const { data: info, isLoading } = usePageVerificationInfo(
    opened ? pageId : undefined,
  );
  const createMutation = useCreateVerificationMutation(pageId);
  const updateMutation = useUpdateVerificationMutation(pageId);
  const deleteMutation = useDeleteVerificationMutation(pageId);
  const verifyMutation = useVerifyPageMutation(pageId);

  const verification = info?.verification;
  const [editing, setEditing] = useState(false);
  const [period, setPeriod] = useState("3-month");
  const [verifierIds, setVerifierIds] = useState<string[]>([]);

  useEffect(() => {
    if (!opened || !info) return;
    if (info.verification) {
      setPeriod(
        toPeriodValue(
          info.verification.periodAmount,
          info.verification.periodUnit,
        ),
      );
      setVerifierIds(info.verifiers.map((v) => v.id));
      setEditing(false);
    } else {
      setPeriod("3-month");
      setVerifierIds(currentUser?.user ? [currentUser.user.id] : []);
      setEditing(true);
    }
  }, [opened, info, currentUser?.user]);

  const periodOptions = PERIODS.map((p) => ({
    value: p.value,
    label: t(p.label),
  }));
  if (!periodOptions.some((p) => p.value === period)) {
    periodOptions.unshift({ value: period, label: period });
  }

  const initialUsers = [
    ...(info?.verifiers ?? []),
    ...(currentUser?.user
      ? [
          {
            id: currentUser.user.id,
            name: currentUser.user.name,
            email: currentUser.user.email,
            avatarUrl: currentUser.user.avatarUrl,
          },
        ]
      : []),
  ];

  const save = async () => {
    const payload = { pageId, verifierIds, ...fromPeriodValue(period) };
    if (verification) await updateMutation.mutateAsync(payload);
    else await createMutation.mutateAsync(payload);
    setEditing(false);
  };

  const confirmRemove = () =>
    modals.openConfirmModal({
      title: t("Remove verification"),
      children: (
        <Text size="sm">
          {t("The page will no longer show a verification status.")}
        </Text>
      ),
      labels: { confirm: t("Remove"), cancel: t("Cancel") },
      confirmProps: { color: "red" },
      onConfirm: () => deleteMutation.mutate(undefined),
    });

  return (
    <Modal
      opened={opened}
      onClose={onClose}
      title={t("Page verification")}
      size={520}
    >
      {isLoading || !info ? (
        <Group justify="center" p="lg">
          <Loader size="sm" />
        </Group>
      ) : (
        <Stack gap="md">
          {verification && (
            <Stack gap={6}>
              <Group gap="sm">
                <VerificationStatusBadge
                  status={verification.status}
                  size="lg"
                />
              </Group>
              {verification.verifiedAt && !verification.invalidatedAt && (
                <Text size="sm" c="dimmed">
                  {t("Verified by {{name}} on {{date}}", {
                    name: verification.verifiedBy?.name ?? "—",
                    date: formatDate(verification.verifiedAt, i18n.language),
                  })}
                </Text>
              )}
              {verification.expiresAt && !verification.invalidatedAt && (
                <Text size="sm" c="dimmed">
                  {t("Valid until {{date}}", {
                    date: formatDate(verification.expiresAt, i18n.language),
                  })}
                </Text>
              )}
              {verification.status === "invalidated" && (
                <Alert color="orange" variant="light">
                  {verification.verifiedAt
                    ? t(
                        "The page was changed after it was verified. A verifier needs to review and verify it again.",
                      )
                    : t("The page has not been verified yet.")}
                </Alert>
              )}
              {verification.status === "expired" && (
                <Alert color="red" variant="light">
                  {t(
                    "The verification has expired. A verifier needs to review the page and verify it again.",
                  )}
                </Alert>
              )}
              {info.canVerify && (
                <Button
                  mt="xs"
                  color="green"
                  loading={verifyMutation.isPending}
                  onClick={() => verifyMutation.mutate(undefined)}
                >
                  {verification.status === "verified"
                    ? t("Verify again")
                    : t("Verify page")}
                </Button>
              )}
            </Stack>
          )}

          {!verification && (
            <Text size="sm" c="dimmed">
              {t(
                "Verification shows readers that this page is accurate and up to date. Verifiers confirm the content periodically; editing the page resets the status.",
              )}
            </Text>
          )}

          {verification && !editing && (
            <>
              <Divider />
              <Stack gap={6}>
                <Text size="sm" fw={500}>
                  {t("Verifiers")}
                </Text>
                {info.verifiers.map((v) => (
                  <Group key={v.id} gap="sm" wrap="nowrap">
                    <CustomAvatar
                      avatarUrl={v.avatarUrl}
                      name={v.name}
                      size={24}
                    />
                    <div>
                      <Text size="sm">{v.name}</Text>
                      <Text size="xs" c="dimmed">
                        {v.email}
                      </Text>
                    </div>
                  </Group>
                ))}
                <Text size="sm" c="dimmed" mt={4}>
                  {t("Re-verification period")}:{" "}
                  {periodOptions.find((p) => p.value === period)?.label}
                </Text>
              </Stack>
              {info.canManage && (
                <Group justify="space-between">
                  <Button variant="subtle" color="red" onClick={confirmRemove}>
                    {t("Remove verification")}
                  </Button>
                  <Button variant="default" onClick={() => setEditing(true)}>
                    {t("Edit settings")}
                  </Button>
                </Group>
              )}
            </>
          )}

          {editing && info.canManage && (
            <>
              {verification && <Divider />}
              <Select
                label={t("Re-verification period")}
                data={periodOptions}
                value={period}
                onChange={(v) => v && setPeriod(v)}
                allowDeselect={false}
              />
              <UserMultiSelect
                label={t("Verifiers")}
                value={verifierIds}
                onChange={setVerifierIds}
                initialUsers={initialUsers}
              />
              <Group justify="flex-end">
                {verification && (
                  <Button variant="default" onClick={() => setEditing(false)}>
                    {t("Cancel")}
                  </Button>
                )}
                <Button
                  onClick={save}
                  disabled={verifierIds.length === 0}
                  loading={createMutation.isPending || updateMutation.isPending}
                >
                  {verification ? t("Save") : t("Enable verification")}
                </Button>
              </Group>
            </>
          )}

          {!verification && !info.canManage && (
            <Text size="sm">
              {t(
                "You do not have permission to set up verification for this page.",
              )}
            </Text>
          )}
        </Stack>
      )}
    </Modal>
  );
}
