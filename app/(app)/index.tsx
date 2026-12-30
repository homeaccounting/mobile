import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import type { PromptResponse, UUID } from '@/api/types';
import { AccountList } from '@/home/AccountList';
import { CaptureDisabled } from '@/home/CaptureDisabled';
import { CreateAccountSheet } from '@/home/CreateAccountSheet';
import { PromptBar } from '@/home/PromptBar';
import { RecordingTo } from '@/home/RecordingTo';
import { recordableAccounts, recordTarget } from '@/home/recordTarget';
import { ResultCard } from '@/home/ResultCard';
import { SettingsSheet } from '@/home/SettingsSheet';
import { useAccounts } from '@/home/useAccounts';
import { useConfiguration } from '@/home/useConfiguration';

export default function Home() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const [result, setResult] = useState<PromptResponse | null>(null);
  // Screen state is enough to remember it until sign-out: signing out unmounts this screen.
  const [captureDisabled, setCaptureDisabled] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [creatingAccount, setCreatingAccount] = useState(false);
  // Like captureDisabled, forgotten at sign-out. Never saved: the default is changed in the profile.
  const [pickedAccountId, setPickedAccountId] = useState<UUID | null>(null);
  const { data: accounts = [] } = useAccounts({ refetchOnMount: false });
  const { data: configuration } = useConfiguration();
  const recordable = recordableAccounts(accounts);
  const defaultId = configuration?.defaults.account ?? null;
  const target = configuration ? recordTarget(recordable, defaultId, pickedAccountId) : null;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-white"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
    >
      <View className="flex-row items-center justify-between px-4 py-3">
        <Text className="text-2xl font-semibold">{t('home.title')}</Text>
        <Pressable accessibilityRole="button" onPress={() => setSettingsOpen(true)}>
          <Text className="text-base text-blue-600">{t('home.settings')}</Text>
        </Pressable>
      </View>
      <AccountList onCreate={() => setCreatingAccount(true)} />
      {result ? <ResultCard result={result} onDismiss={() => setResult(null)} /> : null}
      {captureDisabled ? (
        <CaptureDisabled />
      ) : (
        <>
          {target ? (
            <RecordingTo
              accounts={recordable}
              selected={target.account}
              defaultId={defaultId}
              onSelect={setPickedAccountId}
            />
          ) : null}
          <PromptBar
            accountId={target?.sendId}
            onSend={() => setResult(null)}
            onResult={setResult}
            onCaptureDisabled={() => setCaptureDisabled(true)}
          />
        </>
      )}
      <CreateAccountSheet visible={creatingAccount} onClose={() => setCreatingAccount(false)} />
      <SettingsSheet visible={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </KeyboardAvoidingView>
  );
}
