import { withTimeout } from '../sync/lww';
import { mergeSaved, sameFolder, sameGame, type SavedState } from './saved';
import type { SavedRemote } from './savedRemote';

export interface SavedSyncDeps {
  remote: SavedRemote;
  /** Applies to pull and to push separately. Defaults to 15000. */
  timeoutMs?: number;
  /** Checked after pulling: when it returns false the sync stops without pushing. */
  isCurrent?: () => boolean;
}

/** Pulls the remote saved state, merges it with local, pushes the local winners and returns the merged state. */
export async function syncSaved(uid: string, local: SavedState, deps: SavedSyncDeps): Promise<SavedState> {
  const ms = deps.timeoutMs ?? 15000;
  const remote = await withTimeout(deps.remote.pull(uid), ms);
  if (deps.isCurrent && !deps.isCurrent()) throw new Error('session changed during sync');
  const { merged, toPush } = mergeSaved(local, remote);
  if (toPush.games.length > 0 || toPush.folders.length > 0) await withTimeout(deps.remote.push(uid, toPush), ms);
  return merged;
}

function sameMap<T>(a: Record<string, T>, b: Record<string, T>, same: (x: T, y: T) => boolean): boolean {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => b[k] !== undefined && same(a[k], b[k]));
}

export function sameSaved(a: SavedState, b: SavedState): boolean {
  return sameMap(a.games, b.games, sameGame) && sameMap(a.folders, b.folders, sameFolder);
}
