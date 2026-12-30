import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { queryClient } from '@/lib/queryClient';
import { account, backend, promptRequests, renderHome, requests, send, t } from './homeScreen';
import { resetSecureStore } from './secureStore';

jest.mock(
  'expo-secure-store',
  () => jest.requireActual<typeof import('./secureStore')>('./secureStore').secureStoreMock,
);

const wallet = account({ subtype: { type: 'cash' } });
const card = account({
  id: 'acc-2',
  name: 'Card',
  balance: 2000,
  currency: 'UAH',
  subtype: { type: 'bankAccount', bankName: 'Mono' },
});
const WALLET = 'Wallet · USD';
const CARD = 'Card · Mono · UAH';

const profile = (id: string | null) => () => ({
  status: 200,
  body: { defaultCurrency: 'USD', defaults: { account: id } },
});
const target = (name: string) => t('home.recordingTo', { name });
const findTarget = (name: string) => screen.findByRole('button', { name: target(name) });
const queryAnyTarget = () => screen.queryByRole('button', { name: new RegExp(target('')) });

async function switchTo(from: string, to: string) {
  await fireEvent.press(await findTarget(from));
  await fireEvent.press(screen.getByRole('radio', { name: to }));
}

/** Sends a prompt and waits until the field is ready for the next one. */
async function record(seen: Parameters<typeof promptRequests>[0], text: string) {
  const before = promptRequests(seen).length;
  await send(text);
  await waitFor(() => expect(promptRequests(seen)).toHaveLength(before + 1));
  await waitFor(() => expect(screen.getByLabelText(t('home.promptLabel')).props.value).toBe(''));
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

it('starts on the default and leaves applying it to the server', async () => {
  const seen = backend({ accounts: () => [card, wallet] });
  await renderHome();
  expect(await findTarget(WALLET)).toBeTruthy();
  await record(seen, 'coffee');
  expect(promptRequests(seen)).toEqual([{ text: 'coffee' }]);
});

it('records to the first account when there is no default', async () => {
  const seen = backend({ accounts: () => [card, wallet], configuration: profile(null) });
  await renderHome();
  expect(await findTarget(WALLET)).toBeTruthy();
  await record(seen, 'coffee');
  expect(promptRequests(seen)).toEqual([{ text: 'coffee', account: 'acc-1' }]);
});

it('switches for the records that follow, not for good', async () => {
  const seen = backend({ accounts: () => [wallet, card] });
  await renderHome();
  await switchTo(WALLET, CARD);
  expect(screen.queryByRole('radio')).toBeNull();
  expect(await findTarget(CARD)).toBeTruthy();
  await record(seen, 'coffee');
  await record(seen, 'taxi');
  expect(promptRequests(seen)).toEqual([
    { text: 'coffee', account: 'acc-2' },
    { text: 'taxi', account: 'acc-2' },
  ]);
  expect(requests(seen, 'PUT', '')).toEqual([]);
});

it('stops sending the account after switching back to the default', async () => {
  const seen = backend({ accounts: () => [wallet, card] });
  await renderHome();
  await switchTo(WALLET, CARD);
  await switchTo(CARD, WALLET);
  await record(seen, 'coffee');
  expect(promptRequests(seen)).toEqual([{ text: 'coffee' }]);
});

it('marks the default and the current account, with balances', async () => {
  backend({ accounts: () => [wallet, card] });
  await renderHome();
  await switchTo(WALLET, CARD);
  await fireEvent.press(await findTarget(CARD));
  expect(screen.getAllByText(t('home.defaultAccount'))).toHaveLength(1);
  expect(screen.getByRole('radio', { name: CARD }).props.accessibilityState).toMatchObject({
    checked: true,
  });
  expect(screen.getByRole('radio', { name: WALLET }).props.accessibilityState).toMatchObject({
    checked: false,
  });
  // Once in the account list, once in the picker.
  expect(screen.getAllByText('$100.00')).toHaveLength(2);
  expect(screen.getAllByText('₴2,000.00')).toHaveLength(2);
});

it('tells accounts with the same name apart', async () => {
  const usd = account({ id: 'acc-1', name: 'Card', subtype: { type: 'cash' } });
  const uah = account({ id: 'acc-2', name: 'Card', currency: 'UAH', subtype: { type: 'cash' } });
  backend({ accounts: () => [usd, uah] });
  await renderHome();
  await switchTo('Card · USD', 'Card · UAH');
  expect(await findTarget('Card · UAH')).toBeTruthy();
});

it('leaves out view-only accounts', async () => {
  backend({ accounts: () => [wallet, { ...card, role: 'viewer' }] });
  await renderHome();
  await fireEvent.press(await findTarget(WALLET));
  expect(screen.getAllByRole('radio')).toHaveLength(1);
});

describe('hidden, with the prompt working as before', () => {
  it('when nothing can be recorded to', async () => {
    const seen = backend({ accounts: () => [{ ...wallet, role: 'viewer' }] });
    await renderHome();
    await screen.findByText('Wallet');
    await waitFor(() =>
      expect(queryClient.getQueryState(['configuration'])?.status).toBe('success'),
    );
    expect(queryAnyTarget()).toBeNull();
    await record(seen, 'coffee');
    expect(promptRequests(seen)).toEqual([{ text: 'coffee' }]);
  });

  it('when the profile fails to load', async () => {
    const seen = backend({ accounts: () => [wallet], configuration: () => ({ status: 500 }) });
    await renderHome();
    await screen.findByText('Wallet');
    await waitFor(() => expect(queryClient.getQueryState(['configuration'])?.status).toBe('error'));
    expect(queryAnyTarget()).toBeNull();
    await record(seen, 'coffee');
    expect(promptRequests(seen)).toEqual([{ text: 'coffee' }]);
  });
});

it('disappears with the prompt bar when capture is off', async () => {
  backend({
    accounts: () => [wallet],
    prompt: () => ({ status: 503, text: 'LLM feature disabled' }),
  });
  await renderHome();
  await findTarget(WALLET);
  await send('coffee');
  expect(await screen.findByText(t('home.captureDisabled'))).toBeTruthy();
  expect(queryAnyTarget()).toBeNull();
});

it('follows a default changed elsewhere after the next record', async () => {
  let configuration = profile('acc-1');
  const seen = backend({ accounts: () => [wallet, card], configuration: () => configuration() });
  await renderHome();
  await findTarget(WALLET);
  configuration = profile('acc-2');
  await record(seen, 'coffee');
  expect(await findTarget(CARD)).toBeTruthy();
});

it('comes back when the accounts are retried after an offline start', async () => {
  const seen = backend({ accounts: () => [wallet], configuration: profile(null) });
  const online = globalThis.fetch;
  globalThis.fetch = () => Promise.reject(new TypeError('offline'));
  await renderHome();
  const retry = await screen.findByRole('button', { name: t('home.retry') });
  await waitFor(() => expect(queryClient.getQueryState(['configuration'])?.status).toBe('error'));

  globalThis.fetch = online;
  await fireEvent.press(retry);
  expect(await findTarget(WALLET)).toBeTruthy();
  await record(seen, 'coffee');
  expect(promptRequests(seen)).toEqual([{ text: 'coffee', account: 'acc-1' }]);
});
