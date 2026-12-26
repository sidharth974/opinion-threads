import { useRouter } from 'expo-router';
import { Star } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Button, Chip, Note } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { type FeedbackKind, useSubmitFeedback } from '@/lib/api/feedback';
import { errorMessage } from '@/lib/errors';
import { useTheme } from '@/theme/theme-provider';
import { fonts } from '@/theme/tokens';

const KINDS: { id: FeedbackKind; label: string }[] = [
  { id: 'idea', label: '💡 Idea' },
  { id: 'bug', label: '🐞 Problem' },
  { id: 'praise', label: '❤️ Love it' },
  { id: 'other', label: 'Other' },
];

/** Members tell the owner what they think of the app. */
export default function FeedbackScreen() {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const send = useSubmitFeedback();
  const [kind, setKind] = useState<FeedbackKind>('idea');
  const [rating, setRating] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [done, setDone] = useState(false);
  const ok = text.trim().length >= 5;

  if (done) {
    return (
      <Screen>
        <AppBar title="Feedback" back />
        <Body>
          <View style={{ alignItems: 'center', gap: 10, paddingVertical: 40 }}>
            <Text size={44}>🙌</Text>
            <Text size={18} weight="semibold">
              Thank you!
            </Text>
            <Text size={13.5} color="muted" style={{ textAlign: 'center' }}>
              Your feedback went straight to the app owner. Every message gets read.
            </Text>
            <Button label="Done" onPress={() => router.back()} style={{ marginTop: 12, alignSelf: 'stretch' }} />
          </View>
        </Body>
      </Screen>
    );
  }

  return (
    <Screen>
      <AppBar title="Send feedback" back />
      <Body>
        <Note>Tell us what to improve, what broke, or what you love. It is sent to the app owner together with your account name, so they can reply.</Note>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {KINDS.map((k) => (
            <Chip key={k.id} label={k.label} selected={kind === k.id} onPress={() => setKind(k.id)} />
          ))}
        </View>
        <View style={{ gap: 6 }}>
          <Text size={13} weight="semibold">
            How is the app so far? (optional)
          </Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} star${n === 1 ? '' : 's'}`} hitSlop={6} onPress={() => setRating(rating === n ? null : n)}>
                <Star size={30} strokeWidth={1.6} color={rating && n <= rating ? colors.accentInk : colors.muted} fill={rating && n <= rating ? colors.accent : 'transparent'} />
              </Pressable>
            ))}
          </View>
        </View>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Your feedback…"
          placeholderTextColor={colors.muted}
          multiline
          maxLength={2000}
          style={{ minHeight: 150, textAlignVertical: 'top', borderRadius: 14, padding: 12, backgroundColor: colors.surface2, color: colors.text, fontFamily: fonts.regular, fontSize: 14 }}
        />
        <Text size={11} color="muted">
          {text.trim().length}/2000
        </Text>
        <Button
          label={send.isPending ? 'Sending…' : 'Send feedback'}
          disabled={!ok || send.isPending}
          onPress={() => send.mutate({ kind, message: text.trim(), rating }, { onSuccess: () => setDone(true), onError: (e) => toast.show(errorMessage(e), 'error') })}
        />
      </Body>
    </Screen>
  );
}
