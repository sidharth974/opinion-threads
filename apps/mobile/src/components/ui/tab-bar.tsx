import { useTourTarget } from '@/providers/tour-provider';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import type { LucideIcon } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';

export type TabMeta = { label: string; icon: LucideIcon };

/** One tab: icon lifts and springs when selected, label fades in colour, glow dot sits under it. */
function TabItem({ id, focused, label, Icon, badge, onPress }: { id: string; focused: boolean; label: string; Icon: LucideIcon; badge: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const [t] = useState(() => new Animated.Value(focused ? 1 : 0));
  useEffect(() => {
    Animated.spring(t, { toValue: focused ? 1 : 0, useNativeDriver: true, friction: 6, tension: 140 }).start();
  }, [focused, t]);
  const tourRef = useTourTarget(id);
  const lift = t.interpolate({ inputRange: [0, 1], outputRange: [0, -3] });
  const scale = t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.18] });
  return (
    <Pressable
      ref={tourRef}
      collapsable={false}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      onPress={onPress}
      style={{ flex: 1, alignItems: 'center', paddingTop: 4, gap: 4 }}>
      <Animated.View style={{ transform: [{ translateY: lift }, { scale }] }}>
        <Icon size={22} strokeWidth={focused ? 2.2 : 1.7} color={focused ? colors.accentInk : colors.muted} />
        {badge ? <View style={{ position: 'absolute', top: -1, right: -4, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.danger }} /> : null}
      </Animated.View>
      <Text size={10.5} weight={focused ? 'semibold' : 'regular'} style={{ color: focused ? colors.text : colors.muted }}>
        {label}
      </Text>
    </Pressable>
  );
}

export function makeTabBar(meta: Record<string, TabMeta>) {
  return function AppTabBar({ state, emitter, navigateToTab, descriptors }: BottomTabBarProps) {
    const { colors } = useTheme();
    const insets = useSafeAreaInsets();
    const visible = state.routes.filter((r) => meta[r.name]);
    const slot = Math.max(0, visible.findIndex((r) => r.key === state.routes[state.index]?.key));
    const [width, setWidth] = useState(0);
    const [x] = useState(() => new Animated.Value(0));
    const cell = visible.length ? width / visible.length : 0;
    useEffect(() => {
      if (cell) Animated.spring(x, { toValue: slot * cell, useNativeDriver: true, friction: 8, tension: 120 }).start();
    }, [slot, cell, x]);

    return (
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width - 12)}
        style={{
          flexDirection: 'row',
          backgroundColor: colors.surface,
          borderTopWidth: 1,
          borderTopColor: colors.border,
          paddingTop: 10,
          paddingHorizontal: 6,
          paddingBottom: Math.max(insets.bottom, 10) + 2,
        }}>
        {/* Sliding indicator: a glowing capsule that glides to the active tab. */}
        {cell ? (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 6 + (cell - 28) / 2,
              width: 28,
              height: 3,
              borderBottomLeftRadius: 3,
              borderBottomRightRadius: 3,
              backgroundColor: colors.accent,
              shadowColor: colors.accent,
              shadowOpacity: 0.9,
              shadowRadius: 8,
              shadowOffset: { width: 0, height: 2 },
              transform: [{ translateX: x }],
            }}
          />
        ) : null}
        {cell ? (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 6 + (cell - 64) / 2,
              width: 64,
              height: 34,
              borderBottomLeftRadius: 32,
              borderBottomRightRadius: 32,
              backgroundColor: withAlpha(colors.accent, 0.1),
              transform: [{ translateX: x }],
            }}
          />
        ) : null}
        {visible.map((route) => {
          const m = meta[route.name];
          const focused = state.routes[state.index]?.key === route.key;
          return (
            <TabItem
              key={route.key}
              id={`tab-${route.name}`}
              focused={focused}
              label={m.label}
              Icon={m.icon}
              badge={!!descriptors[route.key].options.tabBarBadge}
              onPress={() => {
                const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!focused && !e.defaultPrevented) navigateToTab(route.key);
              }}
            />
          );
        })}
      </View>
    );
  };
}
