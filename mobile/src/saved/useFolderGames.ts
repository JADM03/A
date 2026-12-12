import { useMemo } from 'react';
import { useSaved } from './SavedProvider';
import { gamesIn, type SavedGame } from './saved';

/** The games of a folder in grid order ('all' = every saved game), live. */
export function useFolderGames(folder: string | 'all'): SavedGame[] {
  const { state } = useSaved();
  return useMemo(() => gamesIn(state, folder), [state, folder]);
}
