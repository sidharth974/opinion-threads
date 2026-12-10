import { Flame } from 'lucide-react-native';
import { View } from 'react-native';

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

/** Feed banner: tells the member a streak is going on (or how to start one) and why it matters. */
export function StreakBanner() {
  const { colors } = useTheme();
  const s = useMyStreak().data;
  if (!s) return null;

  let title: string;
  let sub: string;
  if (s.streak === 0) {
    title = 'Start a streak today';
    sub = 'Vote or comment once a day. 3 days in a row makes you eligible for the weekly Spotlight.';
  } else if (!s.active_today) {
    title = `${s.streak}-day streak, keep it alive`;
    sub = 'Vote or comment on a prompt today before it resets.';
  } else if (s.streak < 3) {
    title = `${s.streak}-day streak`;
    sub = `${3 - s.streak} more day${3 - s.streak === 1 ? '' : 's'} to become Spotlight eligible. Come back tomorrow.`;
  } else {
    title = `${s.streak}-day streak, you're on fire`;
    sub = 'You are Spotlight eligible. Keep participating to climb this week\'s ranking.';
  }
  const hot = s.streak > 0 && s.active_today;

  return (
    <View
      accessibilityRole="summary"
      accessibilityLabel={title}
      style={{
        marginBottom: 12,
        padding: 14,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: withAlpha(colors.accent, hot ? 0.5 : 0.3),
        backgroundColor: withAlpha(colors.accent, hot ? 0.12 : 0.06),
        gap: 12,
      }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: hot ? colors.accent : colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <Flame size={20} color={hot ? colors.onAccent : colors.accentInk} fill={hot ? colors.onAccent : 'transparent'} />
        </View>
        <View style={{ flex: 1 }}>
          <Text size={14} weight="semibold">
            {title}
          </Text>
          <Text size={12} color="muted" lineHeight={17}>
            {sub}
          </Text>
        </View>
      </View>
      {s.streak > 0 ? <StreakDots days={s.days} /> : null}
    </View>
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
