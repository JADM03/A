import { useIsFocused, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform as RNPlatform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCart } from '../src/cart/CartProvider';
import { EmptyState } from '../src/components/EmptyState';
import { ErrorState } from '../src/components/ErrorState';
import { FeedList } from '../src/components/FeedList';
import { FilterBar } from '../src/components/FilterBar';
import { HeaderActions } from '../src/components/HeaderActions';
import type { CatalogData } from '../src/data/catalogClient';
import { useCatalog } from '../src/data/CatalogDataProvider';
import { FEED_CONFIG } from '../src/feed/config';
import { isEligible, type Platform } from '../src/feed/eligibility';
import { buildChips, filterKey, type FeedFilter } from '../src/feed/filters';
import { useMute } from '../src/feed/MuteProvider';
import { useProfile } from '../src/feed/ProfileProvider';
import { usePlaybackPaused } from '../src/feed/useAppActive';
import { useFeed } from '../src/feed/useFeed';
import { useViewSession } from '../src/feed/useViewSession';
import { ViewTracker } from '../src/feed/viewTracker';
import type { Strings } from '../src/i18n/strings';
import { useCopy } from '../src/settings/SettingsProvider';


export default function Index() {
  const catalog = useCatalog();
  if (catalog.status === 'loading') {
    return <View style={styles.center}><ActivityIndicator color="#fff" size="large" /></View>;
  }
  if (catalog.status === 'error') return <ErrorState onRetry={catalog.retry} />;
  return <Feed data={catalog.data} />;
}

/** Message for an empty feed: web without any playable trailer, the unfiltered feed, or a filter. */
function emptyMessage(copy: Strings, data: CatalogData, filter: FeedFilter, platform: Platform): string {
  if (platform === 'web' && !data.catalog.games.some((g) => isEligible(g, data.prices, 'web'))) return copy.webPlaybackSoon;
  return filter.kind === 'all' ? copy.noGames : copy.noMatches;
}

function Feed({ data }: { data: CatalogData }) {
  const copy = useCopy();
  const platform: Platform = RNPlatform.OS === 'web' ? 'web' : 'native';
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { count } = useCart();
  const { profile, record, markSeen } = useProfile();
  const [filter, setFilter] = useState<FeedFilter>({ kind: 'all' });
  const { items, loadMore } = useFeed({ data, profile, filter, platform });
  const { muted, toggleMute } = useMute();
  const [tracker] = useState(() => new ViewTracker());
  // Opening the details screen blurs this one, which pauses playback and dwell time.
  const paused = usePlaybackPaused(useIsFocused());
  // A tap pauses the trailer; it stays paused when the system pause ends, and a new item starts playing.
  const [userPaused, setUserPaused] = useState(false);
  const { active, onActiveChange, reset: resetSession } = useViewSession({ tracker, items, paused: paused || userPaused, record, markSeen });
  useEffect(() => setUserPaused(false), [active]);
  const reset = useCallback(() => { setUserPaused(false); resetSession(); }, [resetSession]);
  const onTogglePause = useCallback(() => setUserPaused((p) => !p), []);
  const chips = useMemo(() => buildChips(data.catalog.games), [data.catalog.games]);

  const hasItems = items.length > 0;
  useEffect(() => {
    if (hasItems && active >= items.length - FEED_CONFIG.loadMoreThreshold) loadMore();
  }, [active, hasItems, items.length, loadMore]);

  const onInfo = useCallback((appid: number) => router.push(`/game/${appid}`), [router]);

  const onSelectFilter = useCallback((next: FeedFilter) => {
    if (filterKey(next) === filterKey(filter)) return;
    if (next.kind === 'genre') record('filter', [next.genre]);
    // Same update as the filter: the current view is discarded and the new list starts at the top.
    reset();
    setFilter(next);
  }, [filter, record, reset]);

  return (
    <View style={styles.container}>
      {hasItems ? (
        <FeedList
          items={items}
          prices={data.prices}
          platform={platform}
          active={active}
          muted={muted}
          paused={paused || userPaused}
          userPaused={userPaused}
          tracker={tracker}
          onActiveChange={onActiveChange}
          onToggleMute={toggleMute}
          onTogglePause={onTogglePause}
          onInfo={onInfo}
          listKey={filterKey(filter)}
        />
      ) : (
        <EmptyState message={emptyMessage(copy, data, filter, platform)} />
      )}
      <View style={[styles.filters, { top: insets.top }]}>
        <View style={styles.chips}>
          <FilterBar chips={chips} selected={filter} onSelect={onSelectFilter} />
        </View>
        <HeaderActions count={count} onSaved={() => router.push('/saved')} onCart={() => router.push('/cart')} onSettings={() => router.push('/settings')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' },
  filters: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center' },
  chips: { flex: 1, minWidth: 0 },
});
