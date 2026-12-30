import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import type { PromptResponse } from '@/api/types';
import i18n from '@/i18n';
import { queryClient } from '@/lib/queryClient';
import { mockFetch } from './fetch';
import {
  account,
  accountRequests,
  backend,
  configurationRequests,
  promptField,
  renderHome,
  send,
  t,
  tx,
} from './homeScreen';
import { resetSecureStore, secureStoreMock } from './secureStore';

jest.mock(
  'expo-secure-store',
  () => jest.requireActual<typeof import('./secureStore')>('./secureStore').secureStoreMock,
);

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

describe('account list', () => {
  it('shows active accounts with their balances', async () => {
    backend({
      accounts: () => [
        account({ id: 'a', name: 'Wallet', balance: 12.5 }),
        account({ id: 'b', name: 'Old card', status: 'Closed' }),
      ],
    });
    await renderHome();
    expect(await screen.findByText('Wallet')).toBeTruthy();
    expect(screen.getByText('$12.50')).toBeTruthy();
    expect(screen.queryByText('Old card')).toBeNull();
  });

  it('groups accounts by kind, sorted by name, with identifying qualifiers', async () => {
    backend({
      accounts: () => [
        account({ id: 'z', name: 'Zoo card', subtype: { type: 'bankAccount', bankName: 'Mono' } }),
        account({ id: 's', name: 'Shared', role: 'viewer' }),
        account({ id: 'c', name: 'Pocket', subtype: { type: 'cash' } }),
        account({ id: 'a', name: 'Amex', subtype: { type: 'bankAccount' } }),
      ],
    });
    await renderHome();
    await screen.findByText('Zoo card');
    const texts = screen
      .getAllByText(/./)
      .map((n) => n.props.children as unknown)
      .filter((c): c is string => typeof c === 'string');
    const order = [
      'Cash',
      'Pocket',
      'Bank account',
      'Amex',
      'Zoo card',
      'Mono',
      'Shared with me',
      'Shared',
    ];
    expect(texts.filter((x) => order.includes(x))).toEqual(order);
  });

  it('names accounts by qualifier, leaving the currency to the balance', async () => {
    backend({
      accounts: () => [
        account({ id: 'u', name: 'Card', subtype: { type: 'bankAccount', bankName: 'Mono' } }),
        account({
          id: 'd',
          name: 'Card',
          currency: 'UAH',
          subtype: { type: 'bankAccount', bankName: 'Mono' },
        }),
        account({ id: 'f', name: 'Flat', subtype: { type: 'asset', assetType: 'property' } }),
      ],
    });
    await renderHome();
    await screen.findByText('Flat');
    expect(screen.getByText('Property')).toBeTruthy();
    // Same name and bank in two currencies: the balances tell them apart.
    expect(screen.getAllByText('Mono')).toHaveLength(2);
    expect(screen.queryByText(/^Mono · /)).toBeNull();
  });

  it('collapses and expands a group from its header', async () => {
    backend({
      accounts: () => [
        account({ id: 'c', name: 'Pocket', subtype: { type: 'cash' } }),
        account({ id: 'b', name: 'Card', subtype: { type: 'bankAccount' } }),
      ],
    });
    await renderHome();
    const header = await screen.findByRole('button', { name: 'Cash' });
    expect(header.props.accessibilityState).toMatchObject({ expanded: true });

    await fireEvent.press(header);
    expect(screen.queryByText('Pocket')).toBeNull();
    expect(screen.getByText('Card')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cash' }).props.accessibilityState).toMatchObject({
      expanded: false,
    });

    await fireEvent.press(screen.getByRole('button', { name: 'Cash' }));
    expect(screen.getByText('Pocket')).toBeTruthy();
  });

  it('splits a large section by bank, with collapsible sub-groups', async () => {
    const bankAccount = (id: string, bankName: string) =>
      account({ id, name: `Card ${id}`, subtype: { type: 'bankAccount', bankName } });
    backend({
      accounts: () => [
        bankAccount('1', 'Mono'),
        bankAccount('2', 'Privat'),
        bankAccount('3', 'Mono'),
        bankAccount('4', 'Privat'),
        bankAccount('5', 'Mono'),
        bankAccount('6', 'Privat'),
      ],
    });
    await renderHome();
    const mono = await screen.findByRole('button', { name: 'Mono' });
    expect(screen.getByRole('button', { name: 'Privat' })).toBeTruthy();
    // The sub-header already names the bank, so rows show the bare name.
    expect(screen.queryAllByText('Mono')).toHaveLength(1);

    await fireEvent.press(mono);
    expect(screen.queryByText('Card 1')).toBeNull();
    expect(screen.getByText('Card 2')).toBeTruthy();
  });

  it('refetches on pull-to-refresh', async () => {
    const seen = backend();
    await renderHome();
    await screen.findByText('Wallet');
    await fireEvent(screen.getByTestId('accounts'), 'refresh');
    await waitFor(() => expect(accountRequests(seen)).toHaveLength(2));
    await waitFor(() => expect(configurationRequests(seen)).toHaveLength(2));
  });

  it('offers to create the first account', async () => {
    backend({ accounts: () => [account({ status: 'Closed' })] });
    await renderHome();
    expect(await screen.findByText(t('home.noAccounts'))).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('home.createAccount') }));
    expect(screen.getByText(t('accounts.create.title'))).toBeTruthy();
  });

  it('offers a retry when accounts fail to load', async () => {
    let fail = true;
    mockFetch(() =>
      fail
        ? { reject: new TypeError('offline') }
        : { status: 200, body: { accounts: [account()], totalCount: 1 } },
    );
    await renderHome();
    expect(await screen.findByText(t('home.accountsError'))).toBeTruthy();
    fail = false;
    await fireEvent.press(screen.getByRole('button', { name: t('home.retry') }));
    expect(await screen.findByText('Wallet')).toBeTruthy();
  });
});

describe('prompt bar', () => {
  it('lists recorded and failed entries, clears the field and refreshes balances', async () => {
    let balance = 100;
    const seen = backend({
      accounts: () => [account({ balance })],
      prompt: (req) => {
        expect(JSON.parse(req.body ?? '')).toEqual({ text: 'coffee 4.50, taxi ???' });
        balance = 95.5;
        const body: PromptResponse = {
          kind: 'transactions',
          succeeded: [tx()],
          failed: [{ index: 1, reason: 'Amount is missing' }],
        };
        return { status: 200, body };
      },
    });
    await renderHome();
    expect(await screen.findByText('$100.00')).toBeTruthy();
    await send('coffee 4.50, taxi ???');

    expect(await screen.findByText('Coffee')).toBeTruthy();
    expect(screen.getByText('$4.50 · Wallet')).toBeTruthy();
    expect(screen.getByText(t('home.failedEntry', { reason: 'Amount is missing' }))).toBeTruthy();
    expect(promptField().props.value).toBe('');
    expect(await screen.findByText('$95.50')).toBeTruthy();
    expect(accountRequests(seen)).toHaveLength(2);
  });

  it('dismisses the result card on tap', async () => {
    backend({
      prompt: () => ({
        status: 200,
        body: { kind: 'transactions', succeeded: [tx()], failed: [] },
      }),
    });
    await renderHome();
    await screen.findByText('Wallet');
    await send('coffee 4.50');
    await fireEvent.press(await screen.findByRole('button', { name: t('home.dismiss') }));
    expect(screen.queryByText('Coffee')).toBeNull();
  });

  it('keeps the text on a network error and retries it', async () => {
    let offline = true;
    const seen = backend({
      prompt: () =>
        offline
          ? { reject: new TypeError('offline') }
          : { status: 200, body: { kind: 'transactions', succeeded: [tx()], failed: [] } },
    });
    await renderHome();
    await screen.findByText('Wallet');
    await send('coffee 4.50');

    expect(await screen.findByText(t('errors.unreachable'))).toBeTruthy();
    expect(promptField().props.value).toBe('coffee 4.50');
    offline = false;
    await fireEvent.press(screen.getByRole('button', { name: t('home.retry') }));
    expect(await screen.findByText('Coffee')).toBeTruthy();
    expect(seen.filter((r) => r.url.endsWith('/api/prompt'))).toHaveLength(2);
  });

  it('shows the domain message of a 400', async () => {
    backend({
      prompt: () => ({ status: 400, body: { message: 'No default account', code: 'X' } }),
    });
    await renderHome();
    await screen.findByText('Wallet');
    await send('coffee');
    expect(await screen.findByText('No default account')).toBeTruthy();
  });

  it('replaces the prompt bar with a notice when the LLM is disabled', async () => {
    const seen = backend({ prompt: () => ({ status: 503, text: 'LLM feature disabled' }) });
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await renderHome();
    await screen.findByText('Wallet');
    await send('coffee');

    expect(await screen.findByText(t('home.captureDisabled'))).toBeTruthy();
    expect(screen.queryByLabelText(t('home.promptLabel'))).toBeNull();
    await fireEvent.press(screen.getByRole('link', { name: t('home.selfHostDocs') }));
    expect(open).toHaveBeenCalledWith(expect.stringContaining('github.com/homeaccounting/docker'));
    expect(seen.filter((r) => r.url.endsWith('/api/prompt'))).toHaveLength(1);
  });
});

describe('settings', () => {
  afterEach(() => act(() => i18n.changeLanguage('en')));

  async function openSettings() {
    await fireEvent.press(screen.getByRole('button', { name: t('home.settings') }));
  }

  it('shows the server and switches the language', async () => {
    backend();
    await renderHome();
    await openSettings();
    expect(screen.getByText('https://h.example')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Українська' }));
    expect(i18n.language).toBe('uk');
    expect(secureStoreMock.setItemAsync).toHaveBeenCalledWith('ha.language', 'uk');
  });

  it('signs out', async () => {
    backend();
    const store = await renderHome();
    await openSettings();
    await fireEvent.press(screen.getByRole('button', { name: t('home.signOut') }));
    await waitFor(() => expect(store.getSnapshot()).toBeNull());
  });
});
