import { act, fireEvent, screen } from '@testing-library/react-native';
import type { CatalogGame } from '@shared/catalog';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { DiscoverView } from '../src/components/DiscoverView';
import type { CatalogData } from '../src/data/catalogClient';
import { en as copy } from '../src/i18n/strings';
import { ProfileProvider } from '../src/feed/ProfileProvider';
import { MuteProvider } from '../src/feed/MuteProvider';
import { useProfile } from '../src/feed/ProfileProvider';
import { useFeed } from '../src/feed/useFeed';
import { loadDiscover } from '../src/feed/discoverStore';
import type { DiscoverQueue } from '../src/feed/discover';
import { useSaved } from '../src/saved/SavedProvider';
import { seeded } from './fixtures';
import { game, memoryStore, prices, renderWithSettings as render } from './helpers';

jest.mock('expo-router', () => ({
  useIsFocused: () => true,
  useRouter: () => ({ push: jest.fn() }),
}));

const entry = { initial: 2000, final: 2000, discountPercent: 0, formatted: '$20.00' };
const games: CatalogGame[] = Array.from({ length: 14 }, (_, i) => game({
  appid: i + 1, name: `Game ${i + 1}`, genres: [i % 2 === 0 ? 'Action' : 'RPG'],
}));
const priced = (skip: number[] = []) => prices(Object.fromEntries(games.filter((g) => !skip.includes(g.appid)).map((g) => [g.appid, entry])), 'USD');
const dataFor = (g: CatalogGame[] = games, skip: number[] = []): CatalogData => ({
  catalog: { version: 1, generatedAt: '2026-12-10T00:00:00Z', games: g }, prices: priced(skip), region: 'us', fromCache: false,
});
const stored = (q: DiscoverQueue) => memoryStore({ 'discover:v1': JSON.stringify(q) });
const queue = (appids: number[], index = 0, interested = 0): DiscoverQueue => ({ appids, index, interested });

type Probe = { profile: ReturnType<typeof useProfile>['profile']; saved: ReturnType<typeof useSaved>['state'] };
const probe = {} as Probe;
function Spy() {
  const { profile } = useProfile();
  const { state } = useSaved();
  probe.profile = profile;
  probe.saved = state;
  return null;
}

const layout = { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 800 } } };

async function show({ store = memoryStore(), data = dataFor(), focused = true, rng = seeded(3) }: { store?: ReturnType<typeof memoryStore>; data?: CatalogData; focused?: boolean; rng?: () => number } = {}) {
  const view = await render(
    <MuteProvider>
      <Spy />
      <DiscoverView data={data} focused={focused} store={store} rng={rng} />
    </MuteProvider>,
  );
  await act(async () => {});
  await fireEvent(screen.getByTestId('discover-view'), 'layout', layout);
  return view;
}

/** What the responder system hands PanResponder: one finger that moved from prevY to y between two timestamps. */
function touch(x: number, y: number, prevY: number, at: number, prevAt = at - 8, prevX = x) {
  return {
    nativeEvent: { touches: [{}] },
    touchHistory: {
      indexOfSingleActiveTouch: 0, mostRecentTimeStamp: at, numberActiveTouches: 1,
      touchBank: [{ touchActive: true, startPageX: 200, startPageY: 400, startTimeStamp: 100, currentPageX: x, currentPageY: y, currentTimeStamp: at, previousPageX: prevX, previousPageY: prevY, previousTimeStamp: prevAt }],
    },
  };
}

/** A drag from `from` to `to` (screen y) taking `ms`: touch down, a first small move that claims the gesture, then the rest. */
async function swipe(from: number, to: number, ms = 100) {
  const h = screen.getByTestId('discover-swipe').props;
  const step = to > from ? 12 : -12;
  await act(async () => {
    h.onStartShouldSetResponderCapture(touch(200, from, from, 100, 100));
    const first = touch(200, from + step, from, 108, 100);
    h.onMoveShouldSetResponderCapture(first);
    if (h.onMoveShouldSetResponder(first)) {
      h.onResponderGrant(first);
      const last = touch(200, to, from + step, 108 + ms, 108);
      h.onResponderMove(last);
      h.onResponderRelease(last);
    }
  });
}

beforeEach(() => { jest.useFakeTimers(); });
afterEach(() => { jest.useRealTimers(); });

test('shows "1 / 12" and the first game of a new queue; the queue is stored', async () => {
  const store = memoryStore();
  await show({ store });
  const q = (await loadDiscover(store))!;
  expect(q.appids).toHaveLength(12);
  expect(q.index).toBe(0);
  expect(screen.getByText(copy.queueProgress(1, 12))).toBeTruthy();
  expect(screen.getByText(`Game ${q.appids[0]}`)).toBeTruthy();
});

test('Not interested records notInterested, hides the game, marks it seen and moves on; Undo goes back, unhides it and reverts the signal', async () => {
  const store = stored(queue([1, 2, 3]));
  await show({ store });
  await fireEvent.press(screen.getByText(copy.notInterested));
  expect(probe.profile.weights.Action).toBe(-2);
  expect(probe.profile.hidden).toEqual([1]);
  expect(probe.profile.seen).toContain(1);
  expect(screen.getByText('Game 2')).toBeTruthy();
  expect(screen.getByText(copy.queueProgress(2, 3))).toBeTruthy();
  expect(screen.getByText(copy.hiddenToast)).toBeTruthy();
  await fireEvent.press(screen.getByText(copy.undo));
  expect(probe.profile.hidden).toEqual([]);
  expect(probe.profile.weights.Action).toBe(0);
  expect(probe.profile.seen).toContain(1);
  expect(screen.getByText('Game 1')).toBeTruthy();
  expect(screen.getByText(copy.queueProgress(1, 3))).toBeTruthy();
  expect((await loadDiscover(store))!.index).toBe(0);
});

test('the toast sits above the answer buttons while Discover is focused', async () => {
  await show({ store: stored(queue([1, 2, 3])) });
  await fireEvent.press(screen.getByText(copy.notInterested));
  const bottom = StyleSheet.flatten(screen.getByTestId('toast-wrap').props.style).bottom as number;
  expect(bottom).toBeGreaterThanOrEqual(120);
});

describe('swiping', () => {
  test('swiping up does exactly what Not interested does', async () => {
    await show({ store: stored(queue([1, 2, 3])) });
    await swipe(500, 380, 400);
    expect(probe.profile.weights.Action).toBe(-2);
    expect(probe.profile.hidden).toEqual([1]);
    expect(probe.profile.seen).toContain(1);
    expect(screen.getByText('Game 2')).toBeTruthy();
    expect(screen.getByText(copy.hiddenToast)).toBeTruthy();
  });

  test('a fast flick up also counts, even when it is short', async () => {
    await show({ store: stored(queue([1, 2, 3])) });
    await swipe(500, 470, 20);
    expect(probe.profile.hidden).toEqual([1]);
  });

  test('swiping down does nothing', async () => {
    await show({ store: stored(queue([1, 2, 3])) });
    await swipe(400, 700, 100);
    expect(probe.profile.hidden).toEqual([]);
    expect(probe.profile.seen).toEqual([]);
    expect(screen.getByText('Game 1')).toBeTruthy();
  });

  test('a slow small move does nothing', async () => {
    await show({ store: stored(queue([1, 2, 3])) });
    await swipe(500, 470, 1000);
    expect(probe.profile.hidden).toEqual([]);
  });

  test('only mostly vertical moves are claimed, so taps and sideways drags are left alone', async () => {
    await show({ store: stored(queue([1, 2, 3])) });
    const h = screen.getByTestId('discover-swipe').props;
    const claims = (e: ReturnType<typeof touch>) => { h.onMoveShouldSetResponderCapture(e); return h.onMoveShouldSetResponder(e); };
    expect(h.onStartShouldSetResponder(touch(200, 400, 400, 100))).toBe(false);
    expect(claims(touch(200, 400, 420, 200))).toBe(true);
    expect(claims(touch(260, 410, 400, 300, 292, 200))).toBe(false);
  });

  test('a tiny vertical wobble is not claimed, so a tap can still pause', async () => {
    await show({ store: stored(queue([1, 2, 3])) });
    const h = screen.getByTestId('discover-swipe').props;
    const claims = (e: ReturnType<typeof touch>) => { h.onMoveShouldSetResponderCapture(e); return h.onMoveShouldSetResponder(e); };
    expect(claims(touch(200, 391, 400, 100))).toBe(false);
  });
});

test('Interested records interested, saves to All and Interested and moves on', async () => {
  await show({ store: stored(queue([1, 2, 3])) });
  await fireEvent.press(screen.getByText(copy.interested));
  expect(probe.profile.weights.Action).toBe(3);
  expect(probe.saved.games['1'].deleted).toBe(false);
  expect(probe.saved.games['1'].folders).toEqual(['interested']);
  expect(screen.getByText(copy.savedToInterested)).toBeTruthy();
  expect(screen.getByText('Game 2')).toBeTruthy();
  expect(probe.profile.hidden).toEqual([]);
});

test('Skip moves on with no signal and does not hide', async () => {
  await show({ store: stored(queue([1, 2, 3])) });
  await fireEvent.press(screen.getByText(copy.skip));
  expect(probe.profile.signalCount).toBe(0);
  expect(probe.profile.hidden).toEqual([]);
  expect(screen.getByText('Game 2')).toBeTruthy();
  expect(screen.queryByText(copy.hiddenToast)).toBeNull();
});

test.each([[copy.notInterested], [copy.interested], [copy.skip]])('answering %s marks the game as seen', async (label) => {
  await show({ store: stored(queue([1, 2, 3])) });
  expect(probe.profile.seen).toEqual([]);
  await fireEvent.press(screen.getByText(label));
  expect(probe.profile.seen).toEqual([1]);
});

test('with no candidates left it shows the nothing-to-discover message', async () => {
  const store = memoryStore();
  await show({ store, data: dataFor(games, games.map((g) => g.appid)) });
  expect(screen.getByText(copy.nothingToDiscover)).toBeTruthy();
  expect(screen.queryByText(copy.interested)).toBeNull();
  expect(await loadDiscover(store)).toBeNull();
});

test('the empty state offers "Another queue", which rebuilds the queue once there are candidates', async () => {
  const store = memoryStore();
  const ui = (data: CatalogData) => <MuteProvider><Spy /><DiscoverView data={data} focused store={store} rng={seeded(3)} /></MuteProvider>;
  await render(ui(dataFor(games, games.map((g) => g.appid))));
  await act(async () => {});
  await fireEvent(screen.getByTestId('discover-view'), 'layout', layout);
  expect(screen.getByText(copy.nothingToDiscover)).toBeTruthy();
  await screen.rerender(ui(dataFor()));
  await fireEvent.press(screen.getByText(copy.anotherQueue));
  expect(screen.getByText(copy.queueProgress(1, 12))).toBeTruthy();
  expect(screen.queryByText(copy.nothingToDiscover)).toBeNull();
});

test('no automatic view signals are recorded in Discover', async () => {
  await show({ store: stored(queue([1, 2, 3])) });
  await act(async () => { jest.advanceTimersByTime(60_000); });
  expect(probe.profile.signalCount).toBe(0);
  expect(probe.profile.seen).toEqual([]);
  await fireEvent.press(screen.getByText(copy.skip));
  await act(async () => { jest.advanceTimersByTime(60_000); });
  expect(probe.profile.signalCount).toBe(0);
  expect(probe.profile.seen).toEqual([1]);
});

test('reopening resumes at the stored index', async () => {
  const store = stored(queue([1, 2, 3, 4], 2, 1));
  await show({ store });
  expect(screen.getByText(copy.queueProgress(3, 4))).toBeTruthy();
  expect(screen.getByText('Game 3')).toBeTruthy();
});

test('after a region change, unavailable games are skipped', async () => {
  await show({ store: stored(queue([1, 2, 3])), data: dataFor(games, [2]) });
  await fireEvent.press(screen.getByText(copy.skip));
  expect(screen.getByText('Game 3')).toBeTruthy();
  expect(screen.getByText(copy.queueProgress(3, 3))).toBeTruthy();
});

test('the last answer shows "Queue finished", the summary and Another queue, which builds a new queue', async () => {
  const store = stored(queue([1, 2], 1, 1));
  await show({ store });
  await fireEvent.press(screen.getByText(copy.interested));
  expect(screen.getByText(copy.queueDone)).toBeTruthy();
  expect(screen.getByText(copy.queueSummary(2))).toBeTruthy();
  expect(screen.queryByText(copy.interested)).toBeNull();
  await fireEvent.press(screen.getByText(copy.anotherQueue));
  await act(async () => {});
  const q = (await loadDiscover(store))!;
  expect(q).toMatchObject({ index: 0, interested: 0 });
  expect(q.appids).toHaveLength(12);
  expect(q.appids).not.toContain(2);
  expect(screen.getByText(copy.queueProgress(1, 12))).toBeTruthy();
});

test('a finished queue stays finished after reopening', async () => {
  await show({ store: stored(queue([1, 2], 2, 1)) });
  expect(screen.getByText(copy.queueDone)).toBeTruthy();
  expect(screen.getByText(copy.queueSummary(1))).toBeTruthy();
});

test('nothing is built until the tab is first shown', async () => {
  const store = memoryStore();
  await show({ store, focused: false });
  expect(await loadDiscover(store)).toBeNull();
  expect(screen.queryByText(copy.queueProgress(1, 12))).toBeNull();
});

test('a hidden game no longer appears in For you', async () => {
  function FeedProbe({ onItems }: { onItems(ids: number[]): void }) {
    const { profile } = useProfile();
    const { items } = useFeed({ data: dataFor(), profile, filter: { kind: 'all' }, platform: 'native', rng: seeded(5) });
    useEffect(() => { onItems(items.map((g) => g.appid)); }, [items, onItems]);
    return null;
  }
  let ids: number[] = [];
  function Harness() {
    const [feed, setFeed] = useState(false);
    return (
      <>
        <Pressable onPress={() => setFeed(true)}><Text>open-feed</Text></Pressable>
        {feed && <FeedProbe onItems={(v) => { ids = v; }} />}
        <DiscoverView data={dataFor()} focused store={stored(queue([1, 2, 3]))} rng={seeded(1)} />
      </>
    );
  }
  await render(<MuteProvider><Harness /></MuteProvider>);
  await act(async () => {});
  await fireEvent(screen.getByTestId('discover-view'), 'layout', layout);
  await fireEvent.press(screen.getByText(copy.notInterested));
  await fireEvent.press(screen.getByText('open-feed'));
  expect(ids.length).toBeGreaterThan(0);
  expect(ids).not.toContain(1);
});

test('Undo after the queue finished returns to that last game', async () => {
  await show({ store: stored(queue([1, 2], 1, 0)) });
  await fireEvent.press(screen.getByText(copy.notInterested));
  expect(screen.getByText(copy.queueDone)).toBeTruthy();
  await fireEvent.press(screen.getByText(copy.undo));
  expect(screen.getByText('Game 2')).toBeTruthy();
  expect(screen.getByText(copy.queueProgress(2, 2))).toBeTruthy();
  expect(probe.profile.hidden).toEqual([]);
});

test('Undo after Another queue unhides and reverts the signal but leaves the new queue alone', async () => {
  const store = stored(queue([1, 2], 1, 0));
  await show({ store });
  await fireEvent.press(screen.getByText(copy.notInterested));
  await fireEvent.press(screen.getByText(copy.anotherQueue));
  await act(async () => {});
  const fresh = (await loadDiscover(store))!;
  await fireEvent.press(screen.getByText(copy.undo));
  await act(async () => {});
  expect(probe.profile.hidden).toEqual([]);
  expect(probe.profile.weights.RPG).toBe(0);
  expect(await loadDiscover(store)).toEqual(fresh);
  expect(fresh.index).toBe(0);
  expect(screen.getByText(copy.queueProgress(1, 12))).toBeTruthy();
});

test('the queue is not built before the stored profile has loaded, so hidden games stay out', async () => {
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => { release = r; });
  const base = memoryStore({ 'profile:v1': JSON.stringify({ version: 1, weights: {}, signalCount: 0, seen: [], hidden: [1, 2, 3] }) });
  const slow = { ...base, getItem: async (k: string) => { await gate; return base.getItem(k); } };
  const store = memoryStore();
  await render(
    <ProfileProvider store={slow}>
      <MuteProvider><DiscoverView data={dataFor()} focused store={store} rng={seeded(3)} /></MuteProvider>
    </ProfileProvider>,
  );
  await act(async () => {});
  expect(await loadDiscover(store)).toBeNull();
  await act(async () => { release(); });
  await act(async () => {});
  const q = (await loadDiscover(store))!;
  expect(q.appids).toHaveLength(11);
  expect(q.appids.some((id) => [1, 2, 3].includes(id))).toBe(false);
});
