import type { KeyValueStore } from '../data/catalogClient';
import { emptyProfile, type Profile } from './profile';

const PROFILE_KEY = 'profile:v1';

function isProfile(x: unknown): x is Profile {
  if (typeof x !== 'object' || x === null) return false;
  const o = x as Record<string, unknown>;
  return (
    o.version === 1 &&
    typeof o.weights === 'object' && o.weights !== null && !Array.isArray(o.weights) &&
    typeof o.signalCount === 'number' &&
    Array.isArray(o.seen) && o.seen.every((n) => typeof n === 'number')
  );
}

export async function loadProfile(store: KeyValueStore): Promise<Profile> {
  const raw = await store.getItem(PROFILE_KEY);
  if (raw === null) return emptyProfile();
  try {
    const parsed: unknown = JSON.parse(raw);
    return isProfile(parsed) ? parsed : emptyProfile();
  } catch {
    return emptyProfile();
  }
}

export async function saveProfile(store: KeyValueStore, p: Profile): Promise<void> {
  await store.setItem(PROFILE_KEY, JSON.stringify(p));
}
