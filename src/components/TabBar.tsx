import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, Text, View } from 'react-native';

import type { IconName } from '@/components/ui';
import { fonts } from '@/theme/palette';
import { useTheme } from '@/theme/settings';

const ICONS: Record<string, { on: IconName; off: IconName }> = {
  workouts: { on: 'barbell', off: 'barbell-outline' },
  calendar: { on: 'calendar-clear', off: 'calendar-clear-outline' },
  nutrition: { on: 'nutrition', off: 'nutrition-outline' },
  more: { on: 'ellipsis-horizontal', off: 'ellipsis-horizontal' },
};

/**
 * The full-width bar at the bottom of the tabs, with an icon and a name for
 * each. It keeps its own space under the screen, so no screen has to pad its
 * content around it.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { colors } = useTheme();
  return (
    // The page colour shows behind the rounded corners.
    <View style={{ backgroundColor: colors.background }}>
      <View
        role="tablist"
        style={{
          flexDirection: 'row',
          paddingHorizontal: 8,
          // The mockup's 82-point bar; taller only when the phone's own navigation needs more room.
          paddingBottom: Math.max(insets.bottom + 4, 18),
          borderTopLeftRadius: 30,
          borderTopRightRadius: 30,
          backgroundColor: colors.surface,
        }}
      >
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          const label = descriptors[route.key].options.title ?? route.name;
          const color = focused ? colors.action : colors.muted;
          return (
            <Pressable
              key={route.key}
              role="tab"
              aria-label={label}
              aria-selected={focused}
              onPress={() => {
                // Pressing the current tab still emits, so its stack goes back to its first screen.
                const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !event.defaultPrevented) navigateToTab(route.key);
              }}
              style={{ flex: 1, alignItems: 'center', gap: 4, paddingTop: 12, paddingBottom: 8 }}
            >
              <Ionicons name={ICONS[route.name][focused ? 'on' : 'off']} size={23} color={color} />
              <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.medium, fontSize: 12, color }}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
