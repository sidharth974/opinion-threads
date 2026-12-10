import { useRouter } from 'expo-router';
import { Plus, Sparkles, X } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Button, Card, Chip, EmptyState, Note } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { useCategories } from '@/lib/api/feed';
import { useCreateGuestPrompt, useMySpotlight } from '@/lib/api/spotlight';
import { timeLeft } from '@/lib/format';
import { errorMessage } from '@/lib/errors';
import { useTheme } from '@/theme/theme-provider';
import { fonts } from '@/theme/tokens';

const field = (colors: ReturnType<typeof useTheme>['colors']) => ({
  backgroundColor: colors.surface2,
  borderWidth: 1,
  borderColor: colors.border,
  borderRadius: 14,
  paddingHorizontal: 14,
  paddingVertical: 11,
  fontSize: 13.5,
  fontFamily: fonts.regular,
  color: colors.text,
});

/** The guest-owner screen: one simple form, no dashboard. */
export default function SpotlightScreen() {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const spotlight = useMySpotlight();
  const create = useCreateGuestPrompt();
  const categories = useCategories();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [category, setCategory] = useState('');
  const [options, setOptions] = useState(['', '']);

  if (spotlight.isLoading) return <Screen><AppBar title="Spotlight" back /></Screen>;
  if (!spotlight.data) {
    return (
      <Screen>
        <AppBar title="Spotlight" back />
        <EmptyState
          title="No Spotlight right now"
          message="Each week the most active member earns one prompt of their own. Vote and comment daily to keep your streak going."
        />
      </Screen>
    );
  }

  const cleaned = options.map((o) => o.trim()).filter(Boolean);
  const valid = title.trim().length > 0 && cleaned.length >= 2 && new Set(cleaned.map((o) => o.toLowerCase())).size === cleaned.length;

  const submit = () =>
    create.mutate(
      { title: title.trim(), body: body.trim(), category: category.trim(), options: cleaned },
      {
        onSuccess: (id) => {
          toast.show('Your prompt is live!', 'info');
          router.replace({ pathname: '/prompt/[id]', params: { id } });
        },
        onError: (e) => toast.show(errorMessage(e), 'error'),
      },
    );

  return (
    <Screen>
      <AppBar title="Your Spotlight" back subtitle={timeLeft(spotlight.data.expires_at)} />
      <Body>
        <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Sparkles size={22} color={colors.accentInk} />
          <Text size={12.5} color="muted" style={{ flex: 1 }} lineHeight={17.5}>
            You earned this with a {spotlight.data.streak}-day streak. You can publish one prompt; it goes live to everyone right away.
          </Text>
        </Card>

        <View style={{ gap: 6 }}>
          <Text size={12} weight="semibold">
            Question
          </Text>
          <TextInput value={title} onChangeText={setTitle} maxLength={140} placeholder="What do you want everyone's take on?" placeholderTextColor={colors.muted} multiline style={field(colors)} accessibilityLabel="Question" />
        </View>

        <View style={{ gap: 6 }}>
          <Text size={12} weight="semibold">
            Details (optional)
          </Text>
          <TextInput value={body} onChangeText={setBody} maxLength={1000} placeholder="Add context" placeholderTextColor={colors.muted} multiline style={[field(colors), { minHeight: 70 }]} accessibilityLabel="Details" />
        </View>

        <View style={{ gap: 8 }}>
          <Text size={12} weight="semibold">
            Options (2–4)
          </Text>
          {options.map((o, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput
                value={o}
                onChangeText={(v) => setOptions((cur) => cur.map((x, j) => (j === i ? v : x)))}
                maxLength={60}
                placeholder={`Option ${i + 1}`}
                placeholderTextColor={colors.muted}
                style={[field(colors), { flex: 1 }]}
                accessibilityLabel={`Option ${i + 1}`}
              />
              {options.length > 2 ? (
                <Pressable accessibilityRole="button" accessibilityLabel="Remove option" hitSlop={8} onPress={() => setOptions((cur) => cur.filter((_, j) => j !== i))}>
                  <X size={18} color={colors.muted} />
                </Pressable>
              ) : null}
            </View>
          ))}
          {options.length < 4 ? <Button label="Add option" icon={Plus} variant="outline" compact onPress={() => setOptions((cur) => [...cur, ''])} /> : null}
        </View>

        {(categories.data?.length ?? 0) > 0 ? (
          <View style={{ gap: 8 }}>
            <Text size={12} weight="semibold">
              Category (optional)
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {categories.data!.map((c) => (
                <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(category === c ? '' : c)} />
              ))}
            </View>
          </View>
        ) : null}

        <Note>The prompt closes after 48 hours. The app owner can remove it if it breaks the rules.</Note>
        <Button label="Publish my prompt" loading={create.isPending} disabled={!valid} onPress={submit} />
      </Body>
    </Screen>
  );
}
