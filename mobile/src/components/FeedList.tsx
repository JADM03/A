import type { CatalogGame, RegionPrices } from '@shared/catalog';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import type { Platform } from '../feed/eligibility';
import { activeIndexFor, isMounted } from '../feed/pager';
import type { ViewTracker } from '../feed/viewTracker';
import { TrailerItem } from './TrailerItem';

interface Props {
  items: CatalogGame[];
  prices: RegionPrices;
  platform: Platform;
  active: number;
  muted: boolean;
  paused: boolean;
  tracker: ViewTracker;
  onActiveChange(index: number): void;
  onToggleMute(): void;
  onInfo(appid: number): void;
  /** A new key remounts the list at the top (used when the filter replaces the items). */
  listKey: string;
}

const WEB_SETTLE_MS = 150;

/** Full-screen vertical pager. Only the active item and its neighbours hold a video player. */
export function FeedList({ items, prices, platform, active, muted, paused, tracker, onActiveChange, onToggleMute, onInfo, listKey }: Props) {
  const [height, setHeight] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height), []);

  const settle = useCallback((offsetY: number) => {
    const index = activeIndexFor(offsetY, height, items.length);
    if (index !== null) onActiveChange(index);
  }, [height, items.length, onActiveChange]);

  const onMomentumScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => settle(e.nativeEvent.contentOffset.y),
    [settle],
  );

  // react-native-web has no momentum events: settle once scrolling has been idle for a moment.
  const webTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Also dropped when the list is replaced, so a stale offset never settles on the new list.
  useEffect(() => () => { if (webTimer.current) clearTimeout(webTimer.current); }, [listKey]);
  const onWebScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    if (webTimer.current) clearTimeout(webTimer.current);
    webTimer.current = setTimeout(() => settle(y), WEB_SETTLE_MS);
  }, [settle]);

  const renderItem = useCallback(({ item, index }: ListRenderItemInfo<CatalogGame>) => (
    <TrailerItem
      game={item}
      prices={prices}
      height={height}
      mounted={isMounted(index, active)}
      active={index === active}
      muted={muted}
      paused={paused}
      onToggleMute={onToggleMute}
      onInfo={onInfo}
      tracker={tracker}
      platform={platform}
    />
  ), [prices, height, active, muted, paused, onToggleMute, onInfo, tracker, platform]);

  return (
    <View style={styles.container} onLayout={onLayout}>
      {height > 0 && (
        <FlashList
          key={listKey}
          data={items}
          renderItem={renderItem}
          keyExtractor={keyFor}
          extraData={renderItem} // changes whenever active/muted/paused/height change
          pagingEnabled
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          drawDistance={height}
          onMomentumScrollEnd={onMomentumScrollEnd}
          onScroll={platform === 'web' ? onWebScroll : undefined}
          scrollEventThrottle={platform === 'web' ? 32 : undefined}
        />
      )}
    </View>
  );
}

// A long session can recycle games into later batches, so the position is part of the key.
const keyFor = (item: CatalogGame, index: number) => `${item.appid}:${index}`;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
});
