import type { RegionCode } from '@shared/regions';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getCalendars, getLocales } from 'expo-localization';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { KeyValueStore } from '../data/catalogClient';
import { stringsFor, type Language, type Strings } from '../i18n/strings';
import { defaultSettings, loadSettings, saveSettings, type Settings } from './settings';

interface SettingsContextValue {
  settings: Settings;
  setRegion(r: RegionCode): void;
  setLanguage(l: Language): void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function detectedSettings(): Settings {
  const locale = getLocales()[0];
  return defaultSettings({ timeZone: getCalendars()[0]?.timeZone, regionCode: locale?.regionCode, languageCode: locale?.languageCode });
}

/**
 * Children are not rendered until the stored settings have loaded, so the catalog never starts
 * fetching with a detected region that a stored choice is about to replace, and nothing is saved before then.
 */
export function SettingsProvider({ children, store, initial }: { children: ReactNode; store?: KeyValueStore; initial?: Settings }) {
  const storeRef = useRef<KeyValueStore>(store ?? AsyncStorage);
  const [settings, setSettings] = useState<Settings | null>(null);
  const latest = useRef<Settings | null>(null);

  useEffect(() => {
    let cancelled = false;
    const fallback = initial ?? detectedSettings();
    loadSettings(storeRef.current, fallback)
      .catch(() => fallback)
      .then((loaded) => {
        if (cancelled) return;
        latest.current = loaded;
        setSettings(loaded);
      });
    return () => { cancelled = true; };
    // initial is only the starting fallback; it is read once on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const apply = useCallback((patch: Partial<Settings>) => {
    if (!latest.current) return;
    const next = { ...latest.current, ...patch };
    latest.current = next;
    setSettings(next);
    saveSettings(storeRef.current, next).catch(() => {});
  }, []);
  const setRegion = useCallback((region: RegionCode) => apply({ region, regionChosen: true }), [apply]);
  const setLanguage = useCallback((language: Language) => apply({ language }), [apply]);
  const value = useMemo(() => (settings ? { settings, setRegion, setLanguage } : null), [settings, setRegion, setLanguage]);

  if (!value) return null;
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside <SettingsProvider>');
  return ctx;
}

export function useCopy(): Strings {
  return stringsFor(useSettings().settings.language);
}
