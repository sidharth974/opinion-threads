import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { type ReactNode } from 'react';
import { APressable, useSquish } from '@/components/ui/motion';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { Text } from '@/components/ui/text';
import { avatarSvg } from '@/lib/avatar';
import { isAnimatedStyle, parseAvatar } from '@/lib/avatar-code';
import { MovingAvatar } from '@/components/moving-avatar';
import { SvgXml } from 'react-native-svg';
import { useTheme } from '@/theme/theme-provider';
import { radius, withAlpha } from '@/theme/tokens';

export function Card({ style, children, bleed, ...rest }: { style?: StyleProp<ViewStyle>; children: ReactNode; /** Full width, edge to edge (cancels the screen's side padding). */ bleed?: boolean } & Omit<PressableProps, 'style' | 'children'>) {
  const { colors } = useTheme();
  const s = [styles.card, { backgroundColor: colors.surface, borderColor: 'transparent' }, bleed ? { marginHorizontal: -14, borderRadius: 0, paddingHorizontal: 16 } : null, style];
  if (rest.onPress) {
    return (
      <Pressable accessibilityRole="button" {...rest} style={s}>
        {children}
      </Pressable>
    );
  }
  return <View style={s}>{children}</View>;
}

export function Chip({
  label,
  selected,
  onPress,
  color,
  disabled,
  trailing,
  style,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  color?: 'accentInk';
  disabled?: boolean;
  trailing?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const sq = useSquish(0.92);
  const content = (
    <>
      <Text size={12} weight={selected ? 'semibold' : 'regular'} color={selected ? 'onAccent' : color ?? 'text'}>
        {label}
      </Text>
      {trailing}
    </>
  );
  const s = [
    styles.chip,
    {
      backgroundColor: selected ? colors.accent : colors.surface2,
      borderColor: 'transparent',
      opacity: disabled ? 0.5 : 1,
    },
    style,
  ];
  if (!onPress) return <View style={s}>{content}</View>;
  return (
    <APressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected, disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      onPressIn={sq.onPressIn}
      onPressOut={sq.onPressOut}
      style={[s, { transform: [{ scale: sq.scale }] }]}>
      {content}
    </APressable>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  loading,
  disabled,
  icon: Icon,
  danger,
  compact,
  style,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'outline';
  loading?: boolean;
  disabled?: boolean;
  icon?: LucideIcon;
  danger?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const primary = variant === 'primary';
  const fg = primary ? colors.onAccent : danger ? colors.danger : colors.text;
  const dim = disabled || loading;
  const sq = useSquish(0.95);
  return (
    <APressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!dim, busy: !!loading }}
      disabled={dim}
      onPress={onPress}
      onPressIn={sq.onPressIn}
      onPressOut={sq.onPressOut}
      style={[
        styles.btn,
        compact && { padding: 9 },
        primary
          ? { backgroundColor: colors.accent }
          : { backgroundColor: colors.surface2, borderColor: 'transparent', borderWidth: 1 },
        { opacity: dim ? 0.5 : 1, transform: [{ scale: sq.scale }] },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          {Icon ? <Icon size={compact ? 14 : 16} color={fg} strokeWidth={1.8} /> : null}
          <Text size={compact ? 12 : 14} weight="semibold" style={{ color: fg }}>
            {label}
          </Text>
        </>
      )}
    </APressable>
  );
}

/**
 * Animated avatar: an animated emoji on a soft colour. Members pick their own; everyone else gets a
 * deterministic one from their handle, so anonymous commenters are animated too without revealing anything.
 */
export function Avatar({ seed, size = 30, emoji, color, animate }: { seed: string; size?: number; emoji?: string | null; color?: string | null; animate?: boolean }) {
  // Old emoji avatars are no longer shown: everyone gets a DiceBear avatar (seeded by handle until they pick one).
  const a = parseAvatar(emoji) ?? { style: 'lo' as const, seed };
  // Animated styles move only where a screen opts in (a few large avatars); everywhere else they stay still.
  if (animate && isAnimatedStyle(a.style)) {
    return <MovingAvatar size={size} staticXml={avatarSvg(a.style, a.seed, color)} animatedXml={avatarSvg(a.style, a.seed, color, true)} />;
  }
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }}>
      <SvgXml xml={avatarSvg(a.style, a.seed, color)} width={size} height={size} />
    </View>
  );
}

export function Switch({
  value,
  onValueChange,
  disabled,
  accessibilityLabel,
}: {
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      hitSlop={8}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onValueChange(!value);
      }}
      style={[
        styles.sw,
        value
          ? { backgroundColor: colors.accent }
          : { backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border },
        disabled && { opacity: 0.5 },
      ]}>
      <View
        style={[
          styles.knob,
          value
            ? { right: 3, backgroundColor: colors.onAccent }
            : { left: 3, backgroundColor: colors.muted },
          value ? null : { top: 2 },
        ]}
      />
    </Pressable>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.seg, { backgroundColor: colors.surface2, borderColor: colors.border }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segItem, on && { backgroundColor: colors.accent }]}>
            <Text size={12} weight={on ? 'semibold' : 'regular'} style={{ color: on ? colors.onAccent : colors.muted }}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Badge({ label, tone }: { label: string; tone: 'sch' | 'pub' | 'ban' | 'own' | 'warn' }) {
  const { colors } = useTheme();
  const fg = { sch: colors.stance[1], pub: colors.ok, ban: colors.danger, own: colors.accentInk, warn: colors.stance[2] }[tone];
  return (
    <View style={[styles.badge, { backgroundColor: withAlpha(fg, 0.15) }]}>
      <Text size={10} style={{ color: fg }}>
        {label}
      </Text>
    </View>
  );
}

/** Rounded surface input row used across forms ("field" in the mockup). */
export function Field({ label, children, icon, onPress, style }: {
  label?: string;
  children: ReactNode;
  icon?: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const inner = (
    <>
      {icon}
      <View style={{ flex: 1 }}>
        {label ? (
          <Text size={10} color="muted" style={{ marginBottom: 2 }}>
            {label}
          </Text>
        ) : null}
        {children}
      </View>
    </>
  );
  const s = [
    styles.field,
    { backgroundColor: colors.surface, borderColor: colors.border },
    icon ? { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10 } : null,
    style,
  ];
  if (onPress) {
    return (
      <Pressable accessibilityRole="button" onPress={onPress} style={s}>
        {inner}
      </Pressable>
    );
  }
  return <View style={s}>{inner}</View>;
}

export function Note({ children, style, align }: { children: ReactNode; style?: StyleProp<ViewStyle>; align?: 'center' | 'right' }) {
  return (
    <View style={style}>
      <Text size={11} color="muted" lineHeight={15} style={align ? { textAlign: align } : undefined}>
        {children}
      </Text>
    </View>
  );
}

export function EmptyState({ title, message, action }: { title: string; message?: string; action?: ReactNode }) {
  return (
    <View style={{ alignItems: 'center', padding: 32, gap: 6 }}>
      <Text size={15} weight="semibold" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {message ? (
        <Text size={12.5} color="muted" style={{ textAlign: 'center' }} lineHeight={18}>
          {message}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: 10 }}>{action}</View> : null}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <EmptyState
      title="Something went wrong"
      message={message}
      action={onRetry ? <Button label="Try again" variant="outline" compact onPress={onRetry} style={{ paddingHorizontal: 18 }} /> : undefined}
    />
  );
}

export function Loading() {
  const { colors } = useTheme();
  return (
    <View style={{ padding: 32, alignItems: 'center' }}>
      <ActivityIndicator color={colors.accentInk} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: radius.card, padding: 14 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingVertical: 7,
    paddingHorizontal: 13,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: radius.pill,
    padding: 13,
  },
  sw: { width: 42, height: 24, borderRadius: 12, justifyContent: 'center' },
  knob: { position: 'absolute', top: 3, width: 18, height: 18, borderRadius: 9 },
  seg: { flexDirection: 'row', borderWidth: 1, borderRadius: radius.pill, padding: 3 },
  segItem: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: radius.pill },
  badge: { paddingVertical: 3, paddingHorizontal: 8, borderRadius: radius.pill },
  field: { borderWidth: 1, borderRadius: radius.field, paddingVertical: 9, paddingHorizontal: 13 },
});
