import type { CatalogGame, RegionPrices } from '@shared/catalog';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { pickSource, type Platform } from '../feed/eligibility';
import { SPEEDS, usePlayback } from '../feed/PlaybackProvider';
import { createTapDetector } from '../feed/tap';
import { clampPan, clampScale, easeTo, IDLE_ZOOM, ZOOM_ON, type ZoomState } from '../feed/zoom';
import type { ViewTracker } from '../feed/viewTracker';
import { useCopy } from '../settings/SettingsProvider';
import { ActionMenu, type MenuSpec } from './ActionMenu';
import { CartBurst } from './CartBurst';
import { GameOverlay } from './GameOverlay';
import { TrailerPlayer, type TrailerPlayerHandle } from './TrailerPlayer';
import { Timeline, TIMELINE_HEIGHT } from './Timeline';

export interface TrailerItemProps {
  game: CatalogGame;
  prices: RegionPrices;
  height: number;
  mounted: boolean;
  active: boolean;
  muted: boolean;
  paused: boolean;
  userPaused: boolean;
  onToggleMute(): void;
  onTogglePause(): void;
  onAddToCart(game: CatalogGame): void;
  onInfo(appid: number): void;
  /** Answer from the long-press menu; the side buttons (Discover) need both answers. */
  onNotInterested?(game: CatalogGame): void;
  onInterested?(game: CatalogGame): void;
  /** The timeline is being dragged: the list must not scroll. */
  onScrubbingChange?(scrubbing: boolean): void;
  /** The video is zoomed in (above 1x): the list must not scroll. */
  onZoomChange?(zoomed: boolean): void;
  /** The game is in the Interested folder (Discover). */
  interested?: boolean;
  tracker: ViewTracker;
  platform: Platform;
}

function TrailerItemImpl({ game, prices, height, mounted, active, muted, paused, userPaused, onToggleMute, onTogglePause, onAddToCart, onInfo, onNotInterested, onInterested, interested = false, onScrubbingChange, onZoomChange, tracker, platform }: TrailerItemProps) {
  const copy = useCopy();
  const { speed, setSpeed } = usePlayback();
  const source = pickSource(game.trailer, platform);
  // Keyed by appid so a recycled cell never inherits another game's failure.
  const [failedId, setFailedId] = useState<number | null>(null);
  const failed = source === null || failedId === game.appid;

  // A failure is forgotten once the item leaves the preload window, so it gets another try later.
  useEffect(() => { if (!mounted) setFailedId(null); }, [mounted]);
  // Covers both an error while active and an item that had already failed while preloading.
  useEffect(() => {
    if (active && failed && tracker.currentAppid === game.appid) tracker.errored();
  }, [active, failed, tracker, game.appid]);

  const playerRef = useRef<TrailerPlayerHandle>(null);
  const [progress, setProgress] = useState({ current: 0, duration: 0 });
  // Progress belongs to the active trailer: a new game starts from an empty bar.
  useEffect(() => {
    if (active) return;
    setProgress({ current: 0, duration: 0 });
  }, [active, game.appid]);
  const scrubbingRef = useRef(onScrubbingChange);
  scrubbingRef.current = onScrubbingChange;
  const onScrub = useCallback((scrubbing: boolean) => scrubbingRef.current?.(scrubbing), []);

  const [burst, setBurst] = useState(0);
  // The detector always calls the latest handlers, so it only has to be recreated per game.
  const handlers = useRef({ onTogglePause, onAddToCart });
  handlers.current = { onTogglePause, onAddToCart };
  const detector = useMemo(() => createTapDetector({
    onSingle: () => handlers.current.onTogglePause(),
    onDouble: () => { handlers.current.onAddToCart(game); setBurst((n) => n + 1); },
  }), [game]);
  // A pending single tap must not pause or resume after unmount or once the item is no longer active.
  useEffect(() => { if (!active) detector.cancel(); }, [active, detector]);
  useEffect(() => detector.cancel, [detector]);

  // Holding an edge plays at 2x; holding the centre opens the speed menu. A hold is not a tap.
  const [holding, setHolding] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [zoneWidth, setZoneWidth] = useState(0);
  const heldRef = useRef(false);
  const live = useRef({ zoneWidth });
  live.current.zoneWidth = zoneWidth;
  const canHold = active && mounted && !failed;
  // Another game became the active one while the finger was down (or the item lost its player).
  useEffect(() => { if (!canHold) { setHolding(false); setMenuOpen(false); } }, [canHold]);
  const longPress = useMemo(() => Gesture.LongPress()
    .withTestId('trailer-long-press')
    .enabled(canHold)
    .minDuration(LONG_PRESS_MS)
    .maxDistance(LONG_PRESS_SLOP)
    .runOnJS(true)
    .onBegin(() => { heldRef.current = false; })
    .onStart((e) => {
      const w = live.current.zoneWidth;
      if (w <= 0) return;
      heldRef.current = true;
      detector.cancel();
      if (e.x < w * EDGE || e.x > w * (1 - EDGE)) setHolding(true);
      else setMenuOpen(true);
    })
    // Runs on end, cancel and fail alike: the speed never stays at 2x.
    .onFinalize(() => setHolding(false)), [canHold, detector]);
  // Pinch zooms the video layer from 1x to 3x and one finger moves it while zoomed. Zoomed hides the panel.
  const [zoom, setZoomState] = useState<ZoomState>(IDLE_ZOOM);
  const zoomRef = useRef<ZoomState>(IDLE_ZOOM);
  const zoomed = zoom.scale > ZOOM_ON;
  const zoomCb = useRef(onZoomChange);
  zoomCb.current = onZoomChange;
  const stopEase = useRef<(() => void) | null>(null);
  const putZoom = useCallback((next: ZoomState) => {
    const was = zoomRef.current.scale > ZOOM_ON;
    zoomRef.current = next;
    setZoomState(next);
    if (was !== next.scale > ZOOM_ON) zoomCb.current?.(next.scale > ZOOM_ON);
  }, []);
  const resetZoom = useCallback(() => {
    stopEase.current?.();
    stopEase.current = null;
    putZoom(IDLE_ZOOM);
  }, [putZoom]);
  // The zoom belongs to the active game: it starts again at 1x for the next one.
  useEffect(() => { resetZoom(); }, [canHold, game.appid, resetZoom]);
  // A recycled or removed item must not leave the list locked, nor keep animating.
  useEffect(() => () => {
    stopEase.current?.();
    if (zoomRef.current.scale > ZOOM_ON) zoomCb.current?.(false);
  }, []);
  const size = useRef({ width: 0, height });
  size.current = { width: zoneWidth, height };
  const pinchBase = useRef(IDLE_ZOOM);
  const pinch = useMemo(() => Gesture.Pinch()
    .withTestId('trailer-pinch')
    .enabled(canHold)
    .runOnJS(true)
    .onStart(() => {
      stopEase.current?.();
      pinchBase.current = zoomRef.current;
      heldRef.current = true;
      detector.cancel();
    })
    .onUpdate((e) => {
      const scale = clampScale(pinchBase.current.scale * e.scale);
      putZoom({
        scale,
        x: clampPan(zoomRef.current.x, scale, size.current.width),
        y: clampPan(zoomRef.current.y, scale, size.current.height),
      });
    })
    // Letting go close to 1x goes back to it, animated, and brings the panel back.
    .onFinalize(() => {
      const z = zoomRef.current;
      if (z.scale > ZOOM_ON || (z.scale === 1 && z.x === 0 && z.y === 0)) return;
      stopEase.current = easeTo(zoomRef.current, IDLE_ZOOM, putZoom);
    }), [canHold, detector, putZoom]);
  const panStart = useRef(IDLE_ZOOM);
  const pan = useMemo(() => Gesture.Pan()
    .withTestId('trailer-pan')
    .enabled(canHold && zoomed)
    .maxPointers(1)
    .runOnJS(true)
    .onStart(() => { panStart.current = zoomRef.current; heldRef.current = true; detector.cancel(); })
    .onUpdate((e) => {
      const { scale } = zoomRef.current;
      putZoom({
        scale,
        x: clampPan(panStart.current.x + e.translationX, scale, size.current.width),
        y: clampPan(panStart.current.y + e.translationY, scale, size.current.height),
      });
    }), [canHold, zoomed, detector, putZoom]);
  const gestures = useMemo(() => Gesture.Simultaneous(longPress, pinch, pan), [longPress, pinch, pan]);
  const zoomStyle = { transform: [{ translateX: zoom.x }, { translateY: zoom.y }, { scale: zoom.scale }] };

  const onPress = useCallback(() => {
    if (heldRef.current) { heldRef.current = false; return; }
    detector.tap();
  }, [detector]);

  const menu = useMemo<MenuSpec | null>(() => menuOpen ? {
    title: copy.speed,
    actions: [
      ...SPEEDS.map((s) => ({ label: s === 1 ? copy.normalSpeed : `${s}x`, checked: s === speed, onPress: () => setSpeed(s) })),
      ...(onNotInterested ? [{ label: copy.notInterested, destructive: true, onPress: () => onNotInterested(game) }] : []),
    ],
  } : null, [menuOpen, copy, speed, setSpeed, onNotInterested, game]);

  return (
    <Pressable testID="trailer-item" style={[styles.item, { height }]} onPress={onPress}>
      {/* Landscape trailers are shown whole; a blurred, darkened copy of the cover fills the rest. */}
      <Image
        testID="backdrop"
        source={{ uri: game.trailer.thumbnail }}
        recyclingKey={game.trailer.thumbnail}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        blurRadius={BACKDROP_BLUR}
        transition={0}
      />
      <View style={styles.backdropShade} />
      <View testID="zoom-layer" style={[StyleSheet.absoluteFill, zoomStyle]}>
        {mounted && !failed ? (
          <TrailerPlayer
            key={source}
            appid={game.appid}
            source={source}
            thumbnail={game.trailer.thumbnail}
            active={active}
            paused={paused}
            muted={muted}
            rate={holding ? HOLD_SPEED : speed}
            ref={playerRef}
            onProgress={(current, duration) => setProgress((p) => (p.current === current && p.duration === duration ? p : { current, duration }))}
            tracker={tracker}
            onError={() => setFailedId(game.appid)}
          />
        ) : (
          <Image
            testID="thumbnail"
            source={{ uri: game.trailer.thumbnail }}
            recyclingKey={game.trailer.thumbnail}
            style={StyleSheet.absoluteFill}
            contentFit="contain"
            transition={0}
          />
        )}
      </View>
      {mounted && failed && (
        <View style={styles.unavailable}>
          <Text style={styles.unavailableText}>{copy.trailerUnavailable}</Text>
        </View>
      )}
      {/* Stops above the timeline, which owns the touches in its own band. */}
      <GestureDetector gesture={gestures}>
        <View testID="long-press-zone" style={styles.longPressZone} onLayout={(e) => setZoneWidth(e.nativeEvent.layout.width)} />
      </GestureDetector>
      {!zoomed && <GameOverlay
        game={game}
        price={prices.prices[String(game.appid)]}
        currency={prices.currency}
        muted={muted}
        onToggleMute={onToggleMute}
        onInfo={() => onInfo(game.appid)}
        onFullScreen={mounted && !failed ? () => { void playerRef.current?.enterFullscreen(); } : undefined}
        answers={onNotInterested && onInterested ? { interested, onNotInterested: () => onNotInterested(game), onInterested: () => onInterested(game) } : undefined}
      />}
      {active && mounted && !failed && !zoomed && (
        <View style={styles.timeline}>
          <Timeline current={progress.current} duration={progress.duration} onSeek={(s) => playerRef.current?.seek(s)} onScrubbingChange={onScrub} />
        </View>
      )}
      {userPaused && active && (
        <View testID="play-icon" style={styles.playIcon}>
          <Ionicons name="play" size={64} color="rgba(255,255,255,0.8)" />
        </View>
      )}
      {holding && (
        <View testID="hold-indicator" style={styles.holdBadge}>
          <Text style={styles.holdText}>2x</Text>
        </View>
      )}
      <ActionMenu menu={menu} onClose={() => setMenuOpen(false)} />
      <CartBurst trigger={burst} />
    </Pressable>
  );
}

export const TrailerItem = memo(TrailerItemImpl);

const BACKDROP_BLUR = 25;
const HOLD_SPEED = 2;
const EDGE = 0.2;
const LONG_PRESS_MS = 400;
/** The finger may drift this far before the hold fails (a swipe wins). */
const LONG_PRESS_SLOP = 10;

const styles = StyleSheet.create({
  item: { width: '100%', backgroundColor: '#000', overflow: 'hidden' },
  backdropShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.35)' },
  longPressZone: { position: 'absolute', top: 0, left: 0, right: 0, bottom: TIMELINE_HEIGHT },
  holdBadge: { position: 'absolute', top: 72, alignSelf: 'center', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.6)', pointerEvents: 'none' },
  holdText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  timeline: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  playIcon: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
  unavailable: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
  unavailableText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
