import type { KeyValueStore } from '../data/catalogClient';
import type { Folder, SavedGame, SavedState } from './saved';
import { emptySaved } from './saved';

const SAVED_KEY = 'saved:v1';

export function isSavedGame(x: unknown): x is SavedGame {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.appid === 'number' && typeof o.name === 'string' && typeof o.headerImage === 'string' &&
    typeof o.savedAt === 'number' && typeof o.updatedAt === 'number' && typeof o.deleted === 'boolean' &&
    Array.isArray(o.folders) && o.folders.every((f) => typeof f === 'string')
  );
}

export function isFolder(x: unknown): x is Folder {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    typeof o.id === 'string' && typeof o.name === 'string' && typeof o.system === 'boolean' &&
    typeof o.createdAt === 'number' && typeof o.updatedAt === 'number' && typeof o.deleted === 'boolean'
  );
}

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

/** Keeps the well-formed entries whose key matches their own id; anything else is dropped. */
function pick<T>(raw: unknown, guard: (x: unknown) => x is T, idOf: (x: T) => string): Record<string, T> {
  const out: Record<string, T> = {};
  if (!isRecord(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    if (guard(value) && idOf(value) === key) out[key] = value;
  }
  return out;
}

export async function loadSaved(store: KeyValueStore): Promise<SavedState> {
  const raw = await store.getItem(SAVED_KEY);
  if (raw === null) return emptySaved();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!isRecord(parsed)) return emptySaved();
    return {
      games: pick(parsed.games, isSavedGame, (g) => String(g.appid)),
      folders: pick(parsed.folders, isFolder, (f) => f.id),
    };
  } catch {
    return emptySaved();
  }
}

export async function saveSaved(store: KeyValueStore, s: SavedState): Promise<void> {
  await store.setItem(SAVED_KEY, JSON.stringify(s));
}
