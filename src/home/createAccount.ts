import { z } from 'zod';
import {
  ACCOUNT_SUBTYPE_TYPES,
  SUPPORTED_CURRENCIES,
  type AccountSubtypeType,
  type CreateAccountRequest,
  type SupportedCurrency,
} from '@/api/types';
import { parseAmount } from '@/lib/amount';

/** The form as typed: amounts stay text until they are validated. */
export interface CreateAccountValues {
  name: string;
  type: AccountSubtypeType;
  currency: SupportedCurrency;
  openingBalance: string;
  overdraftLimit: string;
}

export type CreateAccountField = keyof CreateAccountValues;
/** i18n keys by field. */
export type FieldErrors = Partial<Record<CreateAccountField, string>>;

/** The other types can get a limit on web. */
export const hasOverdraftLimit = (type: AccountSubtypeType): boolean =>
  type === 'bankAccount' || type === 'loan';

const message = (key: string) => `accounts.create.${key}`;

const amount = z.string().transform((input, ctx) => {
  const value = parseAmount(input);
  if (value !== null) return value;
  ctx.addIssue({ code: 'custom', message: message('invalidAmount') });
  return z.NEVER;
});

const schema = z
  .object({
    name: z.string().trim().min(1, message('nameRequired')).max(120, message('nameTooLong')),
    type: z.enum(ACCOUNT_SUBTYPE_TYPES),
    currency: z.enum(SUPPORTED_CURRENCIES),
    openingBalance: amount,
    overdraftLimit: amount.pipe(z.number().nonnegative(message('limitNegative'))).optional(),
  })
  .superRefine(({ type, openingBalance, overdraftLimit }, ctx) => {
    if (openingBalance >= 0) return;
    if (!hasOverdraftLimit(type))
      ctx.addIssue({
        code: 'custom',
        path: ['openingBalance'],
        message: message('negativeNotAllowed'),
      });
    else if (overdraftLimit === undefined || overdraftLimit < -openingBalance)
      ctx.addIssue({
        code: 'custom',
        path: ['overdraftLimit'],
        message: message('limitMustCover'),
      });
  });

export function validateCreateAccount(
  values: CreateAccountValues,
): { ok: true; request: CreateAccountRequest } | { ok: false; errors: FieldErrors } {
  const limit = hasOverdraftLimit(values.type) ? values.overdraftLimit.trim() : '';
  const parsed = schema.safeParse({ ...values, overdraftLimit: limit || undefined });
  if (!parsed.success) {
    const errors: FieldErrors = {};
    for (const issue of parsed.error.issues)
      errors[issue.path[0] as CreateAccountField] ??= issue.message;
    return { ok: false, errors };
  }
  const { name, type, currency, openingBalance, overdraftLimit } = parsed.data;
  return {
    ok: true,
    request: {
      name,
      currency,
      initialBalance: openingBalance,
      ...(overdraftLimit === undefined ? {} : { overdraftLimit }),
      subtype: { type },
    },
  };
}
