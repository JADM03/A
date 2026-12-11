import { sameItem, type CartState } from './cart';
import type { CartRemote } from './cartRemote';
import { syncLww } from '../sync/lww';

export interface SyncDeps {
  remote: CartRemote;
  /** Applies to pull and to push separately. Defaults to 15000. */
  timeoutMs?: number;
  /** Checked after pulling: when it returns false the sync stops without pushing. */
  isCurrent?: () => boolean;
}

/** Pulls the remote cart, merges it with local, pushes the local winners and returns the merged cart. */
export function syncCart(uid: string, local: CartState, deps: SyncDeps): Promise<CartState> {
  return syncLww(uid, local, { ...deps, same: sameItem });
}
