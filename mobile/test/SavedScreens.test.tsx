import type { RegionPrices } from '@shared/catalog';
import { act, fireEvent, screen } from '@testing-library/react-native';
import SavedFolder from '../app/saved/[folder]/index';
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

beforeEach(() => { mockPush.mockClear(); mockBack.mockClear(); });

const press = (label: string) => fireEvent.press(screen.getByText(label));
const shown = (label: string) => screen.queryByText(label) !== null;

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
  expect(mockPush).toHaveBeenCalledWith(`/saved/${mockParams.folder}/10`);
});

test('long press in a folder offers "Remove from this folder" and keeps the game in All', async () => {
  await setup(SavedFolder, 'zelda');
  await fireEvent(await screen.findByText('Alpha'), 'longPress');
  expect([copy.removeFromFolder, copy.folders, copy.cancel].every(shown)).toBe(true);
  expect(shown(copy.removeFromSaved)).toBe(false);
  await press(copy.removeFromFolder);
  expect(api.state.games['10'].folders).toEqual(['interested']);
  expect(api.isSaved(10)).toBe(true);
  expect(screen.queryByText('Alpha')).toBeNull();
});

test('in All, long press offers "Remove from saved"; a game missing from the catalog has no Folders option', async () => {
  await setup(SavedFolder, 'all');
  await fireEvent(await screen.findByText('Gone'), 'longPress');
  expect(shown(copy.removeFromSaved)).toBe(true);
  expect(shown(copy.folders)).toBe(false);
  await press(copy.removeFromSaved);
  expect(api.isSaved(99)).toBe(false);
  expect(screen.queryByText('Gone')).toBeNull();
  expect(screen.queryByLabelText(copy.folderMenu)).toBeNull();
});

test('Interested offers Empty but not Rename or Delete', async () => {
  await setup(SavedFolder, 'interested');
  await fireEvent.press(await screen.findByLabelText(copy.folderMenu));
  expect(shown(copy.emptyFolder)).toBe(true);
  expect(shown(copy.rename) || shown(copy.deleteFolder)).toBe(false);
  await press(copy.emptyFolder);
  // Asks to confirm first.
  expect(shown(copy.confirmEmptyFolder)).toBe(true);
  expect(api.state.games['10'].folders).toContain('interested');
  await press(copy.emptyFolder);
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
  await fireEvent.press(await screen.findByLabelText(copy.folderMenu));
  expect([copy.rename, copy.deleteFolder].every(shown)).toBe(true);
  await press(copy.deleteFolder);
  expect(shown(copy.confirmDeleteFolder)).toBe(true);
  expect(api.state.folders[zelda].deleted).toBe(false);
  await press(copy.deleteFolder);
  expect(api.state.folders[zelda].deleted).toBe(true);
  expect(api.isSaved(10)).toBe(true);
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('when the open folder is deleted elsewhere, the screen goes back once', async () => {
  const { zelda } = await setup(SavedFolder, 'zelda');
  expect(mockBack).not.toHaveBeenCalled();
  await act(async () => { api.deleteFolder(zelda); });
  expect(mockBack).toHaveBeenCalledTimes(1);
});

test('cancel closes the menu without changes', async () => {
  const { zelda } = await setup(SavedFolder, 'zelda');
  await fireEvent.press(await screen.findByLabelText(copy.folderMenu));
  await press(copy.cancel);
  expect(shown(copy.deleteFolder)).toBe(false);
  expect(api.state.folders[zelda].deleted).toBe(false);
});

test('renaming a folder uses the text prompt', async () => {
  const { zelda } = await setup(SavedFolder, 'zelda');
  await fireEvent.press(await screen.findByLabelText(copy.folderMenu));
  await press(copy.rename);
  const input = screen.getByPlaceholderText(copy.folderName);
  expect(input.props.value).toBe('Zelda');
  await fireEvent.changeText(input, 'Link');
  await fireEvent.press(screen.getByText(copy.done));
  expect(api.state.folders[zelda].name).toBe('Link');
});

test('long-pressing an own folder in Saved offers Rename and Delete, and Delete asks to confirm', async () => {
  const { zelda } = await setup(SavedIndex);
  await fireEvent(await screen.findByLabelText('Zelda (2)'), 'longPress');
  expect([copy.rename, copy.deleteFolder].every(shown)).toBe(true);
  expect(shown(copy.emptyFolder)).toBe(false);
  await press(copy.deleteFolder);
  expect(shown(copy.confirmDeleteFolder)).toBe(true);
  expect(api.state.folders[zelda].deleted).toBe(false);
  await press(copy.deleteFolder);
  expect(api.state.folders[zelda].deleted).toBe(true);
  expect(mockPush).not.toHaveBeenCalled();
});

test('long-pressing Me interesa offers Empty only', async () => {
  await setup(SavedIndex);
  await fireEvent(await screen.findByLabelText(`${copy.interestedFolder} (1)`), 'longPress');
  expect(shown(copy.emptyFolder)).toBe(true);
  expect(shown(copy.rename) || shown(copy.deleteFolder)).toBe(false);
  await press(copy.emptyFolder);
  expect(shown(copy.confirmEmptyFolder)).toBe(true);
  await press(copy.emptyFolder);
  expect(api.state.games['10'].folders).not.toContain('interested');
});

test('long-pressing All saved does nothing', async () => {
  await setup(SavedIndex);
  await fireEvent(await screen.findByLabelText(`${copy.allSaved} (3)`), 'longPress');
  expect([copy.rename, copy.deleteFolder, copy.emptyFolder, copy.cancel].some(shown)).toBe(false);
});
