import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import type { ViewTracker } from '../feed/viewTracker';
import { recordFirstFrame } from '../perf/metrics';

interface Props {
  appid: number;
  source: string;
  thumbnail: string;
  active: boolean;
  paused: boolean;
  muted: boolean;
  rate: number;
  tracker: ViewTracker;
  onError(): void;
}

/**
 * One player per mounted item (active ± 1). Neighbours load and render their first frame while
 * paused, so swiping to them starts almost instantly; unmounting releases the native player.
 */
export function TrailerPlayer({ appid, source, thumbnail, active, paused, muted, rate, tracker, onError }: Props) {
  const player = useVideoPlayer(source, (p) => {
    p.loop = true;
    p.muted = muted;
    p.playbackRate = rate;
    p.timeUpdateEventInterval = 0.25;
  });
  const [frameShown, setFrameShown] = useState(false);
  const [errored, setErrored] = useState(false);

  const live = useRef({ active, tracker, onError });
  live.current = { active, tracker, onError };
  // `active` lags one commit behind the pager, which switches the tracker to the next game
  // synchronously; checking the measured appid keeps late events off the new view.
  const measuring = () => live.current.active && live.current.tracker.currentAppid === appid;
  const measuringRef = useRef(measuring);
  measuringRef.current = measuring;

  useEffect(() => {
    const subs = [
      player.addListener('timeUpdate', ({ currentTime }) => {
        if (measuringRef.current() && player.duration > 0) live.current.tracker.progress(currentTime / player.duration);
      }),
      // Emitted on every loop as well (loop = true), which is what counts replays.
      player.addListener('playToEnd', () => {
        if (measuringRef.current()) live.current.tracker.ended();
      }),
      player.addListener('statusChange', ({ status }) => {
        if (status === 'error') { setErrored(true); live.current.onError(); }
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [player]);

  useEffect(() => { player.muted = muted; }, [player, muted]);
  useEffect(() => { player.playbackRate = rate; }, [player, rate]);

  const wasActive = useRef(false);
  useEffect(() => {
    if (active && !paused) player.play();
    else player.pause();
    // Coming back to a trailer starts it over, like the rest of the feed.
    if (wasActive.current && !active) player.currentTime = 0;
    wasActive.current = active;
  }, [player, active, paused]);

  // First-frame metric: time from becoming active to the first rendered frame; 0 if preloading
  // already rendered it. Recorded once per player.
  const activatedAt = useRef<number | null>(null);
  const firstFrame = useRef<'pending' | 'rendered' | 'recorded'>('pending');
  useEffect(() => {
    if (!active) return;
    activatedAt.current = Date.now();
    if (firstFrame.current === 'rendered') {
      firstFrame.current = 'recorded';
      recordFirstFrame(appid, 0);
    }
  }, [active, appid]);

  const onFirstFrameRender = () => {
    setFrameShown(true);
    if (firstFrame.current !== 'pending') return;
    if (activatedAt.current === null) { firstFrame.current = 'rendered'; return; }
    firstFrame.current = 'recorded';
    recordFirstFrame(appid, Date.now() - activatedAt.current);
  };

  // A trailer that is slow to start reads as loading, not broken: spinner after a short delay.
  const [slow, setSlow] = useState(false);
  const waiting = active && !frameShown && !errored;
  useEffect(() => {
    if (!waiting) { setSlow(false); return; }
    const timer = setTimeout(() => setSlow(true), LOADING_DELAY_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  return (
    <>
      <VideoView
        testID="video-view"
        style={StyleSheet.absoluteFill}
        player={player}
        nativeControls={false}
        contentFit="contain"
        onFirstFrameRender={onFirstFrameRender}
      />
      {/* The cover stays on top until a frame is on screen, so there is never a black flash. */}
      {!frameShown && (
        <Image testID="thumbnail" source={{ uri: thumbnail }} style={StyleSheet.absoluteFill} contentFit="contain" transition={0} />
      )}
      {waiting && slow && (
        <View testID="trailer-loading" style={styles.loading}>
          <ActivityIndicator color="#fff" />
        </View>
      )}
    </>
  );
}

const LOADING_DELAY_MS = 600;

const styles = StyleSheet.create({
  loading: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' },
});
