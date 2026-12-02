import { Tooltip, UnstyledButton } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { useTranslation } from "react-i18next";
import { usePageVerificationInfo } from "../queries/page-verification-query.ts";
import { STATUS_META, formatDate } from "./verification-status.tsx";
import { PageVerificationModal } from "./page-verification-modal.tsx";

/** status icon in the page header; hidden when the page has no verification */
export function PageVerificationBadge({ pageId }: { pageId?: string }) {
  const { t, i18n } = useTranslation();
  const [opened, { open, close }] = useDisclosure(false);
  const { data } = usePageVerificationInfo(pageId);
  const v = data?.verification;
  if (!v) return null;

  const meta = STATUS_META[v.status];
  const Icon = meta.icon;
  const until =
    (v.status === "verified" || v.status === "expiring") && v.expiresAt
      ? " · " +
        t("Valid until {{date}}", {
          date: formatDate(v.expiresAt, i18n.language),
        })
      : "";

  return (
    <>
      <Tooltip label={t(meta.label) + until} openDelay={250} withArrow>
        <UnstyledButton
          onClick={open}
          aria-label={t("Page verification")}
          style={{ display: "flex", alignItems: "center" }}
        >
          <Icon
            size={20}
            stroke={1.6}
            color={`var(--mantine-color-${meta.color}-6)`}
          />
        </UnstyledButton>
      </Tooltip>
      {pageId && (
        <PageVerificationModal
          pageId={pageId}
          opened={opened}
          onClose={close}
        />
      )}
    </>
  );
}
