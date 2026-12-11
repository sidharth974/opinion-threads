import { useEffect, useState } from 'react';
import { Check } from 'lucide-react-native';
import { Animated, Easing, View } from 'react-native';

import { APressable, useBump, useSquish } from '@/components/ui/motion';

import { Text } from '@/components/ui/text';
import { percentages } from '@/lib/polls';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';

export type BarOption = { id: string; label: string; votes?: number };

/** Result bars (mockup "bar"): fill width = share, accent outline on the viewer's vote. */
export function PollBars({
  options,
  myVote,
  showResults,
  onSelect,
  disabled,
}: {
  options: BarOption[];
  myVote?: string | null;
  showResults: boolean;
  onSelect?: (id: string) => void;
  disabled?: boolean;
  /** @deprecated kept for callers; the viewer's vote is now shown by the filled check circle. */
  showYourVote?: boolean;
}) {
  const { colors } = useTheme();
  const pcts = showResults ? percentages(options.map((o) => o.votes ?? 0)) : options.map(() => 0);
  return (
    <View style={{ gap: 8 }}>
      {options.map((o, i) => (
        <BarRow
          key={o.id}
          option={o}
          pct={pcts[i]}
          tone={colors.stance[i % colors.stance.length]}
          first={i === 0}
          mine={o.id === myVote}
          showResults={showResults}
          disabled={disabled}
          onSelect={onSelect}
        />
      ))}
    </View>
  );
}

function BarRow({ option: o, pct, tone, first, mine, showResults, disabled, onSelect }: {
  option: BarOption; pct: number; tone: string; first: boolean; mine: boolean; showResults: boolean; disabled?: boolean; onSelect?: (id: string) => void;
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
        minHeight: 46,
        borderRadius: 14,
        backgroundColor: colors.surface2,
        overflow: 'hidden',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1.5,
        borderColor: mine ? colors.accent : 'transparent',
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
        }}
      />
      <View
        style={{
          width: 20,
          height: 20,
          borderRadius: 10,
          alignItems: 'center',
          justifyContent: 'center',
          borderWidth: mine ? 0 : 1.5,
          borderColor: colors.muted,
          backgroundColor: mine ? colors.accent : 'transparent',
        }}>
        {mine ? <Check size={13} strokeWidth={3} color="#101010" /> : null}
      </View>
      <Text size={13.5} weight={mine ? 'semibold' : 'regular'} lineHeight={18} style={{ flex: 1 }}>
        {o.label}
      </Text>
      {showResults ? (
        <Text size={13.5} weight="semibold">
          {pct}%
        </Text>
      ) : null}
    </APressable>
  );
}
