import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { ActivityIndicator, Pressable, SectionList, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { AccountResponse } from '@/api/types';
import { formatMoney } from '@/lib/format';
import { buildAccountGroups, type AccountGroup } from './accountGroups';
import { accountNameParts } from './accountName';
import { useAccounts } from './useAccounts';
import { configurationQueryKey } from './useConfiguration';

// `nested` rows sit under a sub-group header that already names the institution.
type Row =
  | { type: 'account'; account: AccountResponse; nested: boolean }
  | { type: 'subgroup'; group: AccountGroup };

function GroupHeader({
  label,
  collapsed,
  nested,
  onToggle,
}: {
  label: string;
  collapsed: boolean;
  nested?: boolean;
  onToggle: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ expanded: !collapsed }}
      onPress={onToggle}
      className={`flex-row items-center ${nested ? 'pb-1 pl-4 pt-3' : 'pb-1 pt-4'}`}
    >
      <Text className="w-4 text-sm text-gray-500">{collapsed ? '▸' : '▾'}</Text>
      <Text
        className={
          nested ? 'text-sm text-gray-600' : 'text-sm font-semibold uppercase text-gray-500'
        }
      >
        {label}
      </Text>
    </Pressable>
  );
}

// The short name (ADR 009): the balance shows the currency, and a sub-header
// the qualifier.
function AccountRow({ account, nested }: { account: AccountResponse; nested: boolean }) {
  const { i18n } = useTranslation();
  const qualifier = nested ? null : accountNameParts(account).qualifier;
  return (
    <View
      className={`flex-row items-center justify-between border-b border-gray-100 py-3 ${nested ? 'pl-4' : ''}`}
    >
      <View className="flex-1">
        <Text className="text-base" numberOfLines={1}>
          {account.name}
        </Text>
        {qualifier ? (
          <Text className="text-sm text-gray-500" numberOfLines={1}>
            {qualifier}
          </Text>
        ) : null}
      </View>
      <Text className="ml-3 text-base font-semibold">
        {formatMoney(account.balance, account.currency, i18n.language)}
      </Text>
    </View>
  );
}

export function AccountList({ onCreate }: { onCreate: () => void }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const accounts = useAccounts();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  // The profile too: it holds the default that "Recording to" starts on.
  const refresh = () => {
    void accounts.refetch();
    void queryClient.invalidateQueries({ queryKey: configurationQueryKey });
  };

  if (accounts.isPending) return <ActivityIndicator className="flex-1" />;
  if (accounts.isError)
    return (
      <View className="flex-1 items-center justify-center p-6">
        <Text className="text-base text-gray-700">{t('home.accountsError')}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={refresh}
          className="mt-3 rounded-lg border border-gray-300 px-4 py-2"
        >
          <Text className="text-base">{t('home.retry')}</Text>
        </Pressable>
      </View>
    );

  const rows = (group: AccountGroup): Row[] =>
    group.subgroups
      ? group.subgroups.flatMap((sub): Row[] => [
          { type: 'subgroup', group: sub },
          ...(collapsed.has(sub.key)
            ? []
            : sub.accounts.map((account): Row => ({ type: 'account', account, nested: true }))),
        ])
      : group.accounts.map((account) => ({ type: 'account', account, nested: false }));

  return (
    <SectionList
      testID="accounts"
      sections={buildAccountGroups(accounts.data).map((group) => ({
        ...group,
        data: collapsed.has(group.key) ? [] : rows(group),
      }))}
      keyExtractor={(row) => (row.type === 'account' ? row.account.id : row.group.key)}
      refreshing={accounts.isRefetching}
      onRefresh={refresh}
      stickySectionHeadersEnabled={false}
      contentContainerClassName="flex-grow px-4"
      renderSectionHeader={({ section }) => (
        <GroupHeader
          label={section.label}
          collapsed={collapsed.has(section.key)}
          onToggle={() => toggle(section.key)}
        />
      )}
      renderItem={({ item }) =>
        item.type === 'subgroup' ? (
          <GroupHeader
            label={item.group.label}
            collapsed={collapsed.has(item.group.key)}
            nested
            onToggle={() => toggle(item.group.key)}
          />
        ) : (
          <AccountRow account={item.account} nested={item.nested} />
        )
      }
      ListFooterComponent={
        accounts.data.length > 0 ? (
          <Pressable accessibilityRole="button" onPress={onCreate} className="py-4">
            <Text className="text-base text-blue-600">{t('accounts.create.add')}</Text>
          </Pressable>
        ) : undefined
      }
      ListEmptyComponent={
        <View className="flex-1 items-center justify-center p-6">
          <Text className="text-center text-base text-gray-700">{t('home.noAccounts')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={onCreate}
            className="mt-3 rounded-lg bg-blue-600 px-4 py-3"
          >
            <Text className="text-base font-semibold text-white">{t('home.createAccount')}</Text>
          </Pressable>
        </View>
      }
    />
  );
}
