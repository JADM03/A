import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform as RNPlatform, StyleSheet, View } from 'react-native';
import type { CatalogData } from '../data/catalogClient';
import { FEED_CONFIG } from '../feed/config';
import type { Platform } from '../feed/eligibility';
import { filterKey, type FeedFilter } from '../feed/filters';
import { useMute } from '../feed/MuteProvider';
import { useProfile } from '../feed/ProfileProvider';
import { usePlaybackPaused } from '../feed/useAppActive';
import { useFeed } from '../feed/useFeed';
import { useViewSession } from '../feed/useViewSession';
import { ViewTracker } from '../feed/viewTracker';
import { EmptyState } from './EmptyState';
import { FeedList } from './FeedList';

interface Props {
  data: CatalogData;
  filter: FeedFilter;
  /** False while another screen covers this one: playback and dwell time pause. */
  focused: boolean;
  emptyMessage: string;
}

/** The vertical trailer feed for one filter: ranking, view tracking, mute, tap-to-pause. */
export function FeedView({ data, filter, focused, emptyMessage }: Props) {
  const platform: Platform = RNPlatform.OS === 'web' ? 'web' : 'native';
  const router = useRouter();
  const { profile, record, markSeen } = useProfile();
  const { items: built, loadMore } = useFeed({ data, profile, filter, platform });
  // A game hidden elsewhere (Discover) leaves the list as it is shown, without rebuilding it or losing the position.
  const items = useMemo(() => {
    if (profile.hidden.length === 0) return built;
    const hidden = new Set(profile.hidden);
    return built.filter((g) => !hidden.has(g.appid));
  }, [built, profile.hidden]);
  const { muted, toggleMute } = useMute();
  const [tracker] = useState(() => new ViewTracker());
  const paused = usePlaybackPaused(focused);
  // A tap pauses the trailer; it stays paused when the system pause ends, and a new item starts playing.
  const [userPaused, setUserPaused] = useState(false);
  const { active, onActiveChange: changeActive } = useViewSession({ tracker, items, paused: paused || userPaused, record, markSeen });
  // Same update as the index change, so the pause icon never shows for a render on the new item.
  const onActiveChange = useCallback((index: number) => {
    setUserPaused(false);
    changeActive(index);
  }, [changeActive]);
  const onTogglePause = useCallback(() => setUserPaused((p) => !p), []);

  const hasItems = items.length > 0;
  useEffect(() => {
    if (hasItems && active >= items.length - FEED_CONFIG.loadMoreThreshold) loadMore();
  }, [active, hasItems, items.length, loadMore]);

  const onInfo = useCallback((appid: number) => router.push(`/game/${appid}`), [router]);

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
        <EmptyState message={emptyMessage} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
});
