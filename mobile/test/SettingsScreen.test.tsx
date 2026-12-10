import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import SettingsScreen from '../app/settings';
import { AuthProvider } from '../src/auth/AuthProvider';
import { CatalogDataProvider } from '../src/data/CatalogDataProvider';
import { en, es } from '../src/i18n/strings';
import { useSettings } from '../src/settings/SettingsProvider';
import { fakeAuthService, fakeFetch, game, memoryStore, pricesUs, renderWithSettings, type FakeAuthService } from './helpers';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), back: mockBack, replace: jest.fn(), canGoBack: () => true }),
}));

let seenRegion = '';
function Probe() {
  seenRegion = useSettings().settings.region;
  return null;
}

function renderSettings(svc: FakeAuthService = fakeAuthService(), enabled = true) {
  const fetchFn = fakeFetch({ '/catalog.json': { version: 1, generatedAt: '2026-12-10T00:00:00Z', games: [game()] }, '/prices/us.json': pricesUs });
  return renderWithSettings(
    <AuthProvider service={enabled ? svc : undefined} enabled={enabled}>
      <CatalogDataProvider region="us" deps={{ fetchFn, store: memoryStore() }}>
        <Probe />
        <SettingsScreen />
      </CatalogDataProvider>
    </AuthProvider>,
  );
}

beforeEach(() => { mockBack.mockClear(); seenRegion = ''; });

test('choosing a region updates settings and shows its currency', async () => {
  await renderSettings();
  expect(screen.getByText('United States (USD)')).toBeTruthy();
  expect(screen.getByText('Spain (EUR)')).toBeTruthy();
  await fireEvent.press(screen.getByText('Mexico (MXN)'));
  await waitFor(() => expect(seenRegion).toBe('mx'));
  expect(screen.getByLabelText('Mexico (MXN)').props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByLabelText('United States (USD)').props.accessibilityState).toMatchObject({ selected: false });
});

test('switching language re-renders the screen in Spanish', async () => {
  await renderSettings();
  expect(screen.getByText('Settings')).toBeTruthy();
  await fireEvent.press(screen.getByText('Español'));
  expect(await screen.findByText('Ajustes')).toBeTruthy();
  expect(screen.getByText('México (MXN)')).toBeTruthy();
});

test('back button goes back', async () => {
  await renderSettings();
  await fireEvent.press(screen.getByLabelText(en.back));
  expect(mockBack).toHaveBeenCalled();
});

test('anonymous user can register with email; errors are explained', async () => {
  const svc = fakeAuthService({ existing: { 'taken@x.com': 'secret1' } });
  await renderSettings(svc);
  const email = await screen.findByPlaceholderText(en.email);
  const password = screen.getByPlaceholderText(en.password);

  await fireEvent.changeText(email, 'nope');
  await fireEvent.changeText(password, 'secret1');
  await fireEvent.press(screen.getByText(en.createAccount));
  expect(await screen.findByText(en.authErrors['invalid-email'])).toBeTruthy();

  // Short password is rejected before reaching the service.
  const spy = jest.spyOn(svc, 'linkEmail');
  await fireEvent.changeText(email, 'new@x.com');
  await fireEvent.changeText(password, '123');
  await fireEvent.press(screen.getByText(en.createAccount));
  expect(await screen.findByText(en.authErrors['weak-password'])).toBeTruthy();
  expect(spy).not.toHaveBeenCalled();

  // Email already registered: message, and signing in with the same fields works.
  await fireEvent.changeText(email, 'taken@x.com');
  await fireEvent.changeText(password, 'secret1');
  await fireEvent.press(screen.getByText(en.createAccount));
  expect(await screen.findByText(en.authErrors['email-in-use'])).toBeTruthy();
  await fireEvent.press(screen.getByText(en.signIn));
  expect(await screen.findByText('taken@x.com')).toBeTruthy();
  expect(screen.getByText(en.signOut)).toBeTruthy();
});

test('anonymous user registers successfully and sees the email', async () => {
  await renderSettings();
  await fireEvent.changeText(await screen.findByPlaceholderText(en.email), 'me@x.com');
  await fireEvent.changeText(screen.getByPlaceholderText(en.password), 'secret1');
  await fireEvent.press(screen.getByText(en.createAccount));
  expect(await screen.findByText('me@x.com')).toBeTruthy();
  expect(screen.getByText(en.signOut)).toBeTruthy();
  expect(screen.queryByPlaceholderText(en.password)).toBeNull();
});

test('wrong credentials are explained', async () => {
  await renderSettings();
  await fireEvent.changeText(await screen.findByPlaceholderText(en.email), 'a@x.com');
  await fireEvent.changeText(screen.getByPlaceholderText(en.password), 'secret1');
  await fireEvent.press(screen.getByText(en.signIn));
  expect(await screen.findByText(en.authErrors['wrong-credentials'])).toBeTruthy();
});

test('signed-in user can sign out and request a password reset', async () => {
  const svc = fakeAuthService({ existing: { 'me@x.com': 'secret1' } });
  const reset = jest.spyOn(svc, 'sendPasswordReset');
  await renderSettings(svc);
  await fireEvent.changeText(await screen.findByPlaceholderText(en.email), 'me@x.com');
  await fireEvent.changeText(screen.getByPlaceholderText(en.password), 'secret1');
  await fireEvent.press(screen.getByText(en.signIn));
  await screen.findByText(en.signOut);

  await fireEvent.press(screen.getByText(en.resetPassword));
  expect(await screen.findByText(en.resetSent('me@x.com'))).toBeTruthy();
  expect(reset).toHaveBeenCalledWith('me@x.com');

  await fireEvent.press(screen.getByText(en.signOut));
  // Signing out falls back to a fresh anonymous user: the form is back.
  expect(await screen.findByText(en.createAccount)).toBeTruthy();
});

test('offline shows a notice and retry', async () => {
  await renderSettings(undefined, false);
  expect(screen.getByText(en.accountUnavailable)).toBeTruthy();
  expect(screen.getByText(en.retry)).toBeTruthy();
  expect(screen.queryByText(en.createAccount)).toBeNull();
});

test('account texts follow the language', async () => {
  await renderSettings();
  await fireEvent.press(screen.getByText('Español'));
  expect(await screen.findByText(es.createAccount)).toBeTruthy();
});
