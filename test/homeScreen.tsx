import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { AccountResponse, PromptRequest, TransactionResponse } from '@/api/types';
import { AuthProvider } from '@/auth/AuthProvider';
import { createSessionStore } from '@/auth/session';
import i18n from '@/i18n';
import { queryClient } from '@/lib/queryClient';
import Home from '../app/(app)/index';
import { mockFetch, type RecordedRequest } from './fetch';

// Shared by the tests that render the home screen. Each of them mocks expo-secure-store
// itself, since jest.mock is hoisted per test file.

export const t = (k: string, o?: Record<string, unknown>) => i18n.t(k, o);

export function account(over: Partial<AccountResponse> = {}): AccountResponse {
  return {
    id: 'acc-1',
    name: 'Wallet',
    balance: 100,
    currency: 'USD',
    overdraftLimit: null,
    subtype: null,
    status: 'Opened',
    role: 'owner',
    version: 1,
    ...over,
  };
}

export function tx(over: Partial<TransactionResponse> = {}): TransactionResponse {
  return {
    id: 'tx-1',
    sourceAccountId: 'acc-1',
    targetAccountId: 'ext-1',
    sourceAmount: 4.5,
    sourceCurrency: 'USD',
    targetAmount: 4.5,
    targetCurrency: 'USD',
    description: 'Coffee',
    transactionType: 'expense',
    date: '2026-10-30T10:00:00Z',
    ...over,
  };
}

type Reply = Parameters<typeof mockFetch>[0];
type Answer = ReturnType<Reply>;

export function backend({
  accounts = () => [account()],
  create = () => ({ status: 200, body: account() }),
  configuration = () => ({
    status: 200,
    body: { defaultCurrency: 'USD', defaults: { account: 'acc-1' } },
  }),
  prompt = () => ({ status: 200, body: { kind: 'transactions', succeeded: [], failed: [] } }),
}: {
  accounts?: () => AccountResponse[];
  create?: (req: RecordedRequest) => Answer;
  configuration?: () => Answer;
  prompt?: (req: RecordedRequest) => Answer;
} = {}) {
  return mockFetch((req) => {
    if (req.url.endsWith('/api/accounts')) {
      if (req.method === 'POST') return create(req);
      const list = accounts();
      return { status: 200, body: { accounts: list, totalCount: list.length } };
    }
    if (req.url.endsWith('/api/users/me/configuration')) return configuration();
    if (req.url.endsWith('/api/prompt')) return prompt(req);
    return { status: 200 };
  });
}

/** Holds the first matching request until the returned function is called. Call after `backend()`. */
export function holdNext(match: (url: string, method: string) => boolean): () => Promise<void> {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  const inner = globalThis.fetch;
  let used = false;
  globalThis.fetch = (async (input: string, init?: RequestInit) => {
    const reply = inner(input, init);
    if (!used && match(input, init?.method ?? 'GET')) {
      used = true;
      await held;
    }
    return reply;
  }) as typeof fetch;
  return () => {
    release();
    return held;
  };
}

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

// The (app) group only mounts once signed in, so the session is loaded before Home renders.
export async function renderHome() {
  const store = createSessionStore();
  await store.load();
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider store={store}>
          <Home />
        </AuthProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  return store;
}

export const promptField = () => screen.getByLabelText(t('home.promptLabel'));

export const requests = (seen: RecordedRequest[], method: string, path: string) =>
  seen.filter((r) => r.method === method && r.url.endsWith(path));
export const accountRequests = (seen: RecordedRequest[]) => requests(seen, 'GET', '/api/accounts');
export const configurationRequests = (seen: RecordedRequest[]) =>
  requests(seen, 'GET', '/api/users/me/configuration');
export const promptRequests = (seen: RecordedRequest[]) =>
  requests(seen, 'POST', '/api/prompt').map((r) => JSON.parse(r.body ?? '') as PromptRequest);

export async function send(text: string) {
  await fireEvent.changeText(promptField(), text);
  await fireEvent.press(screen.getByRole('button', { name: t('home.send') }));
}
