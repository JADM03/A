import { mergeCarts, type CartState } from './cart';
import type { CartRemote } from './cartRemote';

export interface SyncDeps {
  remote: CartRemote;
  /** Applies to pull and to push separately. Defaults to 15000. */
  timeoutMs?: number;
  /** Checked after pulling: when it returns false the sync stops without pushing. */
  isCurrent?: () => boolean;
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('sync timed out')), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

/** Pulls the remote cart, merges it with local, pushes the local winners and returns the merged cart. */
export async function syncCart(uid: string, local: CartState, deps: SyncDeps): Promise<CartState> {
  const ms = deps.timeoutMs ?? 15000;
  const remote = await withTimeout(deps.remote.pull(uid), ms);
  if (deps.isCurrent && !deps.isCurrent()) throw new Error('session changed during sync');
  const { merged, toPush } = mergeCarts(local, remote);
  if (toPush.length > 0) await withTimeout(deps.remote.push(uid, toPush), ms);
  return merged;
}
