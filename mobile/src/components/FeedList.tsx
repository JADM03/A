import type { CatalogGame, RegionPrices } from '@shared/catalog';
import { FlashList, type ListRenderItemInfo } from '@shopify/flash-list';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import type { Platform } from '../feed/eligibility';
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
}

const WEB_SETTLE_MS = 150;

/** Full-screen vertical pager. Only the active item and its neighbours hold a video player. */
export function FeedList({ items, prices, platform, active, muted, paused, tracker, onActiveChange, onToggleMute }: Props) {
  const [height, setHeight] = useState(0);
  const onLayout = useCallback((e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height), []);

  const settle = useCallback((offsetY: number) => {
    if (height <= 0 || items.length === 0) return;
    const index = Math.min(items.length - 1, Math.max(0, Math.round(offsetY / height)));
    onActiveChange(index);
  }, [height, items.length, onActiveChange]);

  const onMomentumScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => settle(e.nativeEvent.contentOffset.y),
    [settle],
  );

  // react-native-web has no momentum events: settle once scrolling has been idle for a moment.
  const webTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (webTimer.current) clearTimeout(webTimer.current); }, []);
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
      mounted={Math.abs(index - active) <= 1}
      active={index === active}
      muted={muted}
      paused={paused}
      onToggleMute={onToggleMute}
      tracker={tracker}
      platform={platform}
    />
  ), [prices, height, active, muted, paused, onToggleMute, tracker, platform]);

  return (
    <View style={styles.container} onLayout={onLayout}>
      {height > 0 && (
        <FlashList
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
