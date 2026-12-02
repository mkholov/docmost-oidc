import { useParams, Link } from "react-router-dom";
import {
  ActionIcon,
  Alert,
  Anchor,
  Group,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { IconExternalLink, IconLock } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import CopyTextButton from "@/components/common/copy.tsx";
import { getAppUrl } from "@/lib/config.ts";
import { getPageIcon } from "@/lib";
import { buildPageUrl } from "@/features/page/page.utils.ts";
import {
  useCreateShareMutation,
  useDeleteShareMutation,
  useShareForPageQuery,
  useUpdateShareMutation,
} from "@/features/share/queries/share-query.ts";

/**
 * "Publish" tab of the Share dialog: public web sharing of a page.
 * Based on the community ShareModal (features/share/components/share-modal.tsx).
 */
export function PagePublishTab({
  pageId,
  readOnly,
  isRestricted,
  workspaceSharingDisabled,
  spaceSharingDisabled,
}: {
  pageId: string;
  readOnly?: boolean;
  isRestricted?: boolean;
  workspaceSharingDisabled?: boolean;
  spaceSharingDisabled?: boolean;
}) {
  const { t } = useTranslation();
  const { pageSlug, spaceSlug } = useParams();
  const { data: share } = useShareForPageQuery(pageId);
  const createShare = useCreateShareMutation();
  const updateShare = useUpdateShareMutation();
  const deleteShare = useDeleteShareMutation();

  const isShared = !!share && share.level === 0;
  const isInherited = !!share && share.level > 0;
  const publicLink = `${getAppUrl()}/share/${share?.key}/p/${pageSlug}`;
  const busy =
    createShare.isPending || updateShare.isPending || deleteShare.isPending;

  if (workspaceSharingDisabled || spaceSharingDisabled) {
    return (
      <Alert icon={<IconLock size={18} />} color="gray" variant="light">
        <Text size="sm" fw={500}>
          {t("Public sharing is disabled")}
        </Text>
        <Text size="sm" c="dimmed">
          {workspaceSharingDisabled
            ? t("Public sharing has been disabled at the workspace level.")
            : t("Public sharing has been disabled for this space.")}
        </Text>
      </Alert>
    );
  }

  const linkField = (
    <Group gap={4} wrap="nowrap">
      <TextInput
        variant="filled"
        value={publicLink}
        readOnly
        rightSection={<CopyTextButton text={publicLink} />}
        style={{ width: "100%" }}
      />
      <ActionIcon
        component="a"
        variant="default"
        target="_blank"
        href={publicLink}
        size="lg"
        aria-label={t("Open link")}
      >
        <IconExternalLink size={16} />
      </ActionIcon>
    </Group>
  );

  if (isInherited) {
    return (
      <Stack gap="sm">
        <Text size="sm">{t("Inherits public sharing from")}</Text>
        <Anchor
          component={Link}
          underline="never"
          c="var(--mantine-color-text)"
          to={buildPageUrl(
            spaceSlug,
            share.sharedPage.slugId,
            share.sharedPage.title,
          )}
        >
          <Group gap={4} wrap="nowrap">
            {getPageIcon(share.sharedPage.icon)}
            <Text fz="sm" fw={500} lineClamp={1}>
              {share.sharedPage.title || t("untitled")}
            </Text>
          </Group>
        </Anchor>
        {linkField}
      </Stack>
    );
  }

  const toggleShare = async (value: boolean) => {
    try {
      if (value) {
        await createShare.mutateAsync({
          pageId,
          includeSubPages: true,
          searchIndexing: false,
        });
      } else if (share?.id) {
        await deleteShare.mutateAsync(share.id);
      }
    } catch {
      // query invalidation restores the switch
    }
  };

  const updateFlag = async (
    flag: "includeSubPages" | "searchIndexing",
    value: boolean,
  ) => {
    if (!share) return;
    try {
      await updateShare.mutateAsync({ shareId: share.id, [flag]: value });
    } catch {
      // query invalidation restores the switch
    }
  };

  return (
    <Stack gap="md">
      {isRestricted && (
        <Alert color="yellow" variant="light">
          {t(
            "This page has restricted access. Publishing makes it readable by anyone with the link.",
          )}
        </Alert>
      )}
      <Group justify="space-between" wrap="nowrap" gap="xl">
        <div>
          <Text size="sm">
            {isShared ? t("Shared to web") : t("Share to web")}
          </Text>
          <Text size="xs" c="dimmed">
            {isShared
              ? t("Anyone with the link can view this page")
              : t("Make this page publicly accessible")}
          </Text>
        </div>
        <Switch
          checked={isShared}
          onChange={(e) => toggleShare(e.currentTarget.checked)}
          disabled={readOnly || busy}
        />
      </Group>

      {isShared && (
        <>
          {linkField}
          <Group justify="space-between" wrap="nowrap" gap="xl">
            <div>
              <Text size="sm">{t("Include sub-pages")}</Text>
              <Text size="xs" c="dimmed">
                {t("Make sub-pages public too")}
              </Text>
            </div>
            <Switch
              checked={share.includeSubPages}
              onChange={(e) =>
                updateFlag("includeSubPages", e.currentTarget.checked)
              }
              disabled={readOnly || busy}
            />
          </Group>
          <Group justify="space-between" wrap="nowrap" gap="xl">
            <div>
              <Text size="sm">{t("Search engine indexing")}</Text>
              <Text size="xs" c="dimmed">
                {t("Allow search engines to index page")}
              </Text>
            </div>
            <Switch
              checked={share.searchIndexing}
              onChange={(e) =>
                updateFlag("searchIndexing", e.currentTarget.checked)
              }
              disabled={readOnly || busy}
            />
          </Group>
        </>
      )}
    </Stack>
  );
}
