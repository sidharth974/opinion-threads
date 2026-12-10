import { Pressable, View } from 'react-native';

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
      {options.map((o, i) => {
        const mine = o.id === myVote;
        const tone = colors.stance[i % colors.stance.length];
        return (
          <Pressable
            key={o.id}
            accessibilityRole="button"
            accessibilityLabel={`${o.label}${showResults ? `, ${pcts[i]} percent` : ''}${mine ? ', your vote' : ''}`}
            accessibilityState={{ selected: mine, disabled: !!disabled }}
            disabled={disabled || !onSelect}
            onPress={() => onSelect?.(o.id)}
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
            }}>
            <View
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                bottom: 0,
                width: `${pcts[i]}%`,
                backgroundColor: withAlpha(i === 0 ? '#D1FE17' : tone, i === 0 ? 0.28 : 0.3),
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
            {showResults ? <Text size={12}>{pcts[i]}%</Text> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
