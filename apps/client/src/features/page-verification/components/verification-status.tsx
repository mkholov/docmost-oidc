import { Badge, BadgeProps } from "@mantine/core";
import {
  IconAlertTriangle,
  IconClockExclamation,
  IconRosetteDiscountCheck,
  IconRosetteDiscountCheckOff,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import { VerificationStatus } from "../services/page-verification-service.ts";

export const STATUS_META: Record<
  VerificationStatus,
  { color: string; label: string; icon: typeof IconRosetteDiscountCheck }
> = {
  verified: {
    color: "green",
    label: "Verified",
    icon: IconRosetteDiscountCheck,
  },
  expiring: {
    color: "yellow",
    label: "Expiring soon",
    icon: IconClockExclamation,
  },
  expired: { color: "red", label: "Expired", icon: IconAlertTriangle },
  invalidated: {
    color: "orange",
    label: "Needs review",
    icon: IconRosetteDiscountCheckOff,
  },
};

export function VerificationStatusBadge({
  status,
  ...props
}: { status: VerificationStatus } & BadgeProps) {
  const { t } = useTranslation();
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  return (
    <Badge
      color={meta.color}
      variant="light"
      leftSection={<Icon size={14} />}
      {...props}
    >
      {t(meta.label)}
    </Badge>
  );
}

export function formatDate(value: string | null | undefined, lang?: string) {
  if (!value) return "";
  return new Date(value).toLocaleDateString(lang, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}
