import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { AccountResponse, UUID } from '@/api/types';
import { formatMoney } from '@/lib/format';
import { accountNameParts, shortAccountName } from './accountName';

interface Props {
  accounts: AccountResponse[];
  selected: AccountResponse;
  defaultId: UUID | null;
  onSelect: (id: UUID) => void;
}

/** Shows the account the next prompt records to, and switches it. */
export function RecordingTo({ accounts, selected, defaultId, onSelect }: Props) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const label = t('home.recordingTo', { name: shortAccountName(selected) });
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => setOpen(true)}
        className="border-t border-gray-200 px-4 pt-2"
      >
        <Text className="text-sm text-blue-600" numberOfLines={1}>
          {label} ▾
        </Text>
      </Pressable>
      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={close}
      >
        <View className="flex-1 bg-white">
          <View className="flex-row items-center justify-between p-6 pb-2">
            <Text className="text-xl font-semibold">{t('home.recordTo')}</Text>
            <Pressable accessibilityRole="button" onPress={close}>
              <Text className="text-base text-blue-600">{t('home.close')}</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerClassName="px-6 pb-6">
            {accounts.map((account) => {
              const checked = account.id === selected.id;
              const { qualifier } = accountNameParts(account);
              return (
                <Pressable
                  key={account.id}
                  accessibilityRole="radio"
                  accessibilityLabel={shortAccountName(account)}
                  accessibilityState={{ checked }}
                  onPress={() => {
                    onSelect(account.id);
                    close();
                  }}
                  className={`mt-2 flex-row items-center justify-between rounded-lg border px-4 py-3 ${checked ? 'border-blue-600 bg-blue-50' : 'border-gray-300'}`}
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
                    {account.id === defaultId ? (
                      <Text className="text-sm text-gray-500">{t('home.defaultAccount')}</Text>
                    ) : null}
                  </View>
                  <Text className="ml-3 text-base font-semibold">
                    {formatMoney(account.balance, account.currency, i18n.language)}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
