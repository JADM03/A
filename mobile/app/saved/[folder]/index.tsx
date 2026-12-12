import { Ionicons } from '@expo/vector-icons';
import type { CatalogGame } from '@shared/catalog';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionMenu, type MenuSpec } from '../../../src/components/ActionMenu';
import { PriceLine } from '../../../src/components/GameOverlay';
import { TextPrompt } from '../../../src/components/TextPrompt';
import { useCatalog } from '../../../src/data/CatalogDataProvider';
import { useSaved } from '../../../src/saved/SavedProvider';
import { INTERESTED } from '../../../src/saved/saved';
import { useFolderGames } from '../../../src/saved/useFolderGames';
import { useGameMenu } from '../../../src/saved/useGameMenu';
import { useCopy } from '../../../src/settings/SettingsProvider';

export default function SavedFolder() {
  const { folder = 'all' } = useLocalSearchParams<{ folder: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const copy = useCopy();
  const saved = useSaved();
  const catalog = useCatalog();
  const [renaming, setRenaming] = useState(false);
  const [menu, setMenu] = useState<MenuSpec | null>(null);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const data = catalog.status === 'ready' ? catalog.data : null;
  const gamesById = new Map<number, CatalogGame>((data?.catalog.games ?? []).map((g) => [g.appid, g]));
  const meta = folder === 'all' ? null : saved.state.folders[folder];
  const system = folder === INTERESTED || !!meta?.system;
  const title = folder === 'all' ? copy.allSaved : system ? copy.interestedFolder : meta && !meta.deleted ? meta.name : '';
  const items = useFolderGames(folder);
  const { openGameMenu, menuElement } = useGameMenu(folder);
  // The folder was deleted (here, or by a sync from another device): leave instead of showing an empty, nameless screen.
  const gone = meta?.deleted === true && !system;
  useEffect(() => {
    if (gone) goBack();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gone]);

  const confirm = (message: string, label: string, action: () => void) =>
    setMenu({ title, message, actions: [{ label, destructive: true, onPress: action }] });

  const openFolderMenu = () => {
    if (system) {
      setMenu({ title, actions: [{ label: copy.emptyFolder, onPress: () => confirm(copy.confirmEmptyFolder, copy.emptyFolder, () => saved.emptyFolder(folder)) }] });
    } else {
      setMenu({
        title,
        actions: [
          { label: copy.rename, onPress: () => setRenaming(true) },
          {
            label: copy.deleteFolder,
            destructive: true,
            onPress: () => confirm(copy.confirmDeleteFolder, copy.deleteFolder, () => saved.deleteFolder(folder)),
          },
        ],
      });
    }
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.header}>
        <Pressable style={styles.iconButton} onPress={goBack} accessibilityRole="button" accessibilityLabel={copy.back} hitSlop={8}>
          <Ionicons name="chevron-back" size={24} color="#fff" />
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>{title}</Text>
        {folder !== 'all' && (
          <Pressable style={styles.iconButton} onPress={openFolderMenu} accessibilityRole="button" accessibilityLabel={copy.folderMenu} hitSlop={8}>
            <Ionicons name="ellipsis-horizontal" size={22} color="#fff" />
          </Pressable>
        )}
      </View>

      {items.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyTitle}>{folder === 'all' ? copy.savedEmptyHint : copy.folderEmpty}</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          numColumns={2}
          keyExtractor={(g) => String(g.appid)}
          contentContainerStyle={[styles.grid, { paddingBottom: insets.bottom + 16 }]}
          columnWrapperStyle={styles.columns}
          renderItem={({ item }) => {
            const game = gamesById.get(item.appid);
            const price = game && data ? data.prices.prices[String(item.appid)] : undefined;
            return (
              <Pressable
                style={styles.tile}
                onPress={() => router.push(`/saved/${folder}/${item.appid}`)}
                onLongPress={() => openGameMenu(item)}
                accessibilityRole="button"
              >
                <Image source={{ uri: game?.headerImage ?? item.headerImage }} style={styles.cover} contentFit="cover" />
                <Text style={styles.name} numberOfLines={2}>{game?.name ?? item.name}</Text>
                {game && data && <PriceLine game={game} price={price} currency={data.prices.currency} />}
              </Pressable>
            );
          }}
        />
      )}
      <ActionMenu menu={menu} onClose={() => setMenu(null)} />
      {menuElement}
      <TextPrompt
        visible={renaming}
        title={copy.rename}
        initial={title}
        onSubmit={(name) => { if (saved.renameFolder(folder, name)) setRenaming(false); }}
        onCancel={() => setRenaming(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  title: { flex: 1, color: '#fff', fontSize: 22, fontWeight: '700' },
  iconButton: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.1)' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyTitle: { color: 'rgba(255,255,255,0.8)', fontSize: 16, textAlign: 'center' },
  grid: { paddingHorizontal: 12, gap: 12 },
  columns: { gap: 12 },
  tile: { flex: 1, maxWidth: '50%', gap: 4 },
  cover: { width: '100%', aspectRatio: 460 / 215, borderRadius: 8, backgroundColor: '#111' },
  name: { color: '#fff', fontSize: 14, fontWeight: '600' },
});
