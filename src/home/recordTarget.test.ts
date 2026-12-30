import type { AccountResponse } from '@/api/types';
import { recordableAccounts, recordTarget } from './recordTarget';

function account(id: string, over: Partial<AccountResponse> = {}): AccountResponse {
  return {
    id,
    name: id.toUpperCase(),
    balance: 0,
    currency: 'USD',
    overdraftLimit: null,
    subtype: { type: 'cash' },
    status: 'Opened',
    role: 'owner',
    version: 1,
    ...over,
  };
}

const ids = (accounts: AccountResponse[]) => accounts.map((a) => a.id);

describe('recordableAccounts', () => {
  it('keeps the opened accounts the user can edit', () => {
    const accounts = [
      account('owned'),
      account('edited', { role: 'editor' }),
      account('viewed', { role: 'viewer' }),
      account('closed', { status: 'Closed' }),
    ];
    expect(ids(recordableAccounts(accounts))).toEqual(['owned', 'edited']);
  });

  it('follows the order of home, so assets and loans come last', () => {
    const accounts = [
      account('a', { subtype: { type: 'loan' } }),
      account('b', { subtype: { type: 'bankAccount' } }),
      account('c', { subtype: { type: 'cash' } }),
    ];
    expect(ids(recordableAccounts(accounts))).toEqual(['c', 'b', 'a']);
  });

  it('includes accounts that home shows in sub-groups', () => {
    const bank = (id: string, bankName: string) =>
      account(id, { subtype: { type: 'bankAccount', bankName } });
    const accounts = [
      bank('1', 'Privat'),
      bank('2', 'Mono'),
      bank('3', 'Privat'),
      bank('4', 'Mono'),
      bank('5', 'Privat'),
      bank('6', 'Mono'),
    ];
    expect(ids(recordableAccounts(accounts))).toEqual(['2', '4', '6', '1', '3', '5']);
  });
});

describe('recordTarget', () => {
  const a = account('a');
  const b = account('b');

  it.each([
    ['uses the default and lets the server apply it', 'b', null, b, undefined],
    ['sends the first account without a default', null, null, a, 'a'],
    ['sends the first account when the default is unusable', 'closed', null, a, 'a'],
    ['sends a picked account', 'b', 'a', a, 'a'],
    ['treats picking the default as not switched', 'b', 'b', b, undefined],
    ['ignores a pick that disappeared', 'b', 'gone', b, undefined],
  ])('%s', (_, defaultId, pickedId, target, sendId) => {
    expect(recordTarget([a, b], defaultId, pickedId)).toEqual({ account: target, sendId });
  });

  it('has no target without accounts', () => {
    expect(recordTarget([], 'b', null)).toBeNull();
  });
});
