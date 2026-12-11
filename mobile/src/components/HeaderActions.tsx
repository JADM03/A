import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useCopy } from '../settings/SettingsProvider';

interface Props {
  count: number;
  onSaved(): void;
  onCart(): void;
  onSettings(): void;
}

export function HeaderActions({ count, onSaved, onCart, onSettings }: Props) {
  const copy = useCopy();
  return (
    <View style={styles.row}>
      <Pressable style={styles.button} onPress={onSaved} accessibilityRole="button" accessibilityLabel={copy.savedTitle} hitSlop={6}>
        <Ionicons name="bookmark-outline" size={22} color="#fff" />
      </Pressable>
      <Pressable
        style={styles.button}
        onPress={onCart}
        accessibilityRole="button"
        accessibilityLabel={count > 0 ? `${copy.cart} (${count})` : copy.cart}
        hitSlop={6}
      >
        <Ionicons name="cart-outline" size={24} color="#fff" />
        {count > 0 && <View style={styles.badge}><Text style={styles.badgeText}>{count > 99 ? '99+' : String(count)}</Text></View>}
      </Pressable>
      <Pressable style={styles.button} onPress={onSettings} accessibilityRole="button" accessibilityLabel={copy.settings} hitSlop={6}>
        <Ionicons name="settings-outline" size={22} color="#fff" />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingRight: 12 },
  button: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center', backgroundColor: '#a4d007' },
  badgeText: { color: '#000', fontSize: 11, fontWeight: '700' },
});
