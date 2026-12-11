import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

interface MuteValue {
  muted: boolean;
  toggleMute(): void;
}

const MuteContext = createContext<MuteValue | null>(null);

/** Holds the feed sound state for the whole app; trailers start muted. */
export function MuteProvider({ children }: { children: ReactNode }) {
  const [muted, setMuted] = useState(true);
  const toggleMute = useCallback(() => setMuted((m) => !m), []);
  const value = useMemo(() => ({ muted, toggleMute }), [muted, toggleMute]);
  return <MuteContext.Provider value={value}>{children}</MuteContext.Provider>;
}

export function useMute(): MuteValue {
  const value = useContext(MuteContext);
  if (!value) throw new Error('useMute must be used inside MuteProvider');
  return value;
}
