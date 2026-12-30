import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { AccountResponse, AccountSubtypeType } from '@/api/types';
import { queryClient } from '@/lib/queryClient';
import {
  account,
  accountRequests,
  backend,
  configurationRequests,
  holdNext,
  renderHome,
  requests,
  t,
} from './homeScreen';
import { resetSecureStore } from './secureStore';

jest.mock(
  'expo-secure-store',
  () => jest.requireActual<typeof import('./secureStore')>('./secureStore').secureStoreMock,
);

const c = (key: string) => t(`accounts.create.${key}`);
const field = (key: string) => screen.getByLabelText(c(key));
const queryField = (key: string) => screen.queryByLabelText(c(key));
const button = (key: string) => screen.getByRole('button', { name: c(key) });
const currency = (code: string) => screen.getByRole('radio', { name: code });
const type = (kind: AccountSubtypeType) =>
  screen.getByRole('radio', { name: t(`accounts.subtype.${kind}`) });
const checked = { checked: true };
const creates = (seen: Parameters<typeof requests>[0]) => requests(seen, 'POST', '/api/accounts');
const isCreate = (url: string, method: string) =>
  method === 'POST' && url.endsWith('/api/accounts');

async function openForm() {
  await fireEvent.press(await screen.findByRole('button', { name: c('add') }));
}

async function fill(name: string, balance: string) {
  await fireEvent.changeText(field('name'), name);
  await fireEvent.changeText(field('openingBalance'), balance);
}

beforeAll(() => queryClient.setDefaultOptions({ queries: { retry: false } }));

beforeEach(() => {
  queryClient.clear();
  resetSecureStore({
    'ha.serverUrl': 'https://h.example',
    'ha.accessToken': 'a',
    'ha.refreshToken': 'r',
  });
});

afterEach(() => jest.restoreAllMocks());

/** A backend whose account list grows with what is created. */
function growingBackend() {
  const accounts: AccountResponse[] = [account()];
  return backend({
    accounts: () => [...accounts],
    create: (req) => {
      const { name } = JSON.parse(req.body ?? '') as { name: string };
      const created = account({ id: `acc-${name}`, name, balance: 50 });
      accounts.push(created);
      return { status: 200, body: created };
    },
  });
}

it('creates an account from the list and leaves the defaults alone', async () => {
  const seen = growingBackend();
  await renderHome();
  await openForm();
  await fill('Pocket', '50');
  await fireEvent.press(button('submit'));

  expect(await screen.findByText('Pocket')).toBeTruthy();
  expect(screen.queryByText(c('title'))).toBeNull();
  expect(creates(seen).map((r) => JSON.parse(r.body ?? '') as unknown)).toEqual([
    { name: 'Pocket', currency: 'USD', initialBalance: 50, subtype: { type: 'cash' } },
  ]);
  expect(seen.filter((r) => r.method === 'PUT')).toEqual([]);
});

describe('currency', () => {
  const profile = (defaultCurrency: string) => () => ({
    status: 200,
    body: { defaultCurrency, defaults: { account: null } },
  });

  it('starts on the profile currency', async () => {
    backend({ configuration: profile('UAH') });
    await renderHome();
    await openForm();
    await waitFor(() => expect(currency('UAH').props.accessibilityState).toMatchObject(checked));
  });

  it.each([
    ['the profile fails to load', () => ({ status: 500 }), 'error'],
    ['the profile currency is not offered', profile('PLN'), 'success'],
  ])('falls back to USD when %s', async (_, configuration, status) => {
    backend({ configuration });
    await renderHome();
    await openForm();
    await waitFor(() => expect(queryClient.getQueryState(['configuration'])?.status).toBe(status));
    expect(currency('USD').props.accessibilityState).toMatchObject(checked);
  });

  it('keeps a currency picked before the profile loads', async () => {
    backend({ configuration: profile('UAH') });
    const release = holdNext((url) => url.endsWith('/configuration'));
    await renderHome();
    await openForm();
    await fireEvent.press(currency('EUR'));
    await act(release);
    await waitFor(() =>
      expect(queryClient.getQueryState(['configuration'])?.status).toBe('success'),
    );
    expect(currency('EUR').props.accessibilityState).toMatchObject(checked);
  });
});

describe('overdraft limit', () => {
  it('is offered for bank accounts and loans only', async () => {
    backend();
    await renderHome();
    await openForm();
    for (const kind of ['cash', 'eWallet', 'asset'] as const) {
      await fireEvent.press(type(kind));
      expect(queryField('overdraftLimit')).toBeNull();
      expect(screen.getByText(c('spendHint'))).toBeTruthy();
    }
    for (const [kind, hint] of [
      ['bankAccount', 'limitHint'],
      ['loan', 'loanLimitHint'],
    ] as const) {
      await fireEvent.press(type(kind));
      expect(field('overdraftLimit')).toBeTruthy();
      expect(screen.getByText(c(hint))).toBeTruthy();
      expect(screen.queryByText(c('spendHint'))).toBeNull();
    }
  });

  it('is dropped when the type changes', async () => {
    backend();
    await renderHome();
    await openForm();
    await fireEvent.press(type('bankAccount'));
    await fireEvent.changeText(field('overdraftLimit'), '20');
    await fireEvent.press(type('cash'));
    await fireEvent.press(type('bankAccount'));
    expect(field('overdraftLimit').props.value).toBe('');
  });
});

describe('errors', () => {
  it('shows what is invalid without sending a request', async () => {
    const seen = backend();
    await renderHome();
    await openForm();
    await fireEvent.press(button('submit'));
    expect(screen.getByText(c('nameRequired'))).toBeTruthy();
    expect(screen.getByText(c('invalidAmount'))).toBeTruthy();
    expect(creates(seen)).toHaveLength(0);
  });

  const tooLow = {
    status: 400,
    body: { message: 'Validation failed', fieldErrors: { overdraftLimit: 'Too low' } },
  };

  it('shows a server field error instead of the banner', async () => {
    backend({ create: () => tooLow });
    await renderHome();
    await openForm();
    await fireEvent.press(type('bankAccount'));
    await fill('Card', '50');
    await fireEvent.press(button('submit'));
    expect(await screen.findAllByText('Too low')).toHaveLength(1);
    expect(screen.queryByText('Validation failed')).toBeNull();
    expect(field('name').props.value).toBe('Card');
    expect(field('openingBalance').props.value).toBe('50');
  });

  it('still shows a server error for a field that is hidden', async () => {
    backend({ create: () => tooLow });
    await renderHome();
    await openForm();
    await fill('Pocket', '50');
    await fireEvent.press(button('submit'));
    expect(await screen.findByText('Too low')).toBeTruthy();
  });

  it.each([
    [400, { message: 'Account limit reached' }, () => 'Account limit reached'],
    [500, { message: 'stack trace' }, () => t('errors.generic')],
  ])('explains a %s and keeps the form', async (status, body, text) => {
    backend({ create: () => ({ status, body }) });
    await renderHome();
    await openForm();
    await fill('Pocket', '50');
    await fireEvent.press(button('submit'));
    expect(await screen.findByText(text())).toBeTruthy();
    expect(field('name').props.value).toBe('Pocket');
  });

  it('warns that the account may exist when no response came', async () => {
    const seen = backend({ create: () => ({ reject: new TypeError('offline') }) });
    await renderHome();
    await openForm();
    await fill('Pocket', '50');
    await fireEvent.press(button('submit'));
    expect(await screen.findByText(c('noResponse'))).toBeTruthy();
    expect(field('name').props.value).toBe('Pocket');
    await waitFor(() => expect(accountRequests(seen)).toHaveLength(2));
  });
});

it('creates once on a double press', async () => {
  const seen = growingBackend();
  const release = holdNext(isCreate);
  await renderHome();
  await openForm();
  await fill('Pocket', '50');
  await fireEvent.press(button('submit'));
  await fireEvent.press(button('submit'));
  await act(release);
  expect(await screen.findByText('Pocket')).toBeTruthy();
  expect(creates(seen)).toHaveLength(1);
});

it('starts blank after Cancel', async () => {
  backend();
  await renderHome();
  await openForm();
  await fill('Pocket', '50');
  await fireEvent.press(button('cancel'));
  expect(screen.queryByText(c('title'))).toBeNull();
  await openForm();
  expect(field('name').props.value).toBe('');
});

it('leaves a reopened form alone when an earlier create succeeds late', async () => {
  growingBackend();
  const release = holdNext(isCreate);
  await renderHome();
  await openForm();
  await fill('Pocket', '50');
  await fireEvent.press(button('submit'));
  await fireEvent.press(button('cancel'));
  await openForm();
  await fireEvent.changeText(field('name'), 'Second');
  await act(release);

  expect(await screen.findByText('Pocket')).toBeTruthy();
  expect(field('name').props.value).toBe('Second');
});

it('loads the profile once', async () => {
  const seen = backend();
  await renderHome();
  await openForm();
  await screen.findByText(c('title'));
  expect(configurationRequests(seen)).toHaveLength(1);
});
