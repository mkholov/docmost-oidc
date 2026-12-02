import { useMemo, useState } from "react";
import {
  Anchor,
  Button,
  Group,
  Select,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { useDebouncedValue } from "@mantine/hooks";
import { IconSearch } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import SettingsTitle from "@/components/settings/settings-title";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { useGetSpacesQuery } from "@/features/space/queries/space-query";
import { buildPageUrl } from "@/features/page/page.utils.ts";
import { useVerificationList } from "../queries/page-verification-query.ts";
import { VerificationStatus } from "../services/page-verification-service.ts";
import {
  formatDate,
  STATUS_META,
  VerificationStatusBadge,
} from "../components/verification-status.tsx";

export default function VerifiedPages() {
  const { t, i18n } = useTranslation();
  const [search, setSearch] = useState("");
  const [query] = useDebouncedValue(search, 300);
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  const { data: spaces } = useGetSpacesQuery({ limit: 100 });
  const spaceOptions = useMemo(
    () => spaces?.items?.map((s) => ({ value: s.id, label: s.name })) ?? [],
    [spaces],
  );
  const statusOptions = (Object.keys(STATUS_META) as VerificationStatus[]).map(
    (s) => ({ value: s, label: t(STATUS_META[s].label) }),
  );

  const { data, isLoading } = useVerificationList({
    query: query || undefined,
    spaceId: spaceId ?? undefined,
    status: (status as VerificationStatus) ?? undefined,
    page,
    limit: 50,
  });

  const resetPage =
    (setter: (v: string | null) => void) => (v: string | number | null) => {
      setter(v == null ? null : String(v));
      setPage(1);
    };

  return (
    <>
      <DocumentTitle title={t("Verified pages")} />
      <SettingsTitle title={t("Verified pages")} />

      <Group mb="md" gap="sm">
        <TextInput
          leftSection={<IconSearch size={16} />}
          placeholder={t("Search by title")}
          value={search}
          onChange={(e) => {
            setSearch(e.currentTarget.value);
            setPage(1);
          }}
          w={240}
        />
        <Select
          placeholder={t("All spaces")}
          data={spaceOptions}
          value={spaceId}
          onChange={resetPage(setSpaceId)}
          clearable
          searchable
          w={200}
        />
        <Select
          placeholder={t("Any status")}
          data={statusOptions}
          value={status}
          onChange={resetPage(setStatus)}
          clearable
          w={180}
        />
      </Group>

      <Table.ScrollContainer minWidth={640}>
        <Table highlightOnHover verticalSpacing="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{t("Page")}</Table.Th>
              <Table.Th>{t("Space")}</Table.Th>
              <Table.Th>{t("Status")}</Table.Th>
              <Table.Th>{t("Verified")}</Table.Th>
              <Table.Th>{t("Expires")}</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {data?.items.map((item) => (
              <Table.Tr key={item.id}>
                <Table.Td>
                  <Anchor
                    component={Link}
                    to={buildPageUrl(
                      item.spaceSlug,
                      item.slugId,
                      item.title ?? undefined,
                    )}
                    size="sm"
                  >
                    {item.icon ? `${item.icon} ` : ""}
                    {item.title || t("Untitled")}
                  </Anchor>
                </Table.Td>
                <Table.Td>
                  <Text size="sm">{item.spaceName}</Text>
                </Table.Td>
                <Table.Td>
                  <VerificationStatusBadge status={item.status} />
                </Table.Td>
                <Table.Td>
                  <Text size="sm">
                    {formatDate(item.verifiedAt, i18n.language)}
                  </Text>
                  {item.verifiedByName && (
                    <Text size="xs" c="dimmed">
                      {item.verifiedByName}
                    </Text>
                  )}
                </Table.Td>
                <Table.Td>
                  <Text size="sm">
                    {item.expiresAt
                      ? formatDate(item.expiresAt, i18n.language)
                      : t("Never")}
                  </Text>
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>

      {!isLoading && data?.items.length === 0 && (
        <Text c="dimmed" ta="center" py="xl" size="sm">
          {t(
            "No verified pages yet. Open a page and choose “Verify page” in its menu.",
          )}
        </Text>
      )}

      {(page > 1 || data?.hasMore) && (
        <Group justify="center" mt="md">
          <Button
            variant="default"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            {t("Prev")}
          </Button>
          <Button
            variant="default"
            disabled={!data?.hasMore}
            onClick={() => setPage((p) => p + 1)}
          >
            {t("Next")}
          </Button>
        </Group>
      )}
    </>
  );
}
