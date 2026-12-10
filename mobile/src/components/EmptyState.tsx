import { StyleSheet, Text, View } from 'react-native';
import { copy } from '../copy';

export function EmptyState() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>{copy.noMatches}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#000' },
  text: { color: '#fff', fontSize: 16, textAlign: 'center' },
});
