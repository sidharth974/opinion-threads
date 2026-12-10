import { Target } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';
import type { PollOption } from '@/types/db';

/** Before voting: guess which option will win. Revealed after the prompt closes (stats and the Oracle badge). */
export function PredictRow({ options, picked, onPick, busy }: { options: PollOption[]; picked: string | null; onPick: (id: string) => void; busy?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 8, padding: 12, borderRadius: 16, backgroundColor: withAlpha(colors.accent, 0.1) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Target size={15} strokeWidth={1.9} color={colors.accentInk} />
        <Text size={12.5} weight="semibold" style={{ flex: 1 }}>
          Predict the winner (optional)
        </Text>
        <Text size={10.5} color="muted">
          before you vote
        </Text>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {options.map((o) => {
          const on = picked === o.id;
          return (
            <Pressable
              key={o.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              disabled={busy}
              onPress={() => onPick(o.id)}
              style={{ paddingVertical: 6, paddingHorizontal: 12, borderRadius: 999, backgroundColor: on ? colors.accent : colors.surface2 }}>
              <Text size={12} weight={on ? 'semibold' : 'regular'} style={{ color: on ? colors.onAccent : colors.text }}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
