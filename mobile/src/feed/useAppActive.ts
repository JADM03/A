import { useEffect, useState } from 'react';
import { AppState, type AppStateStatus } from 'react-native';

// currentState can be 'unknown' (or unset) right at startup; only a known non-foreground state pauses.
const inForeground = (s: AppStateStatus | string | null | undefined) => s !== 'background' && s !== 'inactive';

export function useAppActive(): boolean {
  const [active, setActive] = useState(() => inForeground(AppState.currentState));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(inForeground(s)));
    return () => sub.remove();
  }, []);
  return active;
}

/** Playback (and dwell time) stops while the app is not in the foreground or the screen is not focused. */
export function usePlaybackPaused(focused: boolean): boolean {
  return !useAppActive() || !focused;
}
