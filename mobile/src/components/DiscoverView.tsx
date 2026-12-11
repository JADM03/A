import AsyncStorage from '@react-native-async-storage/async-storage';
import type { CatalogGame } from '@shared/catalog';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, Platform as RNPlatform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCart } from '../cart/CartProvider';
import type { CatalogData, KeyValueStore } from '../data/catalogClient';
import { buildDiscoverQueue, currentGame, type DiscoverQueue } from '../feed/discover';
import { loadDiscover, saveDiscover } from '../feed/discoverStore';
import type { Platform } from '../feed/eligibility';
import { useMute } from '../feed/MuteProvider';
import { useProfile } from '../feed/ProfileProvider';
import { isSwipeUp, isVerticalMove } from '../feed/swipe';
import { usePlaybackPaused } from '../feed/useAppActive';
import { ViewTracker } from '../feed/viewTracker';
import { useSaved } from '../saved/SavedProvider';
import { useCopy } from '../settings/SettingsProvider';
import { useToast, useToastOffset } from './Toast';
import { TOP_BAR_HEIGHT } from './TopBar';
import { TrailerItem } from './TrailerItem';

interface Props {
  data: CatalogData;
  /** False while this tab or its screen is not showing: playback pauses. */
  focused: boolean;
  /** Where the queue is kept (tests pass an in-memory one). */
  store?: KeyValueStore;
  rng?: () => number;
}

/** Height reserved at the bottom for the answer buttons, below the safe area inset. */
const CONTROLS_HEIGHT = 120;

type Answer = 'notInterested' | 'interested' | 'skip';

/** One trailer at a time from the discovery queue, answered with Not interested / Interested / Skip or a swipe up. */
export function DiscoverView({ data, focused, store, rng = Math.random }: Props) {
  const copy = useCopy();
  const platform: Platform = RNPlatform.OS === 'web' ? 'web' : 'native';
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  useToastOffset(focused ? CONTROLS_HEIGHT + insets.bottom : 0);
  const { add } = useCart();
  const { muted, toggleMute } = useMute();
  const { profile, loaded, record, markSeen, hide, unhide, revert } = useProfile();
  const { saveInterested } = useSaved();
  // Only used to drive playback; Discover records no automatic view signals.
  const [tracker] = useState(() => new ViewTracker());
  const [userPaused, setUserPaused] = useState(false);
  const paused = usePlaybackPaused(focused) || userPaused;
  const [height, setHeight] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height), []);

  const storeRef = useRef<KeyValueStore>(store ?? AsyncStorage);
  const [queue, setQueue] = useState<DiscoverQueue | null>(null);
  const queueRef = useRef<DiscoverQueue | null>(null);
  const live = useRef({ data, profile, rng });
  live.current = { data, profile, rng };

  const byId = useMemo(() => new Map(data.catalog.games.map((g) => [g.appid, g])), [data]);
  const current = useMemo(() => (queue ? currentGame(queue, byId, data.prices, platform) : null), [queue, byId, data.prices, platform]);

  const commit = useCallback((next: DiscoverQueue) => {
    queueRef.current = next;
    setQueue(next);
    saveDiscover(storeRef.current, next.appids.length > 0 ? next : null).catch(() => {});
  }, []);
  const buildQueue = useCallback((): DiscoverQueue => {
    const { data: d, profile: p, rng: r } = live.current;
    const appids = buildDiscoverQueue({ games: d.catalog.games, prices: d.prices, platform, profile: p, rng: r });
    return { appids, index: 0, interested: 0 };
  }, [platform]);

  // The queue is only loaded or built once the tab has been shown.
  const started = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    // Wait for the stored profile so the queue never ignores seen or hidden games.
    if (!focused || !loaded || started.current) return;
    started.current = true;
    loadDiscover(storeRef.current)
      .catch(() => null)
      .then((stored) => { if (mounted.current) commit(stored ?? buildQueue()); });
  }, [focused, loaded, commit, buildQueue]);

  const answer = useCallback((kind: Answer) => {
    if (queueRef.current === null) return;
    const now = currentGame(queueRef.current, byId, data.prices, platform);
    const game = now.game;
    if (game === null) return;
    const index = now.queue.index;
    const answered = now.queue;
    if (kind === 'notInterested') {
      record('notInterested', game.genres);
      hide(game.appid);
    } else if (kind === 'interested') {
      record('interested', game.genres);
      saveInterested(game);
    }
    markSeen(game.appid);
    setUserPaused(false);
    commit({ ...now.queue, index: index + 1, interested: now.queue.interested + (kind === 'interested' ? 1 : 0) });
    if (kind === 'notInterested') {
      // Undo keeps the game seen: it only reverses the hiding and the signal.
      toast.show(copy.hiddenToast, {
        label: copy.undo,
        onPress: () => {
          unhide(game.appid);
          revert('notInterested', game.genres);
          setUserPaused(false);
          // Only rewind the queue this answer belonged to; a newer queue is left alone.
          if (queueRef.current?.appids === answered.appids) commit({ ...queueRef.current, index });
        },
      });
    } else if (kind === 'interested') {
      toast.show(copy.savedToInterested);
    }
  }, [byId, data.prices, platform, record, hide, saveInterested, markSeen, commit, toast, copy, unhide, revert]);
  const answerRef = useRef(answer);
  answerRef.current = answer;

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_e, g) => isVerticalMove(g.dx, g.dy),
    onPanResponderRelease: (_e, g) => { if (isSwipeUp(g.dy, g.vy)) answerRef.current('notInterested'); },
  }), []);

  const anotherQueue = () => commit(buildQueue());
  const onAddToCart = useCallback((g: CatalogGame) => add(g, data.prices.prices[String(g.appid)], data.prices.currency), [add, data.prices]);
  const onInfo = useCallback((appid: number) => router.push(`/game/${appid}`), [router]);
  const onTogglePause = useCallback(() => setUserPaused((p) => !p), []);

  const top = insets.top + TOP_BAR_HEIGHT;
  const trailerHeight = Math.max(0, height - CONTROLS_HEIGHT - insets.bottom);
  let body = null;
  if (current !== null && queue !== null) {
    if (current.game === null) {
      body = queue.appids.length === 0 ? (
        <View style={[styles.center, { paddingTop: top }]}>
          <Text style={styles.message}>{copy.nothingToDiscover}</Text>
          <Pressable style={[styles.big, styles.yes, styles.another]} onPress={anotherQueue} accessibilityRole="button">
            <Text style={styles.yesText}>{copy.anotherQueue}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={[styles.center, { paddingTop: top }]}>
          <Text style={styles.title}>{copy.queueDone}</Text>
          <Text style={styles.message}>{copy.queueSummary(queue.interested)}</Text>
          <Pressable style={[styles.big, styles.yes, styles.another]} onPress={anotherQueue} accessibilityRole="button">
            <Text style={styles.yesText}>{copy.anotherQueue}</Text>
          </Pressable>
        </View>
      );
    } else {
      const game = current.game;
      body = (
        <>
          <View testID="discover-swipe" style={{ height: trailerHeight }} {...pan.panHandlers}>
            {trailerHeight > 0 && (
              <TrailerItem
                key={game.appid}
                game={game}
                prices={data.prices}
                height={trailerHeight}
                mounted
                active
                muted={muted}
                paused={paused}
                userPaused={userPaused}
                onToggleMute={toggleMute}
                onTogglePause={onTogglePause}
                onAddToCart={onAddToCart}
                onInfo={onInfo}
                tracker={tracker}
                platform={platform}
              />
            )}
          </View>
          <Text style={[styles.progress, { top }]}>{copy.queueProgress(current.queue.index + 1, current.queue.appids.length)}</Text>
          <View style={[styles.controls, { paddingBottom: insets.bottom + 8 }]}>
            <View style={styles.buttons}>
              <Pressable style={[styles.big, styles.no]} onPress={() => answer('notInterested')} accessibilityRole="button">
                <Text style={styles.noText}>{copy.notInterested}</Text>
              </Pressable>
              <Pressable style={[styles.big, styles.yes]} onPress={() => answer('interested')} accessibilityRole="button">
                <Text style={styles.yesText}>{copy.interested}</Text>
              </Pressable>
            </View>
            <Pressable onPress={() => answer('skip')} accessibilityRole="button" hitSlop={10} style={styles.skip}>
              <Text style={styles.skipText}>{copy.skip}</Text>
            </Pressable>
          </View>
        </>
      );
    }
  }

  return <View testID="discover-view" style={styles.container} onLayout={onLayout}>{body}</View>;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingHorizontal: 32 },
  title: { color: '#fff', fontSize: 22, fontWeight: '700', textAlign: 'center' },
  message: { color: '#fff', fontSize: 16, textAlign: 'center' },
  progress: { position: 'absolute', alignSelf: 'center', color: '#fff', fontSize: 14, fontWeight: '600', textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4 },
  controls: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, backgroundColor: '#000' },
  buttons: { flexDirection: 'row', gap: 12 },
  big: { flex: 1, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  no: { borderWidth: 1.5, borderColor: '#fff' },
  yes: { backgroundColor: '#a4d007' },
  noText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  yesText: { color: '#000', fontSize: 16, fontWeight: '700' },
  another: { flex: 0, alignSelf: 'stretch' },
  skip: { alignSelf: 'center', paddingTop: 10 },
  skipText: { color: 'rgba(255,255,255,0.75)', fontSize: 14, textDecorationLine: 'underline' },
});
