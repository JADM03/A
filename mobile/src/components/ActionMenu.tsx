import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useCopy } from '../settings/SettingsProvider';

export interface MenuAction { label: string; onPress(): void; destructive?: boolean; checked?: boolean }
export interface MenuSpec { title: string; message?: string; actions: MenuAction[] }

/** Small dialog with a list of actions and a Cancel row; the same on every platform (Alert.alert does nothing on web). */
export function ActionMenu({ menu, onClose }: { menu: MenuSpec | null; onClose(): void }) {
  const copy = useCopy();
  return (
    <Modal visible={menu !== null} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={copy.close}>
        {menu && (
          <Pressable style={styles.dialog} onPress={() => {}}>
            <Text style={styles.title} numberOfLines={2}>{menu.title}</Text>
            {menu.message !== undefined && <Text style={styles.message}>{menu.message}</Text>}
            {menu.actions.map((a) => (
              <Pressable key={a.label} style={styles.row} onPress={() => { onClose(); a.onPress(); }} accessibilityRole="button" accessibilityLabel={a.label} accessibilityState={a.checked === undefined ? undefined : { checked: a.checked }}>
                <Text style={[styles.rowText, a.destructive && styles.destructive, a.checked && styles.checked]}>{a.checked ? `✓ ${a.label}` : a.label}</Text>
              </Pressable>
            ))}
            <Pressable style={styles.row} onPress={onClose} accessibilityRole="button">
              <Text style={styles.rowText}>{copy.cancel}</Text>
            </Pressable>
          </Pressable>
        )}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)', padding: 24 },
  dialog: { width: '100%', maxWidth: 360, gap: 4, padding: 16, borderRadius: 16, backgroundColor: '#1a1a1a' },
  title: { color: '#fff', fontSize: 18, fontWeight: '700' },
  message: { color: 'rgba(255,255,255,0.7)', fontSize: 14, marginTop: 4 },
  row: { paddingVertical: 12 },
  rowText: { color: '#fff', fontSize: 16 },
  checked: { fontWeight: '700' },
  destructive: { color: '#ff5a5f' },
});
