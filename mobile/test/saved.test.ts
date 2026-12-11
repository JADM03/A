import {
  emptySaved, savedReducer, normalizeFolderName, findFolderByName, liveFolders, gamesIn, isSaved,
  mergeSaved, INTERESTED, MAX_GAME_FOLDERS, type SavedState, type SavedAction,
} from '../src/saved/saved';

const g = (appid: number) => ({ appid, name: `G${appid}`, headerImage: `h${appid}` });
function run(actions: SavedAction[], s: SavedState = emptySaved()): SavedState {
  return actions.reduce(savedReducer, s);
}

describe('savedReducer', () => {
  it('keeps at most MAX_GAME_FOLDERS folders per game, so a synced batch is never rejected by the rules', () => {
    const ids = Array.from({ length: MAX_GAME_FOLDERS + 5 }, (_, i) => `f${i}`);
    const withFolders = run(ids.map((id, i) => ({ type: 'createFolder', id, name: `F${i}`, now: 1 }) as SavedAction));
    const s = run([
      { type: 'save', game: g(1), folders: ids, now: 2 },
      { type: 'save', game: g(2), now: 2 },
      { type: 'setFolders', appid: 2, folders: ids, now: 3 },
    ], withFolders);
    expect(s.games['1'].folders).toEqual(ids.slice(0, MAX_GAME_FOLDERS));
    expect(s.games['2'].folders).toEqual(ids.slice(0, MAX_GAME_FOLDERS));
  });

  it('save adds to all with no folders; saving again is a no-op; unsave tombstones it', () => {
    const s1 = run([{ type: 'save', game: g(1), now: 10 }]);
    expect(s1.games['1']).toEqual({ ...g(1), savedAt: 10, folders: [], updatedAt: 10, deleted: false });
    expect(isSaved(s1, 1)).toBe(true);
    expect(savedReducer(s1, { type: 'save', game: g(1), now: 20 })).toBe(s1);
    const s2 = savedReducer(s1, { type: 'unsave', appid: 1, now: 30 });
    expect(s2.games['1']).toMatchObject({ deleted: true, updatedAt: 30 });
    expect(isSaved(s2, 1)).toBe(false);
    expect(gamesIn(s2, 'all')).toEqual([]);
    expect(savedReducer(s2, { type: 'unsave', appid: 1, now: 40 })).toBe(s2);
    const s3 = savedReducer(s2, { type: 'save', game: g(1), now: 50 });
    expect(s3.games['1']).toMatchObject({ deleted: false, savedAt: 50, updatedAt: 50, folders: [] });
  });

  it('restore brings back the game with its previous folders', () => {
    let s = run([
      { type: 'ensureInterested', now: 1 },
      { type: 'save', game: g(1), folders: [INTERESTED], now: 2 },
    ]);
    const before = s.games['1'];
    s = savedReducer(s, { type: 'unsave', appid: 1, now: 3 });
    s = savedReducer(s, { type: 'restore', game: before, now: 4 });
    expect(s.games['1']).toEqual({ ...before, deleted: false, updatedAt: 4 });
    expect(s.games['1'].folders).toEqual([INTERESTED]);
  });

  it('save drops folder ids that are not live', () => {
    const s = run([{ type: 'save', game: g(1), folders: ['nope', 'nope'], now: 1 }]);
    expect(s.games['1'].folders).toEqual([]);
  });

  it('setFolders dedupes and a game can be in several folders', () => {
    const s = run([
      { type: 'ensureInterested', now: 1 },
      { type: 'createFolder', id: 'a', name: 'A', now: 2 },
      { type: 'save', game: g(1), now: 3 },
      { type: 'setFolders', appid: 1, folders: [INTERESTED, 'a', 'a', 'ghost'], now: 4 },
    ]);
    expect(s.games['1'].folders).toEqual([INTERESTED, 'a']);
    expect(s.games['1'].updatedAt).toBe(4);
    expect(gamesIn(s, 'a').map((x) => x.appid)).toEqual([1]);
    expect(gamesIn(s, INTERESTED).map((x) => x.appid)).toEqual([1]);
  });

  it('interested counts as live only once it exists', () => {
    const s = run([
      { type: 'save', game: g(1), now: 1 },
      { type: 'setFolders', appid: 1, folders: [INTERESTED], now: 2 },
    ]);
    expect(s.games['1'].folders).toEqual([]);
  });

  it('deleteFolder tombstones only the folder; gamesIn ignores it without rewriting the games', () => {
    const s1 = run([
      { type: 'createFolder', id: 'a', name: 'A', now: 1 },
      { type: 'save', game: g(1), folders: ['a'], now: 2 },
    ]);
    const s2 = savedReducer(s1, { type: 'deleteFolder', id: 'a', now: 5 });
    expect(s2.folders.a).toMatchObject({ deleted: true, updatedAt: 5 });
    expect(s2.games['1'].updatedAt).toBe(2);
    expect(s2.games['1']).toBe(s1.games['1']);
    expect(gamesIn(s2, 'a')).toEqual([]);
    expect(gamesIn(s2, 'all')).toHaveLength(1);
    expect(liveFolders(s2)).toEqual([]);
  });

  it('interested cannot be renamed or deleted, only emptied; emptyFolder removes the id from each game and keeps them in all', () => {
    let s = run([
      { type: 'ensureInterested', now: 1 },
      { type: 'save', game: g(1), folders: [INTERESTED], now: 2 },
      { type: 'save', game: g(2), now: 3 },
    ]);
    expect(savedReducer(s, { type: 'renameFolder', id: INTERESTED, name: 'X', now: 9 })).toBe(s);
    expect(savedReducer(s, { type: 'deleteFolder', id: INTERESTED, now: 9 })).toBe(s);
    s = savedReducer(s, { type: 'emptyFolder', id: INTERESTED, now: 10 });
    expect(s.games['1'].folders).toEqual([]);
    expect(s.games['1'].updatedAt).toBe(10);
    expect(s.games['2'].updatedAt).toBe(3);
    expect(gamesIn(s, 'all').map((x) => x.appid).sort()).toEqual([1, 2]);
    expect(gamesIn(s, INTERESTED)).toEqual([]);
  });

  it("ensureInterested creates it once with system true and name ''", () => {
    const s1 = savedReducer(emptySaved(), { type: 'ensureInterested', now: 5 });
    expect(s1.folders[INTERESTED]).toEqual({
      id: INTERESTED, name: '', system: true, createdAt: 5, updatedAt: 5, deleted: false,
    });
    expect(savedReducer(s1, { type: 'ensureInterested', now: 6 })).toBe(s1);
  });

  it('createFolder with an existing name (other case) does nothing', () => {
    const s1 = run([{ type: 'createFolder', id: 'a', name: 'Roguelikes', now: 1 }]);
    expect(savedReducer(s1, { type: 'createFolder', id: 'b', name: ' roguelikes ', now: 2 })).toBe(s1);
    expect(savedReducer(s1, { type: 'createFolder', id: 'c', name: '   ', now: 2 })).toBe(s1);
    const s2 = savedReducer(s1, { type: 'createFolder', id: 'd', name: '  Puzzles ', now: 3 });
    expect(s2.folders.d).toMatchObject({ name: 'Puzzles', system: false, createdAt: 3, updatedAt: 3, deleted: false });
  });

  it('renameFolder renames, but not to an invalid or taken name', () => {
    const s1 = run([
      { type: 'createFolder', id: 'a', name: 'A', now: 1 },
      { type: 'createFolder', id: 'b', name: 'B', now: 2 },
    ]);
    expect(savedReducer(s1, { type: 'renameFolder', id: 'a', name: 'b', now: 3 })).toBe(s1);
    expect(savedReducer(s1, { type: 'renameFolder', id: 'a', name: ' ', now: 3 })).toBe(s1);
    const s2 = savedReducer(s1, { type: 'renameFolder', id: 'a', name: ' Z ', now: 3 });
    expect(s2.folders.a).toMatchObject({ name: 'Z', updatedAt: 3 });
  });

  it('replace swaps the state', () => {
    const next = run([{ type: 'save', game: g(1), now: 1 }]);
    expect(savedReducer(emptySaved(), { type: 'replace', state: next })).toBe(next);
  });
});

describe('helpers', () => {
  it('normalizeFolderName trims and bounds the length', () => {
    expect(normalizeFolderName('  Roguelikes  ')).toBe('Roguelikes');
    expect(normalizeFolderName('   ')).toBeNull();
    expect(normalizeFolderName('x'.repeat(41))).toBeNull();
    expect(normalizeFolderName('x'.repeat(40))).toBe('x'.repeat(40));
  });

  it('findFolderByName ignores case and deleted folders', () => {
    const s1 = run([{ type: 'createFolder', id: 'a', name: 'Roguelikes', now: 1 }]);
    expect(findFolderByName(s1, 'roguelikes')?.id).toBe('a');
    const s2 = savedReducer(s1, { type: 'deleteFolder', id: 'a', now: 2 });
    expect(findFolderByName(s2, 'roguelikes')).toBeNull();
  });

  it('liveFolders puts interested first, then by createdAt; gamesIn sorts by savedAt desc', () => {
    const s = run([
      { type: 'createFolder', id: 'b', name: 'B', now: 2 },
      { type: 'createFolder', id: 'a', name: 'A', now: 1 },
      { type: 'ensureInterested', now: 5 },
      { type: 'save', game: g(1), now: 10 },
      { type: 'save', game: g(2), now: 20 },
    ]);
    expect(liveFolders(s).map((f) => f.id)).toEqual([INTERESTED, 'a', 'b']);
    expect(gamesIn(s, 'all').map((x) => x.appid)).toEqual([2, 1]);
  });
});

describe('mergeSaved', () => {
  it('a removal does not resurrect from an older remote copy; folders and games merge independently', () => {
    const remote = run([
      { type: 'createFolder', id: 'a', name: 'A', now: 1 },
      { type: 'save', game: g(1), now: 2 },
      { type: 'save', game: g(2), now: 2 },
    ]);
    let local = savedReducer(remote, { type: 'unsave', appid: 1, now: 9 });
    local = savedReducer(local, { type: 'createFolder', id: 'b', name: 'B', now: 9 });
    const newerRemote = savedReducer(remote, { type: 'renameFolder', id: 'a', name: 'AA', now: 20 });
    const { merged, toPush } = mergeSaved(local, newerRemote);
    expect(merged.games['1'].deleted).toBe(true);
    expect(merged.games['2']).toBe(newerRemote.games['2']);
    expect(merged.folders.a.name).toBe('AA');
    expect(merged.folders.b.name).toBe('B');
    expect(toPush.games.map((x) => x.appid)).toEqual([1]);
    expect(toPush.folders.map((f) => f.id)).toEqual(['b']);
  });

  it('an older local copy does not overwrite a newer remote one', () => {
    const local = run([{ type: 'save', game: g(1), now: 1 }]);
    const remote = savedReducer(local, { type: 'unsave', appid: 1, now: 5 });
    const { merged, toPush } = mergeSaved(local, remote);
    expect(merged.games['1'].deleted).toBe(true);
    expect(toPush).toEqual({ games: [], folders: [] });
  });
});
