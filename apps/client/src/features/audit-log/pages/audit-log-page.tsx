import { useMemo, useState } from "react";
import {
  Badge,
  Button,
  Code,
  Group,
  Loader,
  Popover,
  Select,
  Table,
  Text,
  Tooltip,
} from "@mantine/core";
import { DatePickerInput } from "@mantine/dates";
import { useTranslation } from "react-i18next";
import SettingsTitle from "@/components/settings/settings-title";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { useGetSpacesQuery } from "@/features/space/queries/space-query";
import useUserRole from "@/hooks/use-user-role.tsx";
import { AUDIT_EVENT_LABELS } from "../audit-event-labels.ts";
import { useAuditEventTypes, useAuditLog } from "../queries/audit-log-query.ts";
import { IAuditLogEntry } from "../services/audit-log-service.ts";
import { RetentionSettings } from "../components/retention-settings.tsx";

const GROUP_COLORS: Record<string, string> = {
  page: "blue",
  space: "grape",
  user: "teal",
  workspace: "orange",
  group: "cyan",
  comment: "gray",
  share: "lime",
  template: "indigo",
  api_key: "red",
  sso: "red",
};

export function eventLabel(t: (k: string) => string, event: string) {
  const label = AUDIT_EVENT_LABELS[event];
  return label ? t(label) : event;
}

function Details({ entry }: { entry: IAuditLogEntry }) {
  const { t } = useTranslation();
  const data = {
    ...(entry.metadata ? { metadata: entry.metadata } : {}),
    ...(entry.changes ? { changes: entry.changes } : {}),
    ...(entry.resourceId ? { resourceId: entry.resourceId } : {}),
    ...(entry.userAgent ? { userAgent: entry.userAgent } : {}),
  };
  if (Object.keys(data).length === 0) return null;
  return (
    <Popover width={420} position="left" withArrow shadow="md">
      <Popover.Target>
        <Button variant="subtle" size="compact-xs">
          {t("Details")}
        </Button>
      </Popover.Target>
      <Popover.Dropdown>
        <Code block style={{ maxHeight: 320, overflow: "auto" }}>
          {JSON.stringify(data, null, 2)}
        </Code>
      </Popover.Dropdown>
    </Popover>
  );
}

export default function AuditLogPage() {
  const { t, i18n } = useTranslation();
  const { isOwner } = useUserRole();
  const [event, setEvent] = useState<string | null>(null);
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [range, setRange] = useState<[string | null, string | null]>([
    null,
    null,
  ]);

  const { data: spaces } = useGetSpacesQuery({ limit: 100 });
  const { data: eventTypes } = useAuditEventTypes();

  const eventOptions = useMemo(() => {
    const groups = new Map<string, { value: string; label: string }[]>();
    for (const e of eventTypes ?? []) {
      const g = e.split(".")[0];
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g)!.push({ value: e, label: eventLabel(t, e) });
    }
    return [...groups.entries()].map(([g, items]) => ({
      group: g,
      items: [{ value: `${g}.`, label: `${g}.*` }, ...items],
    }));
  }, [eventTypes, t]);

  const toDate = (d: Date | string | null, endOfDay = false) => {
    if (!d) return undefined;
    const x = new Date(d);
    if (endOfDay) x.setHours(23, 59, 59, 999);
    else x.setHours(0, 0, 0, 0);
    return x.toISOString();
  };

  const { data, isLoading, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useAuditLog({
      event: event ?? undefined,
      spaceId: spaceId ?? undefined,
      from: toDate(range[0]),
      to: toDate(range[1], true),
      limit: 50,
    });
  const items = data?.pages.flatMap((p) => p.items) ?? [];

  if (!isOwner) {
    return (
      <Text c="dimmed">
        {t("Only workspace owners can view the audit log.")}
      </Text>
    );
  }

  return (
    <>
      <DocumentTitle title={t("Audit log")} />
      <SettingsTitle title={t("Audit log")} />

      <RetentionSettings />

      <Group mb="md" gap="sm" mt="lg">
        <Select
          placeholder={t("All events")}
          data={eventOptions}
          value={event}
          onChange={(v) => setEvent(v as string | null)}
          clearable
          searchable
          w={260}
        />
        <Select
          placeholder={t("All spaces")}
          data={
            spaces?.items?.map((s) => ({ value: s.id, label: s.name })) ?? []
          }
          value={spaceId}
          onChange={(v) => setSpaceId(v as string | null)}
          clearable
          searchable
          w={200}
        />
        <DatePickerInput
          type="range"
          placeholder={t("Any date")}
          value={range}
          onChange={(v) => setRange(v as [string | null, string | null])}
          clearable
          w={240}
        />
      </Group>

      <Table.ScrollContainer minWidth={760}>
        <Table verticalSpacing="xs" highlightOnHover>
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{t("Time")}</Table.Th>
              <Table.Th>{t("User")}</Table.Th>
              <Table.Th>{t("Event")}</Table.Th>
              <Table.Th>{t("Object")}</Table.Th>
              <Table.Th>{t("IP address")}</Table.Th>
              <Table.Th />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {items.map((e) => {
              const group = e.event.split(".")[0];
              const title =
                (e.metadata?.title as string) ||
                (e.metadata?.name as string) ||
                (e.metadata?.email as string) ||
                "";
              return (
                <Table.Tr key={e.id}>
                  <Table.Td>
                    <Text size="sm" style={{ whiteSpace: "nowrap" }}>
                      {new Date(e.createdAt).toLocaleString(i18n.language)}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    {e.actorName ? (
                      <Tooltip label={e.actorEmail} disabled={!e.actorEmail}>
                        <Group gap={6} wrap="nowrap">
                          <CustomAvatar
                            avatarUrl={e.actorAvatarUrl}
                            name={e.actorName}
                            size={20}
                          />
                          <Text size="sm" lineClamp={1}>
                            {e.actorName}
                          </Text>
                        </Group>
                      </Tooltip>
                    ) : (
                      <Text size="sm" c="dimmed">
                        {e.actorType === "api_key" ? t("API key") : t("System")}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Group gap={6} wrap="nowrap">
                      <Badge
                        size="xs"
                        variant="light"
                        color={GROUP_COLORS[group] ?? "gray"}
                      >
                        {group}
                      </Badge>
                      <Text size="sm">{eventLabel(t, e.event)}</Text>
                    </Group>
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm" lineClamp={1}>
                      {title}
                    </Text>
                    {e.spaceName && (
                      <Text size="xs" c="dimmed">
                        {e.spaceName}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm" c="dimmed">
                      {e.ipAddress ?? ""}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Details entry={e} />
                  </Table.Td>
                </Table.Tr>
              );
            })}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>

      {isLoading && (
        <Group justify="center" py="lg">
          <Loader size="sm" />
        </Group>
      )}
      {!isLoading && items.length === 0 && (
        <Text c="dimmed" ta="center" py="xl" size="sm">
          {t("No events found")}
        </Text>
      )}
      {hasNextPage && (
        <Group justify="center" mt="md">
          <Button
            variant="default"
            loading={isFetchingNextPage}
            onClick={() => fetchNextPage()}
          >
            {t("Load more")}
          </Button>
        </Group>
      )}
    </>
  );
}
