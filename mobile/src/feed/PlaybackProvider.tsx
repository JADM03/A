import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

export const SPEEDS = [0.5, 1, 1.25, 1.5, 2] as const;
export type Speed = (typeof SPEEDS)[number];

interface PlaybackValue {
  speed: Speed;
  setSpeed(speed: Speed): void;
}

const DEFAULT: PlaybackValue = { speed: 1, setSpeed: () => {} };
const PlaybackContext = createContext<PlaybackValue>(DEFAULT);

/** Holds the session playback speed for every trailer; it is not persisted. */
export function PlaybackProvider({ children }: { children: ReactNode }) {
  const [speed, setSpeed] = useState<Speed>(1);
  const value = useMemo(() => ({ speed, setSpeed }), [speed]);
  return <PlaybackContext.Provider value={value}>{children}</PlaybackContext.Provider>;
}

/** Session speed. Outside the provider: `{ speed: 1, setSpeed: no-op }`. */
export function usePlayback(): PlaybackValue {
  return useContext(PlaybackContext);
}
