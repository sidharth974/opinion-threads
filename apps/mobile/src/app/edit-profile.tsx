import { useRouter } from 'expo-router';
import { Palette } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Avatar, Button } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { useToast } from '@/components/ui/toast';
import { useUpdateProfile } from '@/lib/api/profile';
import { errorMessage } from '@/lib/errors';
import { AGE_RANGES, AvatarPicker, ChoiceChips, GENDERS, InterestChips, SectionLabel, TextField } from '@/features/profile-form';
import { useProfile } from '@/providers/profile-provider';
import type { Profile } from '@/types/db';

export default function EditProfile() {
  const router = useRouter();
  const toast = useToast();
  const { profile } = useProfile();
  const update = useUpdateProfile();
  const [name, setName] = useState(profile?.display_name ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [avatar, setAvatar] = useState({ emoji: profile?.avatar_emoji ?? null, color: profile?.avatar_color ?? null });
  const [gender, setGender] = useState<Profile['gender']>(profile?.gender ?? null);
  const [age, setAge] = useState<Profile['age_range']>(profile?.age_range ?? null);
  const [interests, setInterests] = useState<string[]>(profile?.interests ?? []);

  const [pickAvatar, setPickAvatar] = useState(false);

  if (!profile) return null;

  const save = () =>
    update.mutate(
      {
        display_name: name.trim().slice(0, 40),
        bio: bio.trim() || null,
        avatar_emoji: avatar.emoji,
        avatar_color: avatar.color,
        gender,
        age_range: age,
        interests,
      },
      {
        onSuccess: () => {
          toast.show('Profile saved', 'info');
          router.back();
        },
        onError: (e) => toast.show(errorMessage(e), 'error'),
      },
    );

  return (
    <Screen>
      <AppBar title="Edit profile" back />
      <Body gap={18}>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <Avatar seed={profile.anon_handle} size={88} emoji={avatar.emoji} color={avatar.color} animate />
          <Button label="Change avatar" icon={Palette} variant="outline" compact onPress={() => setPickAvatar(true)} />
        </View>
        <TextField label="Display name" value={name} onChangeText={setName} maxLength={40} />
        <TextField label="Bio" value={bio} onChangeText={setBio} maxLength={160} multiline placeholder="One line about you" />
        <SectionLabel title="Gender" hint="Private: only you and the app owner can see this." />
        <ChoiceChips options={GENDERS} value={gender} onChange={setGender} />
        <SectionLabel title="Age range" />
        <ChoiceChips options={AGE_RANGES} value={age} onChange={setAge} />
        <SectionLabel title="Interests" hint="Up to 8." />
        <InterestChips value={interests} onChange={setInterests} />
        <Button label="Save" loading={update.isPending} disabled={name.trim().length === 0} onPress={save} />
      </Body>
      <Sheet visible={pickAvatar} onClose={() => setPickAvatar(false)} title="Choose your avatar">
        <View style={{ padding: 10 }}>
          <AvatarPicker seed={profile.anon_handle} emoji={avatar.emoji} color={avatar.color} onChange={setAvatar} />
        </View>
      </Sheet>
    </Screen>
  );
}
