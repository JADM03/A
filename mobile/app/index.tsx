import type { CatalogGame } from '@shared/catalog';
import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Platform as RNPlatform, Pressable, StyleSheet, Text, View } from 'react-native';
import { FeedList } from '../src/components/FeedList';
import { copy } from '../src/copy';
import type { CatalogData } from '../src/data/catalogClient';
import { useCatalog } from '../src/data/CatalogDataProvider';
import { FEED_CONFIG } from '../src/feed/config';
import type { Platform } from '../src/feed/eligibility';
import type { FeedFilter } from '../src/feed/filters';
import { useProfile } from '../src/feed/ProfileProvider';
import { signalsForView } from '../src/feed/signals';
import { useFeed } from '../src/feed/useFeed';
import { ViewTracker } from '../src/feed/viewTracker';

const platform: Platform = RNPlatform.OS === 'web' ? 'web' : 'native';
const ALL: FeedFilter = { kind: 'all' };

export default function Index() {
  const catalog = useCatalog();
  if (catalog.status === 'loading') {
    return <View style={styles.center}><ActivityIndicator color="#fff" size="large" /></View>;
  }
  if (catalog.status === 'error') {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>{copy.loadError}</Text>
        <Pressable style={styles.button} onPress={catalog.retry}>
          <Text style={styles.buttonText}>{copy.retry}</Text>
        </Pressable>
      </View>
    );
  }
  return <Feed data={catalog.data} />;
}

function useAppActive(): boolean {
  const [active, setActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setActive(s === 'active'));
    return () => sub.remove();
  }, []);
  return active;
}

function Feed({ data }: { data: CatalogData }) {
  const { profile, record, markSeen } = useProfile();
  const { items, loadMore } = useFeed({ data, profile, filter: ALL, platform });
  const [active, setActive] = useState(0);
  const [muted, setMuted] = useState(true);
  const [tracker] = useState(() => new ViewTracker());

  const appActive = useAppActive();
  const focused = useIsFocused();
  const paused = !appActive || !focused;
  useEffect(() => { if (paused) tracker.pause(); else tracker.resume(); }, [paused, tracker]);

  // The game whose view the tracker is measuring.
  const viewing = useRef<CatalogGame | null>(null);
  const startView = useCallback((game: CatalogGame) => {
    viewing.current = game;
    tracker.start(game.appid);
  }, [tracker]);

  const hasItems = items.length > 0;
  useEffect(() => {
    if (hasItems && viewing.current === null) startView(items[0]);
    // Only when items first appear.
  }, [hasItems]);

  // Runs in the scroll handler (not an effect) so the new view is started before the newly
  // active item's own effects report anything to the tracker.
  const onActiveChange = useCallback((next: number) => {
    if (next === active || !items[next]) return;
    const done = tracker.finish();
    const game = viewing.current;
    if (done && game && done.appid === game.appid) {
      for (const kind of signalsForView(done.stats)) record(kind, game.genres);
      markSeen(done.appid);
    }
    startView(items[next]);
    setActive(next);
  }, [active, items, tracker, record, markSeen, startView]);

  useEffect(() => {
    if (hasItems && active >= items.length - FEED_CONFIG.loadMoreThreshold) loadMore();
  }, [active, hasItems, items.length, loadMore]);

  const onToggleMute = useCallback(() => setMuted((m) => !m), []);

  return (
    <FeedList
      items={items}
      prices={data.prices}
      platform={platform}
      active={active}
      muted={muted}
      paused={paused}
      tracker={tracker}
      onActiveChange={onActiveChange}
      onToggleMute={onToggleMute}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000', padding: 24 },
  message: { color: '#fff', fontSize: 16, textAlign: 'center', marginBottom: 16 },
  button: { paddingHorizontal: 20, paddingVertical: 10, borderRadius: 999, backgroundColor: '#fff' },
  buttonText: { color: '#000', fontSize: 15, fontWeight: '600' },
});
