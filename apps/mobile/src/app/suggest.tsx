import { useRouter } from 'expo-router';
import { Plus, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Button, Field, Note } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { useSuggest } from '@/lib/api/community';
import { errorMessage } from '@/lib/errors';
import { useTheme } from '@/theme/theme-provider';
import { fonts } from '@/theme/tokens';

function Input(props: React.ComponentProps<typeof TextInput>) {
  const { colors } = useTheme();
  return (
    <TextInput
      placeholderTextColor={colors.muted}
      {...props}
      style={[{ fontSize: 13.5, fontFamily: fonts.regular, color: colors.text, padding: 0, textAlignVertical: 'top' }, props.style]}
    />
  );
}

const friendly = (e: unknown) => {
  const m = errorMessage(e);
  if (m.includes('suggestion_limit')) return 'You can suggest up to 3 prompts a day.';
  if (m.includes('too_many_pending')) return 'You already have 5 ideas waiting. Wait for a few to be reviewed.';
  if (m.includes('invalid_options')) return 'Add 2 to 6 options, each up to 60 characters.';
  return m;
};

export default function SuggestScreen() {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const send = useSuggest();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('');
  const [options, setOptions] = useState(['', '']);

  const filled = options.map((o) => o.trim()).filter(Boolean);
  const ok = title.trim().length >= 8 && filled.length >= 2;

  const submit = () =>
    send.mutate(
      { title: title.trim(), body: body.trim(), category: category.trim(), options: filled },
      {
        onSuccess: () => {
          toast.show('Thanks! Your idea is up for votes.', 'info');
          router.back();
        },
        onError: (e) => toast.show(friendly(e), 'error'),
      },
    );

  return (
    <Screen>
      <AppBar title="Suggest a prompt" back subtitle="The owner picks from the most-voted ideas" />
      <Body>
        <Field label="Question">
          <Input value={title} onChangeText={setTitle} placeholder="e.g. Should schools ban phones?" maxLength={140} accessibilityLabel="Question" multiline />
        </Field>
        <Field label="Context (optional)">
          <Input value={body} onChangeText={setBody} placeholder="Anything that helps people decide" maxLength={500} accessibilityLabel="Context" multiline style={{ minHeight: 40 }} />
        </Field>
        <Field label="Category (optional)">
          <Input value={category} onChangeText={setCategory} placeholder="e.g. Tech" maxLength={30} accessibilityLabel="Category" />
        </Field>
        <Text size={12} weight="semibold" color="muted" style={{ marginTop: 4 }}>
          Options (2 to 6)
        </Text>
        {options.map((o, i) => (
          <Field key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <Input
                value={o}
                onChangeText={(v) => setOptions((p) => p.map((x, k) => (k === i ? v : x)))}
                placeholder={`Option ${i + 1}`}
                maxLength={60}
                accessibilityLabel={`Option ${i + 1}`}
              />
            </View>
            {options.length > 2 ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Remove option" hitSlop={8} onPress={() => setOptions((p) => p.filter((_, k) => k !== i))}>
                <X size={16} color={colors.muted} />
              </Pressable>
            ) : null}
          </Field>
        ))}
        {options.length < 6 ? (
          <Button label="Add option" icon={Plus} variant="outline" compact onPress={() => setOptions((p) => [...p, ''])} />
        ) : null}
        <Note>Be fair to both sides. Ideas that push one answer are less likely to be picked.</Note>
        <Button label="Submit idea" disabled={!ok} loading={send.isPending} onPress={submit} />
      </Body>
    </Screen>
  );
}
