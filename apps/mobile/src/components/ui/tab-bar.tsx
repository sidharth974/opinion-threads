import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { LucideIcon } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';

export type TabMeta = { label: string; icon: LucideIcon };

export function makeTabBar(meta: Record<string, TabMeta>) {
  return function AppTabBar({ state, emitter, navigateToTab, descriptors }: BottomTabBarProps) {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    return (
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingTop: 8,
          paddingHorizontal: 6,
          paddingBottom: Math.max(insets.bottom, 10) + 4,
        }}>
        {state.routes.map((route, index) => {
          const m = meta[route.name];
          if (!m) return null;
          const focused = state.index === index;
          const Icon = m.icon;
          const badge = descriptors[route.key].options.tabBarBadge;
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityLabel={m.label}
              accessibilityState={{ selected: focused }}
              onPress={() => {
                const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !e.defaultPrevented) navigateToTab(route.key);
              }}
              style={{ flex: 1, alignItems: 'center', gap: 3 }}>
              <View
                style={{
                  width: 52,
                  height: 28,
                  borderRadius: 14,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: focused ? withAlpha('#D1FE17', 0.16) : 'transparent',
                }}>
                <Icon size={18} strokeWidth={1.8} color={focused ? colors.accentInk : colors.muted} />
                {badge ? (
                  <View
                    style={{
                      position: 'absolute',
                      top: 2,
                      right: 9,
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: colors.danger,
                    }}
                  />
                ) : null}
              </View>
              <Text size={10} style={{ color: focused ? colors.text : colors.muted }}>
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    );
  };
}
