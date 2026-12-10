import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useMyStats } from '@/lib/api/community';
import { badgesOf, levelOf, xpOf } from '@/lib/progress';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';

/** Level, XP bar, headline stats and badges. */
export function StatsCard() {
  const { colors } = useTheme();
  const q = useMyStats();
  const s = q.data;
  if (!s) return null;
  const lv = levelOf(xpOf(s));
  const badges = badgesOf(s);
  const earned = badges.filter((b) => b.earned).length;
  const acc = s.predictions ? Math.round((s.predictions_correct / s.predictions) * 100) : null;
  const stat = (v: string | number, label: string) => (
    <View style={{ flex: 1, backgroundColor: colors.surface2, borderRadius: 12, paddingVertical: 8, alignItems: 'center' }}>
      <Text size={16} weight="semibold">
        {v}
      </Text>
      <Text size={10} color="muted">
        {label}
      </Text>
    </View>
  );
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Text size={18} weight="bold" style={{ color: colors.onAccent }}>
            {lv.index}
          </Text>
        </View>
        <View style={{ flex: 1, gap: 5 }}>
          <Text size={14} weight="semibold">
            {lv.name}
          </Text>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surface2, overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(lv.pct * 100)}%`, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
          </View>
          <Text size={10.5} color="muted">
            {lv.to ? `${lv.xp} / ${lv.to} XP to ${lv.nextName}` : `${lv.xp} XP · top level`}
          </Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {stat(s.votes, 'Votes')}
        {stat(s.comments, 'Comments')}
        {stat(s.minds_changed, 'Minds changed')}
        {stat(acc === null ? '–' : `${acc}%`, 'Predictions')}
      </View>
      <Text size={12} weight="semibold" color="muted">
        Badges · {earned}/{badges.length}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {badges.map((b) => (
          <View
            key={b.id}
            accessibilityLabel={`${b.title}. ${b.hint}${b.earned ? '. Earned' : ''}`}
            style={{ width: '23%', alignItems: 'center', gap: 3, paddingVertical: 8, borderRadius: 14, backgroundColor: b.earned ? withAlpha(colors.accent, 0.18) : colors.surface2, opacity: b.earned ? 1 : 0.5 }}>
            <Text size={22}>{b.earned ? b.emoji : '🔒'}</Text>
            <Text size={9.5} weight="medium" numberOfLines={1} style={{ textAlign: 'center' }}>
              {b.title}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
