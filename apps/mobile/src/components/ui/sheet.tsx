import type { LucideIcon } from 'lucide-react-native';
import { useEffect, useState, type ReactNode } from 'react';
import { Animated, Easing, Keyboard, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { APressable } from '@/components/ui/motion';
import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';

export function Sheet({ visible, onClose, title, children }: {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // The modal sits above the app, not above the keyboard: close the keyboard so the sheet is never hidden behind it.
  const [mounted, setMounted] = useState(visible);
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (visible) {
      Keyboard.dismiss();
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMounted(true);
      // Rises with a little overshoot (follow-through) and settles.
      Animated.spring(t, { toValue: 1, friction: 8, tension: 90, useNativeDriver: true }).start();
    } else if (mounted) {
      Animated.timing(t, { toValue: 0, duration: 180, easing: Easing.in(Easing.cubic), useNativeDriver: true }).start(({ finished }) => {
        if (finished) setMounted(false);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  return (
    <Modal visible={mounted} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Animated.View style={{ flex: 1, opacity: t }}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
        <APressable
          onPress={() => {}}
          style={{
            transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [360, 0] }) }],
            backgroundColor: colors.surface,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderWidth: 1,
            borderColor: colors.border,
            paddingBottom: insets.bottom + 12,
            maxHeight: '80%',
          }}>
          <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, marginTop: 8 }} />
          {title ? (
            <Text size={14} weight="semibold" style={{ paddingHorizontal: 18, paddingTop: 14, paddingBottom: 4 }}>
              {title}
            </Text>
          ) : null}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 8 }}>
            {children}
          </ScrollView>
        </APressable>
      </Pressable>
      </Animated.View>
    </Modal>
  );
}

export function SheetAction({ label, icon: Icon, onPress, danger, selected, subtitle }: {
  label: string;
  icon?: LucideIcon;
  onPress: () => void;
  danger?: boolean;
  selected?: boolean;
  subtitle?: string;
}) {
  const { colors } = useTheme();
  const fg = danger ? colors.danger : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 13,
        paddingHorizontal: 12,
        borderRadius: 14,
        backgroundColor: pressed || selected ? colors.surface2 : 'transparent',
      })}>
      {Icon ? <Icon size={18} color={fg} strokeWidth={1.8} /> : null}
      <View style={{ flex: 1 }}>
        <Text size={14} style={{ color: fg }}>
          {label}
        </Text>
        {subtitle ? (
          <Text size={11} color="muted">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {selected ? <Text size={14} color="accentInk">✓</Text> : null}
    </Pressable>
  );
}
