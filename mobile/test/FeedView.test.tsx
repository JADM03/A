import { act, fireEvent, screen } from '@testing-library/react-native';
import { FeedView } from '../src/components/FeedView';
import type { CatalogData } from '../src/data/catalogClient';
import { MuteProvider } from '../src/feed/MuteProvider';
import { useProfile } from '../src/feed/ProfileProvider';
import { catalog, prices } from './fixtures';
import { renderWithSettings as render } from './helpers';

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: jest.fn() }),
}));

const data: CatalogData = { catalog: { version: 1, generatedAt: '2026-12-10T00:00:00Z', games: catalog }, prices, region: 'us', fromCache: false };
let profileApi!: ReturnType<typeof useProfile>;
function Probe() { profileApi = useProfile(); return null; }

test('a game hidden elsewhere (Discover) disappears from the rendered feed without rebuilding it', async () => {
  await render(<MuteProvider><Probe /><FeedView data={data} filter={{ kind: 'all' }} focused emptyMessage="empty" /></MuteProvider>);
  await fireEvent(screen.getByTestId('feed-list'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } } });
  const shown = catalog.filter((g) => screen.queryByText(g.name) !== null);
  expect(shown.length).toBeGreaterThan(1);
  const [victim, other] = shown;
  await act(async () => { profileApi.hide(victim.appid); });
  expect(screen.queryByText(victim.name)).toBeNull();
  expect(screen.getByText(other.name)).toBeTruthy();
});

test('a game hidden elsewhere leaves the list in discover too (only a game answered here stays behind)', async () => {
  await render(<MuteProvider><Probe /><FeedView source="discover" data={data} filter={{ kind: 'all' }} focused emptyMessage="empty" /></MuteProvider>);
  await fireEvent(screen.getByTestId('feed-list'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } } });
  const [victim] = catalog.filter((g) => screen.queryByText(g.name) !== null);
  expect(victim).toBeTruthy();
  await act(async () => { profileApi.hide(victim.appid); });
  expect(screen.queryByText(victim.name)).toBeNull();
});

test('discover leaves the empty state when new data arrives after the list ran out', async () => {
  const one: CatalogData = { ...data, catalog: { ...data.catalog, games: [catalog[0]] } };
  const view = await render(<MuteProvider><FeedView source="discover" data={one} filter={{ kind: 'all' }} focused emptyMessage="empty" /></MuteProvider>);
  await fireEvent(screen.getByTestId('feed-list'), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } } });
  await fireEvent.press(screen.getByRole('button', { name: 'Not interested' }));
  expect(screen.getByText('empty')).toBeTruthy();
  await view.rerender(<MuteProvider><FeedView source="discover" data={{ ...one }} filter={{ kind: 'all' }} focused emptyMessage="empty" /></MuteProvider>);
  expect(screen.queryByText('empty')).toBeNull();
});
