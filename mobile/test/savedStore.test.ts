import { memoryStore } from './helpers';
import { loadSaved, saveSaved } from '../src/saved/savedStore';
import { savedFromDocs } from '../src/saved/savedRemote';
import { emptySaved, savedReducer, type SavedState, type SavedAction } from '../src/saved/saved';

const sample = (): SavedState => {
  const actions: SavedAction[] = [
    { type: 'ensureInterested', now: 1 },
    { type: 'save', game: { appid: 1, name: 'G', headerImage: 'h' }, folders: ['interested'], now: 2 },
  ];
  return actions.reduce(savedReducer, emptySaved());
};

describe('savedStore', () => {
  it('round-trips', async () => {
    const store = memoryStore();
    await saveSaved(store, sample());
    expect(await loadSaved(store)).toEqual(sample());
  });

  it('returns an empty state when nothing is stored or the JSON is invalid', async () => {
    expect(await loadSaved(memoryStore())).toEqual(emptySaved());
    expect(await loadSaved(memoryStore({ 'saved:v1': '{nope' }))).toEqual(emptySaved());
    expect(await loadSaved(memoryStore({ 'saved:v1': '[]' }))).toEqual(emptySaved());
  });

  it('drops a malformed game and keeps the rest', async () => {
    const s = sample();
    const raw = JSON.stringify({
      games: { ...s.games, '2': { appid: 'x', name: 'bad' } },
      folders: s.folders,
    });
    expect(await loadSaved(memoryStore({ 'saved:v1': raw }))).toEqual(s);
  });
});

describe('savedFromDocs', () => {
  it('drops malformed documents and ids that do not match', () => {
    const s = sample();
    const game = { ...s.games['1'], extra: 'ignored' };
    const out = savedFromDocs(
      [{ id: '1', data: game }, { id: '9', data: s.games['1'] }, { id: '3', data: { appid: 3 } }],
      [{ id: 'interested', data: s.folders.interested }, { id: 'zzz', data: s.folders.interested }, { id: 'q', data: 5 }],
    );
    expect(out).toEqual(s);
  });
});
