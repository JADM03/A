import type { CatalogGame } from '@shared/catalog';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { SignalKind } from './profile';
import { signalsForView } from './signals';
import type { ViewTracker } from './viewTracker';

interface Args {
  tracker: ViewTracker;
  items: CatalogGame[];
  paused: boolean;
  record(kind: SignalKind, genres: string[]): void;
  markSeen(appid: number): void;
}

interface ViewSession {
  active: number;
  onActiveChange(index: number): void;
  /**
   * Call together with a change that replaces the list (a new filter): back to index 0, new view.
   * The interrupted view is discarded (no signals, not marked seen): the user left it to pick a
   * filter, not because of the game.
   */
  reset(): void;
}

/**
 * Owns the active index and the view being measured. Changing the active item finishes the
 * current view, turns it into profile signals and marks it seen, then starts the next view.
 */
export function useViewSession({ tracker, items, paused, record, markSeen }: Args): ViewSession {
  const [active, setActive] = useState(0);
  // Bumped by reset() so the first item of the new list is started even if it is the same game.
  const [generation, setGeneration] = useState(0);

  useEffect(() => { if (paused) tracker.pause(); else tracker.resume(); }, [paused, tracker]);

  // The game whose view the tracker is measuring.
  const viewing = useRef<CatalogGame | null>(null);
  const startView = useCallback((game: CatalogGame) => {
    viewing.current = game;
    tracker.start(game.appid);
  }, [tracker]);

  const finishView = useCallback(() => {
    const done = tracker.finish();
    const game = viewing.current;
    viewing.current = null;
    if (done && game && done.appid === game.appid) {
      for (const kind of signalsForView(done.stats)) record(kind, game.genres);
      markSeen(done.appid);
    }
  }, [tracker, record, markSeen]);

  const first = items[0];
  useEffect(() => {
    if (first && viewing.current === null) startView(first);
  }, [first, generation, startView]);

  // Called from the scroll handler (not an effect) so the new view is started before the newly
  // active item's own effects report anything to the tracker.
  const onActiveChange = useCallback((next: number) => {
    if (next === active || !items[next]) return;
    finishView();
    startView(items[next]);
    setActive(next);
  }, [active, items, finishView, startView]);

  const discardView = useCallback(() => {
    tracker.finish();
    viewing.current = null;
  }, [tracker]);

  const reset = useCallback(() => {
    discardView();
    setActive(0);
    setGeneration((g) => g + 1);
  }, [discardView]);

  return { active, onActiveChange, reset };
}
