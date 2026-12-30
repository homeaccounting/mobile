import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { ApiError, NetworkError } from '@/api/client';
import {
  ACCOUNT_SUBTYPE_TYPES,
  SUPPORTED_CURRENCIES,
  type AccountSubtypeType,
  type SupportedCurrency,
} from '@/api/types';
import {
  hasOverdraftLimit,
  validateCreateAccount,
  type CreateAccountField,
  type FieldErrors,
} from './createAccount';
import { useConfiguration } from './useConfiguration';
import { useCreateAccount } from './useCreateAccount';

interface Props {
  visible: boolean;
  onClose: () => void;
}

export function CreateAccountSheet({ visible, onClose }: Props) {
  // Read here, not in the form, so the profile is loaded by the time the form opens.
  const { data: configuration } = useConfiguration();
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <CreateAccountForm
        profileCurrency={SUPPORTED_CURRENCIES.find((c) => c === configuration?.defaultCurrency)}
        onClose={onClose}
      />
    </Modal>
  );
}

// iOS's decimal pad has no minus sign.
const SIGNED_KEYBOARD = Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric';

const SERVER_FIELDS: Partial<Record<string, CreateAccountField>> = {
  name: 'name',
  currency: 'currency',
  initialBalance: 'openingBalance',
  overdraftLimit: 'overdraftLimit',
};

function CreateAccountForm({
  profileCurrency,
  onClose,
}: {
  profileCurrency: SupportedCurrency | undefined;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const create = useCreateAccount();
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountSubtypeType>('cash');
  // null until the user picks one, so a profile that loads after mount is still picked up.
  const [pickedCurrency, setPickedCurrency] = useState<SupportedCurrency | null>(null);
  const currency = pickedCurrency ?? profileCurrency ?? 'USD';
  const [openingBalance, setOpeningBalance] = useState('');
  const [overdraftLimit, setOverdraftLimit] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string[]>([]);
  const inFlight = useRef(false);
  const withLimit = hasOverdraftLimit(type);

  function chooseType(next: AccountSubtypeType) {
    setType(next);
    if (next !== type) setOverdraftLimit('');
    setErrors({});
  }

  function showFailure(error: Error) {
    if (error instanceof NetworkError) return setBanner([t('accounts.create.noResponse')]);
    if (!(error instanceof ApiError)) return setBanner([t('errors.generic')]);
    if (!error.fieldErrors)
      return setBanner([error.status === 400 ? error.message : t('errors.generic')]);
    const shown: FieldErrors = {};
    const rest: string[] = [];
    for (const [key, text] of Object.entries(error.fieldErrors)) {
      const field = SERVER_FIELDS[key];
      if (field && (field !== 'overdraftLimit' || withLimit)) shown[field] = text;
      else rest.push(text);
    }
    setErrors(shown);
    setBanner(rest);
  }

  function submit() {
    if (inFlight.current) return;
    setBanner([]);
    const result = validateCreateAccount({ name, type, currency, openingBalance, overdraftLimit });
    if (!result.ok) {
      setErrors(
        Object.fromEntries(Object.entries(result.errors).map(([field, key]) => [field, t(key)])),
      );
      return;
    }
    setErrors({});
    inFlight.current = true;
    // Callbacks passed to mutate() are skipped once the form has unmounted, so a late
    // success can't close a form that was cancelled and opened again.
    create.mutate(result.request, {
      onSuccess: onClose,
      onError: showFailure,
      onSettled: () => {
        inFlight.current = false;
      },
    });
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      className="flex-1 bg-white"
    >
      <ScrollView contentContainerClassName="p-6" keyboardShouldPersistTaps="handled">
        <View className="flex-row items-center justify-between">
          <Text className="text-xl font-semibold">{t('accounts.create.title')}</Text>
          <Pressable accessibilityRole="button" onPress={onClose}>
            <Text className="text-base text-blue-600">{t('accounts.create.cancel')}</Text>
          </Pressable>
        </View>

        <Field
          label={t('accounts.create.name')}
          value={name}
          onChangeText={setName}
          error={errors.name}
        />
        <Choice
          label={t('accounts.create.type')}
          options={ACCOUNT_SUBTYPE_TYPES}
          selected={type}
          optionLabel={(kind) => t(`accounts.subtype.${kind}`)}
          onSelect={chooseType}
        />
        <Choice
          label={t('accounts.create.currency')}
          options={SUPPORTED_CURRENCIES}
          selected={currency}
          optionLabel={(code) => code}
          onSelect={setPickedCurrency}
          error={errors.currency}
        />
        <Field
          label={t('accounts.create.openingBalance')}
          value={openingBalance}
          onChangeText={setOpeningBalance}
          keyboardType={withLimit ? SIGNED_KEYBOARD : 'decimal-pad'}
          hint={withLimit ? undefined : t('accounts.create.spendHint')}
          error={errors.openingBalance}
        />
        {withLimit ? (
          <Field
            label={t('accounts.create.overdraftLimit')}
            value={overdraftLimit}
            onChangeText={setOverdraftLimit}
            keyboardType="decimal-pad"
            hint={t(
              type === 'loan' ? 'accounts.create.loanLimitHint' : 'accounts.create.limitHint',
            )}
            error={errors.overdraftLimit}
          />
        ) : null}

        {banner.map((m) => (
          <Text key={m} className="mt-4 text-sm text-red-600">
            {m}
          </Text>
        ))}
        <Pressable
          accessibilityRole="button"
          disabled={create.isPending}
          onPress={submit}
          className={`mt-6 items-center rounded-lg bg-blue-600 py-3 ${create.isPending ? 'opacity-50' : ''}`}
        >
          <Text className="text-base font-semibold text-white">{t('accounts.create.submit')}</Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Field({
  label,
  hint,
  error,
  ...input
}: Pick<TextInputProps, 'value' | 'onChangeText' | 'keyboardType'> & {
  label: string;
  hint?: string;
  error?: string;
}) {
  return (
    <View className="mt-5">
      <Text className="text-sm text-gray-500">{label}</Text>
      <TextInput
        {...input}
        accessibilityLabel={label}
        className="mt-1 rounded-lg border border-gray-300 px-3 py-2 text-base"
      />
      {error ? <Text className="mt-1 text-sm text-red-600">{error}</Text> : null}
      {hint ? <Text className="mt-1 text-sm text-gray-500">{hint}</Text> : null}
    </View>
  );
}

function Choice<T extends string>({
  label,
  options,
  selected,
  optionLabel,
  onSelect,
  error,
}: {
  label: string;
  options: readonly T[];
  selected: T;
  optionLabel: (option: T) => string;
  onSelect: (option: T) => void;
  error?: string;
}) {
  return (
    <View className="mt-5">
      <Text className="text-sm text-gray-500">{label}</Text>
      <View className="mt-1 flex-row flex-wrap">
        {options.map((option) => (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: option === selected }}
            onPress={() => onSelect(option)}
            className={`mb-2 mr-2 rounded-lg border px-4 py-2 ${option === selected ? 'border-blue-600 bg-blue-50' : 'border-gray-300'}`}
          >
            <Text className="text-base">{optionLabel(option)}</Text>
          </Pressable>
        ))}
      </View>
      {error ? <Text className="text-sm text-red-600">{error}</Text> : null}
    </View>
  );
}
