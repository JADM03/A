import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';
import { useCopy } from '../settings/SettingsProvider';

interface Props {
  inCart: boolean;
  onPress(): void;
}

export function CartButton({ inCart, onPress }: Props) {
  const copy = useCopy();
  return (
    <Pressable
      style={styles.button}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={inCart ? copy.removeFromCart : copy.addToCart}
      hitSlop={8}
    >
      <Ionicons name={inCart ? 'cart' : 'cart-outline'} size={26} color={inCart ? '#a4d007' : '#fff'} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.35)' },
});
