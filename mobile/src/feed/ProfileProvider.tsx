import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { KeyValueStore } from '../data/catalogClient';
import { applySignal, emptyProfile, markSeen as markSeenIn, type Profile, type SignalKind } from './profile';
import { loadProfile, saveProfile } from './profileStore';

const SAVE_DEBOUNCE_MS = 1000;

interface ProfileContextValue {
  profile: Profile;
  record(kind: SignalKind, genres: string[]): void;
  markSeen(appid: number): void;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

type Update = (p: Profile) => Profile;

export function ProfileProvider({ children, store }: { children: ReactNode; store?: KeyValueStore }) {
  const storeRef = useRef<KeyValueStore>(store ?? AsyncStorage);
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  // Updates made before the stored profile has loaded are replayed on top of it.
  const pending = useRef<Update[] | null>([]);

  useEffect(() => {
    let cancelled = false;
    loadProfile(storeRef.current)
      .catch(() => emptyProfile())
      .then((loaded) => {
        if (cancelled) return;
        const updates = pending.current ?? [];
        pending.current = null;
        setProfile(updates.reduce((p, u) => u(p), loaded));
      });
    return () => { cancelled = true; };
  }, []);

  const update = useCallback((u: Update) => {
    pending.current?.push(u);
    setProfile(u);
  }, []);

  // Debounced save; skipped until the stored profile is loaded so it is never overwritten by an empty one.
  const dirty = useRef(false);
  const latest = useRef(profile);
  latest.current = profile;
  useEffect(() => {
    if (pending.current !== null) return;
    dirty.current = true;
    const t = setTimeout(() => {
      dirty.current = false;
      saveProfile(storeRef.current, latest.current).catch(() => {});
    }, SAVE_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [profile]);
  useEffect(() => () => {
    if (dirty.current) saveProfile(storeRef.current, latest.current).catch(() => {});
  }, []);

  const record = useCallback((kind: SignalKind, genres: string[]) => update((p) => applySignal(p, kind, genres)), [update]);
  const markSeen = useCallback((appid: number) => update((p) => markSeenIn(p, appid)), [update]);
  const value = useMemo(() => ({ profile, record, markSeen }), [profile, record, markSeen]);

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside <ProfileProvider>');
  return ctx;
}
