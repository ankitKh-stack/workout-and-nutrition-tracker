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
 * The floating pill at the bottom of the tabs. The current tab is an inverted
 * pill with its name; the others are icons. It keeps its own space under the
 * screen, so no screen has to pad its content around it.
 */
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { colors } = useTheme();
  return (
    <View style={{ backgroundColor: colors.background, paddingTop: 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 12 }}>
      <View
        role="tablist"
        style={{
          flexDirection: 'row',
          gap: 4,
          padding: 6,
          borderRadius: 999,
          backgroundColor: colors.surface,
          // The one shadow in the app: it lifts the bar off the page.
          boxShadow: '0 4px 16px rgba(0, 0, 0, 0.1)',
        }}
      >
        {state.routes.map((route, i) => {
          const focused = state.index === i;
          const label = descriptors[route.key].options.title ?? route.name;
          const color = focused ? colors.onPrimary : colors.muted;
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
              style={{
                flexGrow: focused ? 0 : 1,
                minWidth: 48,
                height: 50,
                paddingHorizontal: focused ? 18 : 0,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                borderRadius: 999,
                backgroundColor: focused ? colors.primary : 'transparent',
              }}
            >
              <Ionicons name={ICONS[route.name][focused ? 'on' : 'off']} size={22} color={color} />
              {focused ? (
                <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.semibold, fontSize: 14, color }}>
                  {label}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
