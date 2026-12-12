import type { CatalogGame, RegionPrices } from '@shared/catalog';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { pickSource, type Platform } from '../feed/eligibility';
import { usePlayback } from '../feed/PlaybackProvider';
import { createTapDetector } from '../feed/tap';
import type { ViewTracker } from '../feed/viewTracker';
import { useCopy } from '../settings/SettingsProvider';
import { CartBurst } from './CartBurst';
import { GameOverlay } from './GameOverlay';
import { TrailerPlayer, type TrailerPlayerHandle } from './TrailerPlayer';
import { Timeline } from './Timeline';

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
  /** Discover: both answers must be given to show the side buttons. */
  onNotInterested?(game: CatalogGame): void;
  onInterested?(game: CatalogGame): void;
  /** The timeline is being dragged: the list must not scroll. */
  onScrubbingChange?(scrubbing: boolean): void;
  /** The game is in the Interested folder (Discover). */
  interested?: boolean;
  tracker: ViewTracker;
  platform: Platform;
}

function TrailerItemImpl({ game, prices, height, mounted, active, muted, paused, userPaused, onToggleMute, onTogglePause, onAddToCart, onInfo, onNotInterested, onInterested, interested = false, onScrubbingChange, tracker, platform }: TrailerItemProps) {
  const copy = useCopy();
  const { speed } = usePlayback();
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
  // An item that disappears mid-drag must not leave the list locked.
  useEffect(() => () => scrubbingRef.current?.(false), []);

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

  return (
    <Pressable testID="trailer-item" style={[styles.item, { height }]} onPress={detector.tap}>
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
      {mounted && !failed ? (
        <TrailerPlayer
          key={source}
          appid={game.appid}
          source={source}
          thumbnail={game.trailer.thumbnail}
          active={active}
          paused={paused}
          muted={muted}
          rate={speed}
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
      {mounted && failed && (
        <View style={styles.unavailable}>
          <Text style={styles.unavailableText}>{copy.trailerUnavailable}</Text>
        </View>
      )}
      <GameOverlay
        game={game}
        price={prices.prices[String(game.appid)]}
        currency={prices.currency}
        muted={muted}
        onToggleMute={onToggleMute}
        onInfo={() => onInfo(game.appid)}
        onFullScreen={mounted && !failed ? () => { void playerRef.current?.enterFullscreen(); } : undefined}
        answers={onNotInterested && onInterested ? { interested, onNotInterested: () => onNotInterested(game), onInterested: () => onInterested(game) } : undefined}
      />
      {active && mounted && !failed && (
        <View style={styles.timeline}>
          <Timeline current={progress.current} duration={progress.duration} onSeek={(s) => playerRef.current?.seek(s)} onScrubbingChange={onScrub} />
        </View>
      )}
      {userPaused && active && (
        <View testID="play-icon" style={styles.playIcon}>
          <Ionicons name="play" size={64} color="rgba(255,255,255,0.8)" />
        </View>
      )}
      <CartBurst trigger={burst} />
    </Pressable>
  );
}

export const TrailerItem = memo(TrailerItemImpl);

const BACKDROP_BLUR = 25;

const styles = StyleSheet.create({
  item: { width: '100%', backgroundColor: '#000', overflow: 'hidden' },
  backdropShade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.35)' },
  timeline: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  playIcon: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
  unavailable: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
  unavailableText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});
