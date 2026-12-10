import { useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Platform as RNPlatform, Pressable, StyleSheet, Text, View } from 'react-native';
import { FeedList } from '../src/components/FeedList';
import { copy } from '../src/copy';
import type { CatalogData } from '../src/data/catalogClient';
import { useCatalog } from '../src/data/CatalogDataProvider';
import { FEED_CONFIG } from '../src/feed/config';
import type { Platform } from '../src/feed/eligibility';
import type { FeedFilter } from '../src/feed/filters';
import { useProfile } from '../src/feed/ProfileProvider';
import { usePlaybackPaused } from '../src/feed/useAppActive';
import { useFeed } from '../src/feed/useFeed';
import { useViewSession } from '../src/feed/useViewSession';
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

function Feed({ data }: { data: CatalogData }) {
  const { profile, record, markSeen } = useProfile();
  const { items, loadMore } = useFeed({ data, profile, filter: ALL, platform });
  const [muted, setMuted] = useState(true);
  const [tracker] = useState(() => new ViewTracker());
  const paused = usePlaybackPaused(useIsFocused());
  const { active, onActiveChange } = useViewSession({ tracker, items, paused, record, markSeen });

  const hasItems = items.length > 0;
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
