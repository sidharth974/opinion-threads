import { Flame } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';

import { Sheet } from '@/components/ui/sheet';

import { Text } from '@/components/ui/text';
import { useMyStreak } from '@/lib/api/streak';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

/** Seven small dots for the last 7 UTC days, today last. */
export function StreakDots({ days }: { days: boolean[] }) {
  const { colors } = useTheme();
  const todayDow = new Date().getUTCDay();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 6 }}>
      {days.map((on, i) => {
        const dow = (todayDow - (days.length - 1 - i) + 14) % 7;
        const today = i === days.length - 1;
        return (
          <View key={i} style={{ alignItems: 'center', gap: 4, flex: 1 }}>
            <View
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: on ? colors.accent : 'transparent',
                borderWidth: on ? 0 : 1.5,
                borderColor: today ? colors.accent : colors.border,
              }}>
              {on ? <Flame size={14} color={colors.onAccent} fill={colors.onAccent} /> : null}
            </View>
            <Text size={10} color={today ? 'text' : 'muted'}>
              {WEEKDAYS[dow]}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Compact app-bar flame with the streak count; pulses while today's activity is still missing. Tap for details. */
export function StreakButton() {
  const { colors } = useTheme();
  const s = useMyStreak().data;
  const [open, setOpen] = useState(false);
  const [pulse] = useState(() => new Animated.Value(0));
  const urgent = !!s && s.streak > 0 && !s.active_today;
  const hot = !!s && s.active_today;
  useEffect(() => {
    if (!urgent && !hot) {
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: urgent ? 700 : 1400, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: urgent ? 700 : 1400, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [urgent, hot, pulse]);
  if (!s) return null;
  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, urgent ? 1.2 : 1.1] });

  let title: string;
  let sub: string;
  if (s.streak === 0) {
    title = 'Start a streak today';
    sub = 'Vote or comment once a day. 3 days in a row makes you eligible for the weekly Spotlight.';
  } else if (!s.active_today) {
    title = `${s.streak}-day streak at risk`;
    sub = 'Vote or comment on a prompt today before it resets.';
  } else if (s.streak < 3) {
    title = `${s.streak}-day streak`;
    sub = `${3 - s.streak} more day${3 - s.streak === 1 ? '' : 's'} to become Spotlight eligible. Come back tomorrow.`;
  } else {
    title = `${s.streak}-day streak`;
    sub = "You are Spotlight eligible. Keep participating to climb this week's ranking.";
  }
  return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={`${title}. Tap for details`} onPress={() => setOpen(true)} hitSlop={8}>
        <Animated.View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
            paddingVertical: 5,
            paddingHorizontal: 9,
            borderRadius: 999,
            backgroundColor: hot ? colors.accent : withAlpha(urgent ? colors.danger : colors.muted, 0.16),
            transform: [{ scale }],
          }}>
          <Flame size={14} strokeWidth={2.2} color={hot ? colors.onAccent : urgent ? colors.danger : colors.muted} fill={hot ? colors.onAccent : 'transparent'} />
          <Text size={12} weight="bold" style={{ color: hot ? colors.onAccent : urgent ? colors.danger : colors.muted }}>
            {s.streak}
          </Text>
        </Animated.View>
      </Pressable>
      <Sheet visible={open} onClose={() => setOpen(false)} title={title}>
        <View style={{ paddingHorizontal: 10, paddingBottom: 8, gap: 14 }}>
          <Text size={13} color="muted" lineHeight={18}>
            {sub}
          </Text>
          <StreakDots days={s.days} />
          <Text size={11.5} color="muted">
            Best {s.longest} days · Week score {s.week_score}
          </Text>
        </View>
      </Sheet>
    </>
  );
}

/** Profile card with the full streak stats. */
export function StreakCard() {
  const { colors } = useTheme();
  const s = useMyStreak().data;
  if (!s) return null;
  const stat = (label: string, value: number) => (
    <View style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 12, backgroundColor: colors.surface2 }}>
      <Text size={18} weight="bold">
        {value}
      </Text>
      <Text size={10.5} color="muted">
        {label}
      </Text>
    </View>
  );
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Flame size={18} color={colors.accentInk} />
        <Text size={14} weight="semibold" style={{ flex: 1 }}>
          Activity streak
        </Text>
        <Text size={11.5} color="muted">
          {s.active_today ? 'Done for today' : 'Not yet today'}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {stat('Current', s.streak)}
        {stat('Best', s.longest)}
        {stat('Week score', s.week_score)}
      </View>
      <StreakDots days={s.days} />
    </View>
  );
}
