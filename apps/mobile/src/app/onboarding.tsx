import { ChevronLeft } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Note, Switch } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { useUpdateProfile } from '@/lib/api/profile';
import { errorMessage } from '@/lib/errors';
import { registerForPush } from '@/lib/push';
import { AGE_RANGES, AvatarPicker, ChoiceChips, GENDERS, InterestChips, SectionLabel, TextField, ThemePicker } from '@/features/profile-form';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';
import { isAccentId, type AccentId } from '@/theme/tokens';
import type { Profile } from '@/types/db';

const STEPS = ['You', 'About you', 'Interests', 'Make it yours'] as const;

/** First-run setup: avatar and name, a few optional details, interests, privacy and theme. */
export default function Onboarding() {
  const { colors, accent, setAccent } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { profile } = useProfile();
  const update = useUpdateProfile();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState('');
  const [avatar, setAvatar] = useState<{ emoji: string | null; color: string | null }>({ emoji: null, color: null });
  const [gender, setGender] = useState<Profile['gender']>(null);
  const [age, setAge] = useState<Profile['age_range']>(null);
  const [interests, setInterests] = useState<string[]>([]);
  const [showName, setShowName] = useState(false);
  const [push, setPush] = useState(true);
  const [busy, setBusy] = useState(false);

  if (!profile) return null;
  const last = step === STEPS.length - 1;
  const canNext = step === 0 ? name.trim().length > 0 : true;

  const finish = async () => {
    setBusy(true);
    try {
      let pushOn = push;
      if (push) {
        const r = await registerForPush().catch(() => ({ result: 'denied' as const }));
        if (r.result === 'denied' || r.result === 'unsupported') pushOn = false;
      }
      await update.mutateAsync({
        display_name: name.trim().slice(0, 40),
        bio: bio.trim() || null,
        avatar_emoji: avatar.emoji,
        avatar_color: avatar.color,
        gender,
        age_range: age,
        interests,
        is_anonymous: !showName,
        push_enabled: pushOn,
        accent_theme: accent,
        onboarded: true,
      });
    } catch (e) {
      toast.show(errorMessage(e), 'error');
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10 }}>
        {step > 0 ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={10} onPress={() => setStep(step - 1)}>
            <ChevronLeft size={22} color={colors.text} strokeWidth={1.8} />
          </Pressable>
        ) : (
          <View style={{ width: 22 }} />
        )}
        <View style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
          {STEPS.map((_, i) => (
            <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i <= step ? colors.accent : colors.border }} />
          ))}
        </View>
        <Text size={11} color="muted">
          {step + 1}/{STEPS.length}
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, gap: 18, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
        <View style={{ gap: 4 }}>
          <Text size={26} weight="bold" lineHeight={30} accessibilityRole="header">
            {['Set up your profile', 'A bit about you', 'What are you into?', 'Make it yours'][step]}
          </Text>
          <Text size={13} color="muted" lineHeight={18}>
            {[
              'Pick an animated avatar and a name. You can change both any time.',
              'All optional and private. Only you and the app owner can see these; they help shape which prompts are asked.',
              'Choose up to 8 topics.',
              'Privacy, notifications and your colour theme.',
            ][step]}
          </Text>
        </View>

        {step === 0 ? (
          <>
            <AvatarPicker seed={profile.anon_handle} emoji={avatar.emoji} color={avatar.color} onChange={setAvatar} />
            <TextField label="Display name" value={name} onChangeText={setName} maxLength={40} placeholder="Your name" />
            <TextField label="Bio (optional)" value={bio} onChangeText={setBio} maxLength={160} placeholder="One line about you" multiline />
          </>
        ) : null}

        {step === 1 ? (
          <>
            <SectionLabel title="Gender" />
            <ChoiceChips options={GENDERS} value={gender} onChange={setGender} />
            <SectionLabel title="Age range" />
            <ChoiceChips options={AGE_RANGES} value={age} onChange={setAge} />
          </>
        ) : null}

        {step === 2 ? <InterestChips value={interests} onChange={setInterests} /> : null}

        {step === 3 ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text size={14} weight="semibold">
                  Show my name on comments
                </Text>
                <Note>Off by default: others see an anonymous handle like “{profile.anon_handle}”. The app owner can always see who you are.</Note>
              </View>
              <Switch value={showName} onValueChange={setShowName} accessibilityLabel="Show my name on comments" />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text size={14} weight="semibold" style={{ flex: 1 }}>
                Notifications
              </Text>
              <Switch value={push} onValueChange={setPush} accessibilityLabel="Notifications" />
            </View>
            <SectionLabel title="Colour theme" hint="Changes the accent colour across the app." />
            <ThemePicker value={isAccentId(accent) ? (accent as AccentId) : 'neon'} onChange={setAccent} />
          </>
        ) : null}
      </ScrollView>

      <View style={{ padding: 16, paddingBottom: insets.bottom + 16, gap: 8 }}>
        <Button
          label={last ? 'Finish' : step === 1 || step === 2 ? 'Continue' : 'Next'}
          loading={busy}
          disabled={!canNext}
          onPress={() => (last ? void finish() : setStep(step + 1))}
        />
        {step === 1 || step === 2 ? (
          <Pressable accessibilityRole="button" onPress={() => setStep(step + 1)} style={{ alignItems: 'center', padding: 6 }}>
            <Text size={12.5} color="muted">
              Skip
            </Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}
