import type { AccountResponse, UUID } from '@/api/types';
import { buildAccountGroups } from './accountGroups';

/** Accounts the user can record to, in the order home shows them. */
export function recordableAccounts(accounts: AccountResponse[]): AccountResponse[] {
  // Mirrors web's canRecordOn: owners and editors, on opened accounts.
  const recordable = accounts.filter((a) => a.status === 'Opened' && a.role !== 'viewer');
  return buildAccountGroups(recordable).flatMap((group) =>
    group.subgroups ? group.subgroups.flatMap((sub) => sub.accounts) : group.accounts,
  );
}

/**
 * Where the next prompt records, or null when nothing can be recorded to.
 *
 * `sendId` is undefined on the saved default: an account sent with the prompt would
 * override the per-type defaults that words like "cash" point to on the server.
 */
export function recordTarget(
  recordable: AccountResponse[],
  defaultId: UUID | null,
  pickedId: UUID | null,
): { account: AccountResponse; sendId: UUID | undefined } | null {
  const byId = (id: UUID | null) => recordable.find((a) => a.id === id);
  const account = byId(pickedId) ?? byId(defaultId) ?? recordable[0];
  if (!account) return null;
  return { account, sendId: account.id === defaultId ? undefined : account.id };
}
