import { applySignal, emptyProfile, hide, markSeen, revertSignal, scoreGame, unhide } from '../src/feed/profile';
import { loadProfile, saveProfile } from '../src/feed/profileStore';
import { game, memoryStore } from './helpers';

test('applySignal adds the delta to each genre, clamps and counts', () => {
  let p = applySignal(emptyProfile(), 'cart', ['RPG', 'Indie']);
  expect(p.weights).toEqual({ RPG: 3, Indie: 3 });
  expect(p.signalCount).toBe(1);
  for (let i = 0; i < 10; i++) p = applySignal(p, 'cart', ['RPG']);
  expect(p.weights.RPG).toBe(10);
  for (let i = 0; i < 30; i++) p = applySignal(p, 'skip', ['Indie']);
  expect(p.weights.Indie).toBe(-5);
});
test('applySignal does not mutate its input', () => {
  const p = emptyProfile();
  applySignal(p, 'complete', ['RPG']);
  expect(p).toEqual(emptyProfile());
});
test('emptyProfile returns a fresh object each call', () => {
  expect(emptyProfile()).not.toBe(emptyProfile());
  expect(emptyProfile().seen).not.toBe(emptyProfile().seen);
});
test('markSeen keeps order, dedupes and caps', () => {
  let p = emptyProfile();
  for (let i = 0; i < 305; i++) p = markSeen(p, i);
  p = markSeen(p, 10);
  expect(p.seen).toHaveLength(300);
  expect(p.seen[299]).toBe(10);
  expect(p.seen.filter((x) => x === 10)).toHaveLength(1);
});
test('scoreGame is the mean genre weight', () => {
  const p = { ...emptyProfile(), weights: { RPG: 4, Action: 2 } };
  expect(scoreGame(p, game({ genres: ['RPG', 'Action', 'Puzzle'] }))).toBe(2);
  expect(scoreGame(p, game({ genres: [] }))).toBe(0);
});
test('loadProfile returns empty profile on bad data', async () => {
  expect(await loadProfile(memoryStore({ 'profile:v1': '{nope' }))).toEqual(emptyProfile());
});
test('loadProfile returns empty profile when missing, wrong version or wrong shape', async () => {
  expect(await loadProfile(memoryStore())).toEqual(emptyProfile());
  const bad = [
    { version: 2, weights: {}, signalCount: 0, seen: [] },
    { version: 1, weights: [], signalCount: 0, seen: [] },
    { version: 1, weights: {}, signalCount: '0', seen: [] },
    { version: 1, weights: {}, signalCount: 0, seen: ['a'] },
  ];
  for (const b of bad) {
    expect(await loadProfile(memoryStore({ 'profile:v1': JSON.stringify(b) }))).toEqual(emptyProfile());
  }
});
test('saveProfile round-trips through loadProfile', async () => {
  const store = memoryStore();
  const p = markSeen(applySignal(emptyProfile(), 'complete', ['RPG']), 42);
  await saveProfile(store, p);
  expect(await loadProfile(store)).toEqual(p);
});

test('a stored profile without hidden loads with hidden []', async () => {
  const stored = { version: 1, weights: { RPG: 2 }, signalCount: 1, seen: [5] };
  const p = await loadProfile(memoryStore({ 'profile:v1': JSON.stringify(stored) }));
  expect(p).toEqual({ ...stored, hidden: [] });
  const bad = { ...stored, hidden: ['a'] };
  expect(await loadProfile(memoryStore({ 'profile:v1': JSON.stringify(bad) }))).toEqual(emptyProfile());
});
test('hide keeps the newest 2000, dedupes, and unhide removes', () => {
  let p = emptyProfile();
  for (let i = 0; i < 2005; i++) p = hide(p, i);
  expect(p.hidden).toHaveLength(2000);
  expect(p.hidden[0]).toBe(5);
  p = hide(p, 10);
  expect(p.hidden).toHaveLength(2000);
  expect(p.hidden[1999]).toBe(10);
  expect(p.hidden.filter((x) => x === 10)).toHaveLength(1);
  p = unhide(p, 10);
  expect(p.hidden).not.toContain(10);
  expect(p.hidden).toHaveLength(1999);
});
test('revertSignal undoes applySignal within the weight limits', () => {
  const start = { ...emptyProfile(), weights: { RPG: 1, Indie: -1 }, signalCount: 4 };
  const applied = applySignal(start, 'interested', ['RPG', 'Indie']);
  expect(revertSignal(applied, 'interested', ['RPG', 'Indie'])).toEqual(start);
  const notInt = applySignal(start, 'notInterested', ['RPG']);
  expect(revertSignal(notInt, 'notInterested', ['RPG'])).toEqual(start);
  // At a limit the revert may be inexact but stays within the limits.
  const top = { ...emptyProfile(), weights: { RPG: 10 }, signalCount: 1 };
  const r = revertSignal(applySignal(top, 'interested', ['RPG']), 'interested', ['RPG']);
  expect(r.weights.RPG).toBeGreaterThanOrEqual(-5);
  expect(r.weights.RPG).toBeLessThanOrEqual(10);
  expect(revertSignal(emptyProfile(), 'skip', ['RPG']).signalCount).toBe(0);
});
