import { mergeLww, type Versioned } from '../sync/lww';

export const INTERESTED = 'interested';
export const MAX_FOLDER_NAME = 40;
/** The Firestore rules reject a game that is in more folders than this. */
export const MAX_GAME_FOLDERS = 50;

export interface SavedGame extends Versioned {
  appid: number; name: string; headerImage: string; savedAt: number; folders: string[];
}
export interface Folder extends Versioned {
  id: string; name: string; system: boolean; createdAt: number;
}
export interface SavedState { games: Record<string, SavedGame>; folders: Record<string, Folder> }

export type SavedAction =
  | { type: 'save'; game: { appid: number; name: string; headerImage: string }; folders?: string[]; now: number }
  | { type: 'unsave'; appid: number; now: number }
  | { type: 'restore'; game: SavedGame; now: number }
  | { type: 'setFolders'; appid: number; folders: string[]; now: number }
  | { type: 'createFolder'; id: string; name: string; now: number }
  | { type: 'renameFolder'; id: string; name: string; now: number }
  | { type: 'deleteFolder'; id: string; now: number }
  | { type: 'emptyFolder'; id: string; now: number }
  | { type: 'ensureInterested'; now: number }
  | { type: 'replace'; state: SavedState };

export function emptySaved(): SavedState {
  return { games: {}, folders: {} };
}

/** Trimmed name, or null when it is empty or longer than MAX_FOLDER_NAME. */
export function normalizeFolderName(raw: string): string | null {
  const name = raw.trim();
  return name.length === 0 || name.length > MAX_FOLDER_NAME ? null : name;
}

/** Case-insensitive match against live folders only. */
export function findFolderByName(s: SavedState, name: string): Folder | null {
  const wanted = name.trim().toLowerCase();
  if (wanted === '') return null;
  return Object.values(s.folders).find((f) => !f.deleted && f.name.toLowerCase() === wanted) ?? null;
}

export function liveFolders(s: SavedState): Folder[] {
  return Object.values(s.folders)
    .filter((f) => !f.deleted)
    .sort((a, b) => (a.id === INTERESTED ? -1 : b.id === INTERESTED ? 1 : a.createdAt - b.createdAt));
}

export function isSaved(s: SavedState, appid: number): boolean {
  const g = s.games[String(appid)];
  return !!g && !g.deleted;
}

/** Live games, newest saved first. A folder id that is deleted or unknown yields nothing. */
export function gamesIn(s: SavedState, folderId: string | 'all'): SavedGame[] {
  const live = Object.values(s.games).filter((g) => !g.deleted);
  const inFolder = folderId === 'all'
    ? live
    : s.folders[folderId] && !s.folders[folderId].deleted ? live.filter((g) => g.folders.includes(folderId)) : [];
  return inFolder.sort((a, b) => b.savedAt - a.savedAt);
}

function cleanFolders(s: SavedState, ids: string[]): string[] {
  const out: string[] = [];
  for (const id of ids) {
    const f = s.folders[id];
    if (f && !f.deleted && !out.includes(id)) out.push(id);
    if (out.length === MAX_GAME_FOLDERS) break;
  }
  return out;
}

export function savedReducer(s: SavedState, a: SavedAction): SavedState {
  switch (a.type) {
    case 'save': {
      const key = String(a.game.appid);
      const existing = s.games[key];
      if (existing && !existing.deleted) return s;
      return {
        ...s,
        games: {
          ...s.games,
          [key]: {
            appid: a.game.appid, name: a.game.name, headerImage: a.game.headerImage,
            savedAt: a.now, folders: cleanFolders(s, a.folders ?? []), updatedAt: a.now, deleted: false,
          },
        },
      };
    }
    case 'unsave': {
      const key = String(a.appid);
      const existing = s.games[key];
      if (!existing || existing.deleted) return s;
      return { ...s, games: { ...s.games, [key]: { ...existing, deleted: true, updatedAt: a.now } } };
    }
    case 'restore':
      return { ...s, games: { ...s.games, [String(a.game.appid)]: { ...a.game, deleted: false, updatedAt: a.now } } };
    case 'setFolders': {
      const key = String(a.appid);
      const existing = s.games[key];
      if (!existing || existing.deleted) return s;
      return {
        ...s,
        games: { ...s.games, [key]: { ...existing, folders: cleanFolders(s, a.folders), updatedAt: a.now } },
      };
    }
    case 'createFolder': {
      const name = normalizeFolderName(a.name);
      if (name === null || findFolderByName(s, name) || (s.folders[a.id] && !s.folders[a.id].deleted)) return s;
      return {
        ...s,
        folders: { ...s.folders, [a.id]: { id: a.id, name, system: false, createdAt: a.now, updatedAt: a.now, deleted: false } },
      };
    }
    case 'renameFolder': {
      const f = s.folders[a.id];
      const name = normalizeFolderName(a.name);
      if (!f || f.deleted || f.system || name === null) return s;
      const other = findFolderByName(s, name);
      if (other && other.id !== a.id) return s;
      return { ...s, folders: { ...s.folders, [a.id]: { ...f, name, updatedAt: a.now } } };
    }
    case 'deleteFolder': {
      const f = s.folders[a.id];
      if (!f || f.deleted || f.system) return s;
      return { ...s, folders: { ...s.folders, [a.id]: { ...f, deleted: true, updatedAt: a.now } } };
    }
    case 'emptyFolder': {
      const games = { ...s.games };
      let changed = false;
      for (const [key, g] of Object.entries(s.games)) {
        if (g.deleted || !g.folders.includes(a.id)) continue;
        games[key] = { ...g, folders: g.folders.filter((id) => id !== a.id), updatedAt: a.now };
        changed = true;
      }
      return changed ? { ...s, games } : s;
    }
    case 'ensureInterested': {
      const f = s.folders[INTERESTED];
      if (f && !f.deleted) return s;
      return {
        ...s,
        folders: {
          ...s.folders,
          [INTERESTED]: { id: INTERESTED, name: '', system: true, createdAt: a.now, updatedAt: a.now, deleted: false },
        },
      };
    }
    case 'replace':
      return a.state;
  }
}

function sameStrings(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

export function sameGame(a: SavedGame, b: SavedGame): boolean {
  return a.appid === b.appid && a.name === b.name && a.headerImage === b.headerImage && a.savedAt === b.savedAt &&
    sameStrings(a.folders, b.folders) && a.updatedAt === b.updatedAt && a.deleted === b.deleted;
}

export function sameFolder(a: Folder, b: Folder): boolean {
  return a.id === b.id && a.name === b.name && a.system === b.system && a.createdAt === b.createdAt &&
    a.updatedAt === b.updatedAt && a.deleted === b.deleted;
}

/** Last-write-wins per document, games and folders independently (see mergeLww). */
export function mergeSaved(
  local: SavedState,
  remote: SavedState,
): { merged: SavedState; toPush: { games: SavedGame[]; folders: Folder[] } } {
  const games = mergeLww(local.games, remote.games, sameGame);
  const folders = mergeLww(local.folders, remote.folders, sameFolder);
  return { merged: { games: games.merged, folders: folders.merged }, toPush: { games: games.toPush, folders: folders.toPush } };
}
