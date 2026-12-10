import { fireEvent, screen } from '@testing-library/react-native';
import { Linking, Platform, Text } from 'react-native';
import SteamScreen from '../app/steam';
import { useCart } from '../src/cart/CartProvider';
import { en as copy } from '../src/i18n/strings';
import { item, memoryStore, renderWithSettings } from './helpers';

let mockWebViewProps: Record<string, unknown> | null = null;
jest.mock('react-native-webview', () => {
  const { View } = require('react-native');
  return {
    WebView: (props: Record<string, unknown>) => {
      mockWebViewProps = props;
      return <View testID="webview" />;
    },
  };
});

let mockParams: Record<string, string | string[]> = {};
const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: mockBack, replace: jest.fn(), canGoBack: () => true }),
}));

function CarriedProbe() {
  const { items } = useCart();
  return <Text testID="carried">{items.filter((i) => i.carriedAt !== null).map((i) => i.appid).sort().join(',')}</Text>;
}

function renderSteam(appids: string | string[]) {
  mockParams = { appids };
  const cart = { '10': item(10, { name: 'Alpha', addedAt: 2 }), '20': item(20, { name: 'Beta', addedAt: 1 }) };
  return renderWithSettings(<><SteamScreen /><CarriedProbe /></>, { cartStore: memoryStore({ 'cart:v1': JSON.stringify(cart) }) });
}

const uri = () => (mockWebViewProps?.source as { uri: string }).uri;

beforeEach(() => {
  mockWebViewProps = null;
  mockBack.mockClear();
});

test('Steam screen: Next marks the current game carried and advances; last Next opens the cart page', async () => {
  await renderSteam('10,abc,20,10');
  await screen.findByText('Alpha');
  expect(screen.getByText(copy.gameProgress(1, 2))).toBeTruthy();
  expect(uri()).toBe('https://store.steampowered.com/app/10/');

  await fireEvent.press(screen.getByLabelText(copy.next));
  expect(screen.getByTestId('carried').props.children).toBe('10');
  expect(screen.getByText(copy.gameProgress(2, 2))).toBeTruthy();
  expect(uri()).toBe('https://store.steampowered.com/app/20/');

  await fireEvent.press(screen.getByLabelText(copy.goToSteamCart));
  expect(screen.getByTestId('carried').props.children).toBe('10,20');
  expect(screen.getByText(copy.steamCart)).toBeTruthy();
  expect(uri()).toBe('https://store.steampowered.com/cart/');
  expect(screen.queryByLabelText(copy.next)).toBeNull();
  expect(screen.queryByLabelText(copy.goToSteamCart)).toBeNull();

  await fireEvent.press(screen.getByLabelText(copy.close));
  expect(mockBack).toHaveBeenCalled();
});

test('appids given as a list are accepted', async () => {
  await renderSteam(['20', '10']);
  expect(uri()).toBe('https://store.steampowered.com/app/20/');
  expect(screen.getByText(copy.gameProgress(1, 2))).toBeTruthy();
});

test('without valid appids the handoff goes straight to the Steam cart', async () => {
  await renderSteam('nope');
  expect(screen.getByText(copy.steamCart)).toBeTruthy();
  expect(uri()).toBe('https://store.steampowered.com/cart/');
});

test('Steam screen never passes injected JS, message handlers or cookie settings to the WebView', async () => {
  await renderSteam('10');
  const keys = Object.keys(mockWebViewProps ?? {});
  expect(keys.filter((k) => /inject|message|cookie|incognito|javascriptEnabled/i.test(k))).toEqual([]);
  expect(mockWebViewProps?.originWhitelist).toEqual(['*']);
});

test("every request goes through the guard inside the library's own wrapper", async () => {
  // The wrapper the WebView builds: a URL outside originWhitelist is opened with Linking before the guard runs.
  const { createOnShouldStartLoadWithRequest } = jest.requireActual('react-native-webview/src/WebViewShared');
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const canOpen = jest.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
  try {
    await renderSteam('10');
    const loads: [boolean, string][] = [];
    const handle = createOnShouldStartLoadWithRequest(
      (shouldStart: boolean, url: string) => loads.push([shouldStart, url]),
      mockWebViewProps?.originWhitelist,
      mockWebViewProps?.onShouldStartLoadWithRequest,
    );
    const request = (url: string, isTopFrame: boolean) => handle({ nativeEvent: { url, isTopFrame, lockIdentifier: 1 } });
    request('http://evil.com/frame', false);
    request('intent://scan#Intent;end', false);
    request('steam://run/10', true);
    request('market://details?id=x', true);
    request('tel:123', true);
    request('about:blank', true);
    request('http://evil.com', true);
    request('https://store.steampowered.com/app/10/', true);
    await Promise.resolve();
    expect(loads).toEqual([
      [true, 'http://evil.com/frame'],
      [true, 'intent://scan#Intent;end'],
      [false, 'steam://run/10'],
      [false, 'market://details?id=x'],
      [false, 'tel:123'],
      [false, 'about:blank'],
      [false, 'http://evil.com'],
      [true, 'https://store.steampowered.com/app/10/'],
    ]);
    // Only the top-frame web page outside Steam is opened, and only by the guard.
    expect(canOpen).not.toHaveBeenCalled();
    expect(open.mock.calls).toEqual([['http://evil.com']]);
  } finally {
    open.mockRestore();
    canOpen.mockRestore();
  }
});

test('a navigation outside Steam is blocked and opened externally', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await renderSteam('10');
  const guard = mockWebViewProps?.onShouldStartLoadWithRequest as (r: { url: string; isTopFrame?: boolean }) => boolean;
  expect(guard({ url: 'https://evil.com', isTopFrame: true })).toBe(false);
  expect(open).toHaveBeenCalledWith('https://evil.com');
  open.mockClear();
  expect(guard({ url: 'https://store.steampowered.com/cart/' })).toBe(true);
  // Frames inside a Steam page (payment, captcha, video) load and never open anything.
  expect(guard({ url: 'https://evil.com/frame', isTopFrame: false })).toBe(true);
  // Non-web schemes are dropped silently.
  expect(guard({ url: 'gamefeed://x', isTopFrame: true })).toBe(false);
  expect(guard({ url: 'intent://x', isTopFrame: true })).toBe(false);
  expect(open).not.toHaveBeenCalled();
  open.mockRestore();
});

test('on the web each step opens the Steam page in a new tab and the bar stays in the app', async () => {
  const os = Platform.OS;
  Platform.OS = 'web';
  const open = jest.fn(() => null);
  const original = window.open;
  window.open = open as unknown as typeof window.open;
  try {
    await renderSteam('10,20');
    expect(screen.queryByTestId('webview')).toBeNull();
    await fireEvent.press(screen.getByLabelText(copy.openOnSteam));
    expect(open).toHaveBeenLastCalledWith('https://store.steampowered.com/app/10/', '_blank', 'noopener,noreferrer');
    await fireEvent.press(screen.getByLabelText(copy.next));
    expect(open).toHaveBeenLastCalledWith('https://store.steampowered.com/app/20/', '_blank', 'noopener,noreferrer');
    expect(screen.getByText(copy.gameProgress(2, 2))).toBeTruthy();
  } finally {
    window.open = original;
    Platform.OS = os;
  }
});
