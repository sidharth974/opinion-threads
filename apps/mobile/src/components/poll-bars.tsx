import { useEffect, useState } from 'react';
import { Animated, Easing, View } from 'react-native';

import { APressable, useBump, useSquish } from '@/components/ui/motion';

import { Text } from '@/components/ui/text';
import { percentages } from '@/lib/polls';
import { useTheme } from '@/theme/theme-provider';
import { radius, withAlpha } from '@/theme/tokens';

export type BarOption = { id: string; label: string; votes?: number };

/** Result bars (mockup "bar"): fill width = share, accent outline on the viewer's vote. */
export function PollBars({
  options,
  myVote,
  showResults,
  onSelect,
  disabled,
  showYourVote = true,
}: {
  options: BarOption[];
  myVote?: string | null;
  showResults: boolean;
  onSelect?: (id: string) => void;
  disabled?: boolean;
  showYourVote?: boolean;
}) {
  const { colors } = useTheme();
  const pcts = showResults ? percentages(options.map((o) => o.votes ?? 0)) : options.map(() => 0);
  return (
    <View style={{ gap: 6 }}>
      {options.map((o, i) => (
        <BarRow
          key={o.id}
          option={o}
          pct={pcts[i]}
          tone={colors.stance[i % colors.stance.length]}
          first={i === 0}
          mine={o.id === myVote}
          showResults={showResults}
          showYourVote={showYourVote}
          disabled={disabled}
          onSelect={onSelect}
        />
      ))}
    </View>
  );
}

function BarRow({ option: o, pct, tone, first, mine, showResults, showYourVote, disabled, onSelect }: {
  option: BarOption; pct: number; tone: string; first: boolean; mine: boolean; showResults: boolean; showYourVote: boolean; disabled?: boolean; onSelect?: (id: string) => void;
}) {
  const { colors } = useTheme();
  const sq = useSquish(0.97);
  const bump = useBump(mine);
  const [w] = useState(() => new Animated.Value(pct));
  useEffect(() => {
    // Slow in, slow out: bars glide to their new share instead of jumping.
    Animated.timing(w, { toValue: pct, duration: 650, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: false }).start();
  }, [pct, w]);
  return (
    <APressable
      accessibilityRole="button"
      accessibilityLabel={`${o.label}${showResults ? `, ${pct} percent` : ''}${mine ? ', your vote' : ''}`}
      accessibilityState={{ selected: mine, disabled: !!disabled }}
      disabled={disabled || !onSelect}
      onPress={() => onSelect?.(o.id)}
      onPressIn={sq.onPressIn}
      onPressOut={sq.onPressOut}
      style={{
        height: 34,
        borderRadius: radius.bar,
        backgroundColor: colors.surface2,
        overflow: 'hidden',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 12,
        borderWidth: mine ? 1.5 : 0,
        borderColor: colors.accent,
        opacity: disabled && !mine ? 0.7 : 1,
        transform: [{ scale: sq.scale }, { scaleX: bump.scaleX }, { scaleY: bump.scaleY }],
      }}>
      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: w.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }),
          backgroundColor: withAlpha(first ? '#D1FE17' : tone, first ? 0.28 : 0.3),
          borderRadius: radius.bar,
        }}
      />
      <Text size={12} numberOfLines={1} style={{ flex: 1 }}>
        {o.label}
        {mine ? ' ✓' : ''}
        {mine && showYourVote ? (
          <Text size={10} color="accentInk">
            {'  your vote'}
          </Text>
        ) : null}
      </Text>
      {showResults ? <Text size={12}>{pct}%</Text> : null}
    </APressable>
  );
}
