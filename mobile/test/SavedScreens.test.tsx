import type { RegionPrices } from '@shared/catalog';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { Alert, Platform } from 'react-native';
import SavedFolder from '../app/saved/[folder]';
import SavedIndex from '../app/saved/index';
import { CatalogDataProvider } from '../src/data/CatalogDataProvider';
import { en as copy } from '../src/i18n/strings';
import { useSaved, type SavedApi } from '../src/saved/SavedProvider';
import { fakeFetch, game, memoryStore, renderWithSettings } from './helpers';

const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: { folder?: string } = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, back: mockBack, replace: jest.fn(), canGoBack: () => true }),
  useLocalSearchParams: () => mockParams,
}));

const games = [game({ appid: 10, name: 'Alpha' }), game({ appid: 11, name: 'Beta' })];
const pricesUs: RegionPrices = {
  version: 1, region: 'us', currency: 'USD', generatedAt: '2026-12-10T00:00:00Z',
  prices: {
    '10': { initial: 1500, final: 1500, discountPercent: 0, formatted: '$15.00' },
    '11': { initial: 1000, final: 1000, discountPercent: 0, formatted: '$10.00' },
  },
};
let api!: SavedApi;
function Probe() { api = useSaved(); return null; }

/**
 * Alpha in Interested and Zelda, Beta only in All; plus a game that left the catalog, in Zelda.
 * `folder` is 'all', 'interested' or 'zelda' (resolved to the real id once the folder exists).
 */
async function setup(Screen: () => React.JSX.Element, folder?: string) {
  const fetchFn = fakeFetch({ '/catalog.json': { version: 1, generatedAt: '2026-12-10T00:00:00Z', games }, '/prices/us.json': pricesUs });
  const deps = { fetchFn, store: memoryStore() };
  const ui = (screen: React.ReactNode) => <CatalogDataProvider region="us" deps={deps}><Probe />{screen}</CatalogDataProvider>;
  await renderWithSettings(ui(null));
  let zelda = '';
  await act(async () => {
    zelda = api.createFolder('Zelda')!;
    api.saveInterested(games[0]);
    api.save(games[1]);
    api.save(game({ appid: 99, name: 'Gone' }), [zelda]);
    api.setFolders(10, ['interested', zelda]);
  });
  mockParams = folder === undefined ? {} : { folder: folder === 'zelda' ? zelda : folder };
  await screen.rerender(ui(<Screen />));
  return { zelda };
}

const realOS = Platform.OS;
afterEach(() => { Platform.OS = realOS; });
beforeEach(() => { mockPush.mockClear(); mockBack.mockClear(); jest.restoreAllMocks(); });

function alertButtons(spy: jest.SpyInstance) {
  return spy.mock.calls[spy.mock.calls.length - 1][2] as { text: string; onPress?: () => void; style?: string }[];
}

test('lists All saved first, then Interested, then user folders by creation, with counts', async () => {
  await setup(SavedIndex);
  expect(await screen.findByText(`${copy.allSaved} (3)`)).toBeTruthy();
  const labels = screen.getAllByRole('button', { name: /\(\d+\)$/ }).map((n) => n.props.accessibilityLabel);
  expect(labels).toEqual([`${copy.allSaved} (3)`, `${copy.interestedFolder} (1)`, 'Zelda (2)']);
  await fireEvent.press(screen.getByLabelText('Zelda (2)'));
  expect(mockPush).toHaveBeenCalledWith(`/saved/${Object.values(api.state.folders).find((f) => f.name === 'Zelda')!.id}`);
});

test('New folder creates a trimmed folder through the text prompt', async () => {
  await setup(SavedIndex);
  await fireEvent.press(await screen.findByText(`+ ${copy.newFolder}`));
  await fireEvent.changeText(screen.getByPlaceholderText(copy.folderName), '  Roguelikes ');
  await fireEvent.press(screen.getByText(copy.done));
  expect(screen.getByText('Roguelikes (0)')).toBeTruthy();
});

test('a folder shows only its games with current prices; a game no longer in the catalog shows its stored name without price', async () => {
  await setup(SavedFolder, 'zelda');
  expect(await screen.findByText('Alpha')).toBeTruthy();
  expect(await screen.findByText('$15.00')).toBeTruthy();
  expect(screen.getByText('Gone')).toBeTruthy();
  expect(screen.queryByText('Beta')).toBeNull();
  expect(screen.queryByText('$10.00')).toBeNull();
  await fireEvent.press(screen.getByText('Alpha'));
  expect(mockPush).toHaveBeenCalledWith('/game/10');
});

test('long press in a folder offers "Remove from this folder" and keeps the game in All', async () => {
  await setup(SavedFolder, 'zelda');
  const spy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await fireEvent(await screen.findByText('Alpha'), 'longPress');
  const buttons = alertButtons(spy);
  expect(buttons.map((b) => b.text)).toEqual([copy.removeFromFolder, copy.folders, copy.cancel]);
  await act(async () => { buttons[0].onPress!(); });
  expect(api.state.games['10'].folders).toEqual(['interested']);
  expect(api.isSaved(10)).toBe(true);
  expect(screen.queryByText('Alpha')).toBeNull();
});

test('in All, long press offers "Remove from saved"; a game missing from the catalog has no Folders option', async () => {
  await setup(SavedFolder, 'all');
  const spy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await fireEvent(await screen.findByText('Gone'), 'longPress');
  expect(alertButtons(spy).map((b) => b.text)).toEqual([copy.removeFromSaved, copy.cancel]);
  await act(async () => { alertButtons(spy)[0].onPress!(); });
  expect(api.isSaved(99)).toBe(false);
  expect(screen.queryByText('Gone')).toBeNull();
  expect(screen.queryByLabelText(copy.folderMenu)).toBeNull();
});

test('Interested offers Empty but not Rename or Delete; All has no folder menu', async () => {
  await setup(SavedFolder, 'interested');
  const spy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await fireEvent.press(await screen.findByLabelText(copy.folderMenu));
  expect(alertButtons(spy).map((b) => b.text)).toEqual([copy.emptyFolder, copy.cancel]);
  await act(async () => { alertButtons(spy)[0].onPress!(); });
  // Asks to confirm first.
  expect(spy).toHaveBeenCalledTimes(2);
  expect(spy.mock.calls[1][0]).toBe(copy.confirmEmptyFolder);
  expect(api.state.games['10'].folders).toContain('interested');
  await act(async () => { alertButtons(spy).find((b) => b.style === 'destructive')!.onPress!(); });
  expect(api.state.games['10'].folders).not.toContain('interested');
  expect(screen.getByText(copy.folderEmpty)).toBeTruthy();
});

test('All has no folder menu and shows the hint when nothing is saved', async () => {
  await setup(SavedFolder, 'all');
  expect(screen.queryByLabelText(copy.folderMenu)).toBeNull();
  await act(async () => { api.unsave(10); api.unsave(11); api.unsave(99); });
  expect(screen.getByText(copy.savedEmptyHint)).toBeTruthy();
});

test('deleting a folder asks for confirmation and keeps its games in All', async () => {
  const { zelda } = await setup(SavedFolder, 'zelda');
  const spy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await fireEvent.press(await screen.findByLabelText(copy.folderMenu));
  expect(alertButtons(spy).map((b) => b.text)).toEqual([copy.rename, copy.deleteFolder, copy.cancel]);
  await act(async () => { alertButtons(spy)[1].onPress!(); });
  expect(spy.mock.calls[1][0]).toBe(copy.confirmDeleteFolder);
  expect(api.state.folders[zelda].deleted).toBe(false);
  await act(async () => { alertButtons(spy).find((b) => b.style === 'destructive')!.onPress!(); });
  expect(api.state.folders[zelda].deleted).toBe(true);
  expect(api.isSaved(10)).toBe(true);
  expect(mockBack).toHaveBeenCalled();
});

test('renaming a folder uses the text prompt where Alert.prompt does not exist', async () => {
  Platform.OS = 'android';
  const { zelda } = await setup(SavedFolder, 'zelda');
  const spy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await fireEvent.press(await screen.findByLabelText(copy.folderMenu));
  await act(async () => { alertButtons(spy)[0].onPress!(); });
  const input = screen.getByPlaceholderText(copy.folderName);
  expect(input.props.value).toBe('Zelda');
  await fireEvent.changeText(input, 'Link');
  await fireEvent.press(screen.getByText(copy.done));
  expect(api.state.folders[zelda].name).toBe('Link');
});

test('renaming on iOS uses Alert.prompt', async () => {
  Platform.OS = 'ios';
  const { zelda } = await setup(SavedFolder, 'zelda');
  const spy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  const prompt = jest.spyOn(Alert, 'prompt').mockImplementation(() => {});
  await fireEvent.press(await screen.findByLabelText(copy.folderMenu));
  await act(async () => { alertButtons(spy)[0].onPress!(); });
  expect(prompt.mock.calls[0][0]).toBe(copy.rename);
  const onText = prompt.mock.calls[0][2] as (t: string) => void;
  await act(async () => { onText('Link'); });
  expect(api.state.folders[zelda].name).toBe('Link');
});
