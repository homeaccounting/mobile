import type { AccountSubtypeType } from '@/api/types';
import {
  hasOverdraftLimit,
  validateCreateAccount,
  type CreateAccountValues,
} from './createAccount';

const values = (over: Partial<CreateAccountValues> = {}): CreateAccountValues => ({
  name: 'Wallet',
  type: 'cash',
  currency: 'USD',
  openingBalance: '100',
  overdraftLimit: '',
  ...over,
});

function request(over: Partial<CreateAccountValues> = {}) {
  const result = validateCreateAccount(values(over));
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.request;
}

function errors(over: Partial<CreateAccountValues>) {
  const result = validateCreateAccount(values(over));
  return result.ok ? {} : result.errors;
}

const withLimit: AccountSubtypeType[] = ['bankAccount', 'loan'];
const withoutLimit: AccountSubtypeType[] = ['cash', 'eWallet', 'asset'];

it('gives only bank accounts and loans an overdraft limit', () => {
  expect([...withLimit, ...withoutLimit].filter(hasOverdraftLimit)).toEqual(withLimit);
});

describe('request', () => {
  it('trims the name and leaves out the limit', () => {
    expect(request({ name: ' Wallet ' })).toStrictEqual({
      name: 'Wallet',
      currency: 'USD',
      initialBalance: 100,
      subtype: { type: 'cash' },
    });
  });

  it('sends the limit of a bank account', () => {
    expect(
      request({ type: 'bankAccount', openingBalance: '-50', overdraftLimit: '50' }),
    ).toMatchObject({ initialBalance: -50, overdraftLimit: 50 });
  });

  it('sends an explicit zero limit', () => {
    expect(request({ type: 'loan', overdraftLimit: '0' }).overdraftLimit).toBe(0);
  });

  // The server reads a missing limit as "none" for a loan, so it must not become 0.
  it('omits an empty limit', () => {
    expect('overdraftLimit' in request({ type: 'loan' })).toBe(false);
  });

  it('ignores a limit left over from another type', () => {
    expect('overdraftLimit' in request({ type: 'eWallet', overdraftLimit: 'abc' })).toBe(false);
  });
});

describe('errors', () => {
  it('requires a name', () => {
    expect(errors({ name: '  ' })).toEqual({ name: 'accounts.create.nameRequired' });
  });

  it('caps the name at 120 characters', () => {
    expect(errors({ name: 'a'.repeat(120) })).toEqual({});
    expect(errors({ name: 'a'.repeat(121) })).toEqual({ name: 'accounts.create.nameTooLong' });
  });

  it('requires an opening balance', () => {
    expect(errors({ openingBalance: '' })).toEqual({
      openingBalance: 'accounts.create.invalidAmount',
    });
  });

  it.each(withoutLimit)('refuses a negative start for %s', (type) => {
    expect(errors({ type, openingBalance: '-1' })).toEqual({
      openingBalance: 'accounts.create.negativeNotAllowed',
    });
  });

  it.each(withLimit)('needs a limit covering a negative start for %s', (type) => {
    const expected = { overdraftLimit: 'accounts.create.limitMustCover' };
    expect(errors({ type, openingBalance: '-50' })).toEqual(expected);
    expect(errors({ type, openingBalance: '-50', overdraftLimit: '49' })).toEqual(expected);
  });

  it('refuses a limit that is no amount or below zero', () => {
    expect(errors({ type: 'bankAccount', overdraftLimit: 'abc' })).toEqual({
      overdraftLimit: 'accounts.create.invalidAmount',
    });
    expect(errors({ type: 'bankAccount', overdraftLimit: '-5' })).toEqual({
      overdraftLimit: 'accounts.create.limitNegative',
    });
  });

  it('reports every invalid field at once', () => {
    expect(errors({ name: '', openingBalance: 'abc' })).toEqual({
      name: 'accounts.create.nameRequired',
      openingBalance: 'accounts.create.invalidAmount',
    });
  });
});
