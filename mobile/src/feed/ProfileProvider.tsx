import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { KeyValueStore } from '../data/catalogClient';
import { applySignal, emptyProfile, hide as hideIn, markSeen as markSeenIn, revertSignal, unhide as unhideIn, type Profile, type SignalKind } from './profile';
import { loadProfile, saveProfile } from './profileStore';

const SAVE_DEBOUNCE_MS = 1000;
const LEGACY_DISCOVER_KEY = 'discover:v1';

interface ProfileContextValue {
  profile: Profile;
  /** True once the stored profile has been read (updates before that are replayed on top of it). */
  loaded: boolean;
  record(kind: SignalKind, genres: string[]): void;
  markSeen(appid: number): void;
  hide(appid: number): void;
  unhide(appid: number): void;
  revert(kind: SignalKind, genres: string[]): void;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

type Update = (p: Profile) => Profile;

export function ProfileProvider({ children, store }: { children: ReactNode; store?: KeyValueStore }) {
  const storeRef = useRef<KeyValueStore>(store ?? AsyncStorage);
  const [profile, setProfile] = useState<Profile>(emptyProfile);
  const [loaded, setLoaded] = useState(false);
  // Updates made before the stored profile has loaded are replayed on top of it.
  const pending = useRef<Update[] | null>([]);

  useEffect(() => {
    let cancelled = false;
    // Key of the retired discovery queue.
    storeRef.current.removeItem(LEGACY_DISCOVER_KEY).catch(() => {});
    loadProfile(storeRef.current)
      .catch(() => emptyProfile())
      .then((loaded) => {
        if (cancelled) return;
        const updates = pending.current ?? [];
        pending.current = null;
        setProfile(updates.reduce((p, u) => u(p), loaded));
        setLoaded(true);
      });
    return () => { cancelled = true; };
  }, []);

  const update = useCallback((u: Update) => {
    pending.current?.push(u);
    setProfile(u);
  }, []);

  // Debounced save; skipped until the stored profile is loaded so it is never overwritten by an empty one.
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(profile);
  latest.current = profile;
  const flush = useCallback(() => {
    if (timer.current === null) return;
    clearTimeout(timer.current);
    timer.current = null;
    saveProfile(storeRef.current, latest.current).catch(() => {});
  }, []);
  useEffect(() => {
    if (pending.current !== null) return;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DEBOUNCE_MS);
  }, [profile, flush]);
  // JS timers may never fire once the app is backgrounded (iOS suspends it, Android may kill it),
  // so a pending save is written right away when the app leaves the foreground, and on unmount.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s !== 'active') flush(); });
    return () => { sub.remove(); flush(); };
  }, [flush]);

  const record = useCallback((kind: SignalKind, genres: string[]) => update((p) => applySignal(p, kind, genres)), [update]);
  const markSeen = useCallback((appid: number) => update((p) => markSeenIn(p, appid)), [update]);
  const hide = useCallback((appid: number) => update((p) => hideIn(p, appid)), [update]);
  const unhide = useCallback((appid: number) => update((p) => unhideIn(p, appid)), [update]);
  const revert = useCallback((kind: SignalKind, genres: string[]) => update((p) => revertSignal(p, kind, genres)), [update]);
  const value = useMemo(
    () => ({ profile, loaded, record, markSeen, hide, unhide, revert }),
    [profile, loaded, record, markSeen, hide, unhide, revert],
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) throw new Error('useProfile must be used inside <ProfileProvider>');
  return ctx;
}
