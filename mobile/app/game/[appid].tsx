import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCart } from '../../src/cart/CartProvider';
import { ErrorState } from '../../src/components/ErrorState';
import { PriceLine } from '../../src/components/GameOverlay';
import { useSaveAction } from '../../src/components/FolderSheet';
import { useCatalog } from '../../src/data/CatalogDataProvider';
import { useSaved } from '../../src/saved/SavedProvider';
import { useCopy } from '../../src/settings/SettingsProvider';

export default function GameDetails() {
  const { appid } = useLocalSearchParams<{ appid: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const catalog = useCatalog();
  const copy = useCopy();
  const cart = useCart();
  const { isSaved } = useSaved();
  const toggleSave = useSaveAction();
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const backButton = (
    <Pressable style={[styles.back, { top: insets.top + 8 }]} onPress={goBack} accessibilityRole="button" accessibilityLabel={copy.back} hitSlop={8}>
      <Ionicons name="chevron-back" size={24} color="#fff" />
    </Pressable>
  );

  if (catalog.status === 'loading') {
    return <View style={styles.center}><ActivityIndicator color="#fff" size="large" /></View>;
  }
  if (catalog.status === 'error') return <ErrorState onRetry={catalog.retry} />;

  const { catalog: { games }, prices } = catalog.data;
  const game = games.find((g) => String(g.appid) === appid);
  if (!game) {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>{copy.notFound}</Text>
        {backButton}
      </View>
    );
  }

  const inCart = cart.has(game.appid);
  const saved = isSaved(game.appid);
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}>
        <Image source={{ uri: game.headerImage }} style={[styles.header, { marginTop: insets.top }]} contentFit="cover" transition={150} />
        <View style={styles.body}>
          <Text style={styles.name}>{game.name}</Text>
          <PriceLine game={game} price={prices.prices[String(game.appid)]} currency={prices.currency} size="lg" />
          <Pressable
            style={[styles.cartButton, inCart && styles.cartButtonOn]}
            onPress={() => cart.add(game, prices.prices[String(game.appid)], prices.currency)}
            disabled={inCart}
            accessibilityRole="button"
            accessibilityLabel={inCart ? copy.inCart : copy.addToCart}
            accessibilityState={{ disabled: inCart }}
          >
            <Ionicons name={inCart ? 'checkmark' : 'cart-outline'} size={22} color={inCart ? '#fff' : '#000'} />
            <Text style={[styles.cartText, inCart && styles.cartTextOn]}>{inCart ? copy.inCart : copy.addToCart}</Text>
          </Pressable>
          <Pressable
            style={[styles.saveButton, saved && styles.saveButtonOn]}
            onPress={() => toggleSave(game)}
            accessibilityRole="button"
            accessibilityLabel={saved ? copy.saved : copy.save}
            accessibilityState={{ selected: saved }}
          >
            <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={22} color={saved ? '#a4d007' : '#fff'} />
            <Text style={styles.saveText}>{saved ? copy.saved : copy.save}</Text>
          </Pressable>
          {game.releaseDateRaw !== '' && <Text style={styles.meta}>{game.releaseDateRaw}</Text>}
          {!game.comingSoon && <Text style={styles.meta}>{copy.reviews(game.reviewCount)}</Text>}
          <Tags items={game.genres} />
          <Tags items={game.categories} muted />
        </View>
      </ScrollView>
      {backButton}
    </View>
  );
}

function Tags({ items, muted = false }: { items: string[]; muted?: boolean }) {
  if (items.length === 0) return null;
  return (
    <View style={styles.tags}>
      {items.map((t) => <Text key={t} style={[styles.tag, muted && styles.tagMuted]}>{t}</Text>)}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000', padding: 24 },
  message: { color: '#fff', fontSize: 16, textAlign: 'center' },
  back: { position: 'absolute', left: 12, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)' },
  header: { width: '100%', aspectRatio: 460 / 215, backgroundColor: '#111' },
  body: { padding: 16, gap: 10 },
  name: { color: '#fff', fontSize: 24, fontWeight: '700' },
  cartButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 12, backgroundColor: '#a4d007', marginTop: 6 },
  cartButtonOn: { backgroundColor: 'rgba(255,255,255,0.18)' },
  cartText: { color: '#000', fontSize: 17, fontWeight: '700' },
  cartTextOn: { color: '#fff' },
  saveButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.18)' },
  saveButtonOn: { borderWidth: 1, borderColor: '#a4d007' },
  saveText: { color: '#fff', fontSize: 17, fontWeight: '700' },
  meta: { color: 'rgba(255,255,255,0.75)', fontSize: 14 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 },
  tag: { color: '#fff', fontSize: 13, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' },
  tagMuted: { color: 'rgba(255,255,255,0.8)', backgroundColor: 'rgba(255,255,255,0.08)' },
});
