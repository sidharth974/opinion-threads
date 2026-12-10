import { Bell, Dices } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Avatar, Button, Card, Note, Segmented, Switch } from '@/components/ui/primitives';
import { Tag, Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { useRegenerateHandle, useUpdateProfile } from '@/lib/api/profile';
import { signOut, deleteAccount } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { shortHandle } from '@/lib/format';
import { registerForPush, unregisterPush } from '@/lib/push';
import { useProfile } from '@/providers/profile-provider';
import { useTheme, type ThemePref } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';

export default function ProfileScreen() {
  const toast = useToast();
  const { colors, setPref } = useTheme();
  const { profile, isOwner } = useProfile();
  const update = useUpdateProfile();
  const regen = useRegenerateHandle();
  const [deleting, setDeleting] = useState(false);

  if (!profile) return null;
  const showName = !profile.is_anonymous;
  const label = showName ? profile.display_name : profile.anon_handle;

  const onToggleName = (on: boolean) =>
    update.mutate({ is_anonymous: !on }, { onError: (e) => toast.show(errorMessage(e), 'error') });

  const onTheme = (p: ThemePref) => {
    setPref(p);
    update.mutate({ theme_pref: p }, { onError: (e) => toast.show(errorMessage(e), 'error') });
  };

  const onPush = async (on: boolean) => {
    try {
      if (on) {
        const r = await registerForPush();
        if (r.result === 'denied') return toast.show('Notifications are blocked. Enable them in system settings.', 'error');
        if (r.result === 'unsupported') toast.show('Push notifications need a physical device.', 'error');
      } else {
        await unregisterPush();
      }
      update.mutate({ push_enabled: on });
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    }
  };

  const onSignOut = async () => {
    await unregisterPush();
    await signOut();
  };

  const onDelete = () =>
    Alert.alert(
      'Delete your account?',
      'Your votes are removed and your comments are deleted. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete account',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteAccount();
            } catch (e) {
              toast.show(errorMessage(e), 'error');
              setDeleting(false);
            }
          },
        },
      ],
    );

  return (
    <Screen>
      <AppBar title="Profile" />
      <Body>
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 6 }}>
          <Avatar seed={profile.anon_handle} size={84} />
          <Text size={18} weight="semibold">
            {label}
          </Text>
          <Button
            label="New anonymous handle"
            icon={Dices}
            variant="outline"
            compact
            loading={regen.isPending}
            style={{ paddingHorizontal: 14 }}
            onPress={() => regen.mutate(undefined, { onError: (e) => toast.show(errorMessage(e), 'error') })}
          />
        </View>

        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text size={14} weight="semibold">
                Show my name on comments
              </Text>
              <Note>Off: others see your handle. The app owner can always see who you are.</Note>
            </View>
            <Switch value={showName} onValueChange={onToggleName} accessibilityLabel="Show my name on comments" />
          </View>
        </Card>

        <Card style={{ padding: 12 }}>
          <Tag style={{ marginBottom: 8 }}>Preview</Tag>
          <View style={{ flexDirection: 'row', gap: 9 }}>
            <Avatar seed={profile.anon_handle} size={26} />
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text size={12} weight="semibold">
                  {showName ? profile.display_name : shortHandle(profile.anon_handle)}
                </Text>
                <View style={{ borderWidth: 1, borderColor: withAlpha(colors.stance[0], 0.4), borderRadius: 999, paddingVertical: 2, paddingHorizontal: 7 }}>
                  <Text size={10} weight="medium" style={{ color: colors.stance[0] }}>
                    Hybrid
                  </Text>
                </View>
              </View>
              <Text size={12.5} color="text2" lineHeight={17.5} style={{ marginVertical: 3 }}>
                This is how your comment will look.
              </Text>
            </View>
          </View>
        </Card>

        <Card>
          <Text size={14} weight="semibold" style={{ marginBottom: 8 }}>
            Appearance
          </Text>
          <Segmented
            value={profile.theme_pref}
            onChange={onTheme}
            options={[
              { value: 'system', label: 'System' },
              { value: 'dark', label: 'Dark' },
              { value: 'light', label: 'Light' },
            ]}
          />
        </Card>

        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Bell size={18} strokeWidth={1.8} color={colors.text} />
            <Text size={14} style={{ flex: 1 }}>
              New prompt notifications
            </Text>
            <Switch value={profile.push_enabled} onValueChange={(v) => void onPush(v)} accessibilityLabel="New prompt notifications" />
          </View>
        </Card>

        <Button label="Sign out" variant="outline" danger onPress={() => void onSignOut()} />
        {!isOwner ? (
          <Pressable accessibilityRole="button" disabled={deleting} onPress={onDelete} style={{ alignItems: 'center', padding: 8 }}>
            <Text size={12} color="muted">
              {deleting ? 'Deleting…' : 'Delete account'}
            </Text>
          </Pressable>
        ) : null}
      </Body>
    </Screen>
  );
}
