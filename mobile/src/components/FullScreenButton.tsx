import { Ionicons } from '@expo/vector-icons';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { useCopy } from '../settings/SettingsProvider';

interface Props {
  onPress(): void;
  style?: StyleProp<ViewStyle>;
  size?: number;
}

/** Enters full screen on the player it sits next to; shared by the feed overlay and the details page. */
export function FullScreenButton({ onPress, style, size = 24 }: Props) {
  const copy = useCopy();
  return (
    <Pressable style={style} onPress={onPress} accessibilityRole="button" accessibilityLabel={copy.fullScreen} hitSlop={8}>
      <Ionicons name="expand" size={size} color="#fff" />
    </Pressable>
  );
}
