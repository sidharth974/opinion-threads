import { useState } from 'react';
import { TextInput, View } from 'react-native';

import { Button, Chip, Note } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { fonts } from '@/theme/tokens';
import { useTheme } from '@/theme/theme-provider';
import type { PollOption } from '@/types/db';

/** Steelman: write the strongest honest case for a side you did NOT pick. */
export function SteelmanSheet({ visible, onClose, options, myVote, busy, onSubmit }: {
  visible: boolean;
  onClose: () => void;
  options: PollOption[];
  myVote: string | null;
  busy?: boolean;
  onSubmit: (stance: string, content: string) => void;
}) {
  const { colors } = useTheme();
  const others = options.filter((o) => o.id !== myVote);
  const [stance, setStance] = useState<string | null>(null);
  const [text, setText] = useState('');
  const pick = stance && others.some((o) => o.id === stance) ? stance : (others[0]?.id ?? null);
  const ok = !!pick && text.trim().length >= 10;
  return (
    <Sheet visible={visible} onClose={onClose} title="Steelman">
      <View style={{ padding: 12, gap: 12 }}>
        <Note>Make the best honest case for a side you didn’t pick. Good steelmen earn respect, not points.</Note>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {others.map((o) => (
            <Chip key={o.id} label={o.label} selected={pick === o.id} onPress={() => setStance(o.id)} />
          ))}
        </View>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="The strongest reason someone would pick this side is…"
          placeholderTextColor={colors.muted}
          multiline
          maxLength={1000}
          style={{ minHeight: 110, textAlignVertical: 'top', borderRadius: 14, padding: 12, backgroundColor: colors.surface2, color: colors.text, fontFamily: fonts.regular, fontSize: 14 }}
        />
        <Text size={11} color="muted">
          {text.trim().length}/1000 · at least 10 characters
        </Text>
        <Button
          label="Post steelman"
          disabled={!ok || busy}
          onPress={() => {
            if (pick) onSubmit(pick, text.trim());
            setText('');
          }}
        />
      </View>
    </Sheet>
  );
}
