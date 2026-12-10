import { Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { filterKey, type FeedFilter } from '../feed/filters';
import { useCopy } from '../settings/SettingsProvider';

interface Props {
  chips: FeedFilter[];
  selected: FeedFilter;
  onSelect(f: FeedFilter): void;
}

/** Horizontal row of filter chips; the selected one is highlighted. */
export function FilterBar({ chips, selected, onSelect }: Props) {
  const copy = useCopy();
  const labelFor = (f: FeedFilter) => (f.kind === 'genre' ? f.genre : copy.chips[f.kind]);
  const selectedKey = filterKey(selected);
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} keyboardShouldPersistTaps="handled">
      {chips.map((chip) => {
        const key = filterKey(chip);
        const on = key === selectedKey;
        return (
          <Pressable
            key={key}
            onPress={() => onSelect(chip)}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            style={[styles.chip, on && styles.chipOn]}
          >
            <Text style={[styles.label, on && styles.labelOn]}>{labelFor(chip)}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: { paddingHorizontal: 12, paddingVertical: 8, gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
  chipOn: { backgroundColor: '#fff', borderColor: '#fff' },
  label: { color: '#fff', fontSize: 14, fontWeight: '600' },
  labelOn: { color: '#000' },
});
