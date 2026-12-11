import { useIsFocused, useRouter } from 'expo-router';
import { ActivityIndicator, Platform as RNPlatform, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCart } from '../src/cart/CartProvider';
import { ErrorState } from '../src/components/ErrorState';
import { FeedView } from '../src/components/FeedView';
import { HeaderActions } from '../src/components/HeaderActions';
import type { CatalogData } from '../src/data/catalogClient';
import { useCatalog } from '../src/data/CatalogDataProvider';
import type { Platform } from '../src/feed/eligibility';
import { emptyMessage } from '../src/feed/emptyMessage';
import type { FeedFilter } from '../src/feed/filters';
import { useCopy } from '../src/settings/SettingsProvider';

export default function Index() {
  const catalog = useCatalog();
  if (catalog.status === 'loading') {
    return <View style={styles.center}><ActivityIndicator color="#fff" size="large" /></View>;
  }
  if (catalog.status === 'error') return <ErrorState onRetry={catalog.retry} />;
  return <Home data={catalog.data} />;
}

function Home({ data }: { data: CatalogData }) {
  const copy = useCopy();
  const platform: Platform = RNPlatform.OS === 'web' ? 'web' : 'native';
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { count } = useCart();
  const focused = useIsFocused();
  const filter: FeedFilter = { kind: 'all' };

  return (
    <View style={styles.container}>
      <FeedView data={data} filter={filter} focused={focused} emptyMessage={emptyMessage(copy, data, filter, platform)} />
      <View style={[styles.header, { top: insets.top }]}>
        <HeaderActions count={count} onSaved={() => router.push('/saved')} onCart={() => router.push('/cart')} onSettings={() => router.push('/settings')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' },
  header: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center' },
});
