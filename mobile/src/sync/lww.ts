export interface Versioned { updatedAt: number; deleted: boolean }

/**
 * Per key the side with the greater updatedAt wins (a tie keeps local). Tombstones are items too,
 * so a removal only loses to a newer add. toPush holds the local winners that differ from remote.
 */
export function mergeLww<T extends Versioned>(
  local: Record<string, T>,
  remote: Record<string, T>,
  same: (a: T, b: T) => boolean,
): { merged: Record<string, T>; toPush: T[] } {
  const merged: Record<string, T> = { ...remote };
  const toPush: T[] = [];
  for (const [key, l] of Object.entries(local)) {
    const r = remote[key];
    if (r && r.updatedAt > l.updatedAt) continue;
    merged[key] = l;
    if (!r || !same(l, r)) toPush.push(l);
  }
  return { merged, toPush };
}

export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('sync timed out')), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

export interface LwwRemote<T> {
  pull(uid: string): Promise<Record<string, T>>;
  push(uid: string, items: T[]): Promise<void>;
}

/** Pulls the remote map, merges it with local, pushes the local winners and returns the merged map. */
export async function syncLww<T extends Versioned>(
  uid: string,
  local: Record<string, T>,
  deps: {
    remote: LwwRemote<T>;
    same: (a: T, b: T) => boolean;
    /** Applies to pull and to push separately. Defaults to 15000. */
    timeoutMs?: number;
    /** Checked after pulling: when it returns false the sync stops without pushing. */
    isCurrent?: () => boolean;
  },
): Promise<Record<string, T>> {
  const ms = deps.timeoutMs ?? 15000;
  const remote = await withTimeout(deps.remote.pull(uid), ms);
  if (deps.isCurrent && !deps.isCurrent()) throw new Error('session changed during sync');
  const { merged, toPush } = mergeLww(local, remote, deps.same);
  if (toPush.length > 0) await withTimeout(deps.remote.push(uid, toPush), ms);
  return merged;
}
