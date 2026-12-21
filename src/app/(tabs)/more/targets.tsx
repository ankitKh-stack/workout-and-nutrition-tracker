import { KeyboardAwareScroll } from '@/components/KeyboardAwareScroll';
import { TargetsCard } from '@/components/TargetsCard';
import { useTheme } from '@/theme/settings';

// Daily targets (SPEC.md 3.10), opened from More and from "Set targets" on Nutrition.
export default function TargetsScreen() {
  const { styles } = useTheme();
  return (
    <KeyboardAwareScroll style={styles.screen} contentContainerStyle={styles.content}>
      <TargetsCard />
    </KeyboardAwareScroll>
  );
}
