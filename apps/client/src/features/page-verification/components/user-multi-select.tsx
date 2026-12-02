import { useEffect, useMemo, useState } from "react";
import { useDebouncedValue } from "@mantine/hooks";
import { Group, MultiSelect, MultiSelectProps, Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { useSearchSuggestionsQuery } from "@/features/search/queries/search-query.ts";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { IUser } from "@/features/user/types/user.types.ts";

export interface UserOption {
  id: string;
  name: string;
  email?: string;
  avatarUrl?: string | null;
}

const renderOption: MultiSelectProps["renderOption"] = ({ option }) => (
  <Group gap="sm" wrap="nowrap">
    <CustomAvatar
      avatarUrl={option["avatarUrl"]}
      size={20}
      name={option.label}
    />
    <div>
      <Text size="sm" lineClamp={1}>
        {option.label}
      </Text>
      {option["email"] && (
        <Text size="xs" c="dimmed" lineClamp={1}>
          {option["email"]}
        </Text>
      )}
    </div>
  </Group>
);

/** workspace user picker that keeps the already selected users visible */
export function UserMultiSelect({
  value,
  onChange,
  initialUsers = [],
  label,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  initialUsers?: UserOption[];
  label?: string;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [query] = useDebouncedValue(search, 300);
  const { data } = useSearchSuggestionsQuery({
    query,
    includeUsers: true,
  });
  const [known, setKnown] = useState<Record<string, UserOption>>({});

  useEffect(() => {
    const next: Record<string, UserOption> = {};
    for (const u of initialUsers) next[u.id] = u;
    for (const u of (data?.users ?? []) as IUser[]) {
      next[u.id] = {
        id: u.id,
        name: u.name,
        email: u.email,
        avatarUrl: u.avatarUrl,
      };
    }
    setKnown((prev) => ({ ...prev, ...next }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, initialUsers.map((u) => u.id).join(",")]);

  const options = useMemo(
    () =>
      Object.values(known).map((u) => ({
        value: u.id,
        label: u.name,
        email: u.email,
        avatarUrl: u.avatarUrl,
      })),
    [known],
  );

  return (
    <MultiSelect
      label={label}
      data={options}
      value={value}
      onChange={onChange}
      searchable
      searchValue={search}
      onSearchChange={setSearch}
      renderOption={renderOption}
      placeholder={t("Search for users")}
      nothingFoundMessage={t("No user found")}
      filter={({ options }) => options}
      hidePickedOptions
      clearable
      maxValues={20}
    />
  );
}
