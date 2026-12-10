import { useRouter } from 'expo-router';
import { Bell, Dices, History, Pencil } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { showAlert } from '@/components/ui/dialog';

import { StatsCard } from '@/components/stats-card';
import { StreakCard } from '@/components/streak';
import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Avatar, Button, Card, Note, Switch } from '@/components/ui/primitives';
import { Tag, Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { ModeToggle, ThemePicker } from '@/features/profile-form';
import { useRegenerateHandle, useUpdateProfile } from '@/lib/api/profile';
import { signOut, deleteAccount } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { shortHandle } from '@/lib/format';
import { registerForPush, unregisterPush } from '@/lib/push';
import { useProfile } from '@/providers/profile-provider';
import { TourTarget, useTour } from '@/providers/tour-provider';
import { useTheme, type ThemePref } from '@/theme/theme-provider';
import { withAlpha, type AccentId } from '@/theme/tokens';

export default function ProfileScreen() {
  const toast = useToast();
  const router = useRouter();
  const { colors, pref, setPref, accent, setAccent } = useTheme();
  const { start } = useTour();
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

  const onAccent = (a: AccentId) => {
    setAccent(a);
    update.mutate({ accent_theme: a }, { onError: (e) => toast.show(errorMessage(e), 'error') });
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
      // Usually missing Android push credentials in this build; in-app notifications keep working.
      if (__DEV__) console.warn('push registration failed', e);
      toast.show("Push alerts aren't available in this build yet. You'll still see updates in the bell.", 'info');
    }
  };

  const onSignOut = async () => {
    await unregisterPush();
    await signOut();
  };

  const onDelete = () =>
    showAlert(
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
          <Avatar seed={profile.anon_handle} size={84} emoji={profile.avatar_emoji} color={profile.avatar_color} />
          <Text size={18} weight="semibold">
            {label}
          </Text>
          {profile.bio ? (
            <Text size={12.5} color="muted" style={{ textAlign: 'center' }}>
              {profile.bio}
            </Text>
          ) : null}
          <Button label="Edit profile" icon={Pencil} compact style={{ paddingHorizontal: 18 }} onPress={() => router.push('/edit-profile')} />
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

        <TourTarget id="anon"><Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text size={14} weight="semibold">
                Show my name on comments
              </Text>
              <Note>Off: others see your handle. The app owner can always see who you are.</Note>
            </View>
            <Switch value={showName} onValueChange={onToggleName} accessibilityLabel="Show my name on comments" />
          </View>
        </Card></TourTarget>

        <Card style={{ padding: 12 }}>
          <Tag style={{ marginBottom: 8 }}>Preview</Tag>
          <View style={{ flexDirection: 'row', gap: 9 }}>
            <Avatar seed={profile.anon_handle} size={26} emoji={showName ? profile.avatar_emoji : null} color={showName ? profile.avatar_color : null} />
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

        <TourTarget id="streak-card"><Card>
          <StreakCard />
        </Card></TourTarget>

        <TourTarget id="stats"><Card>
          <StatsCard />
        </Card></TourTarget>

        <TourTarget id="activity"><Card onPress={() => router.push('/activity')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <History size={18} strokeWidth={1.8} color={colors.text} />
          <Text size={14} style={{ flex: 1 }}>
            My activity
          </Text>
          <Text size={12} color="muted">
            Saved, votes, comments
          </Text>
        </Card></TourTarget>

        <TourTarget id="theme"><Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 10 }}>
            <Text size={14} weight="semibold" style={{ flex: 1 }}>
              Theme
            </Text>
            <ModeToggle value={pref} onChange={onTheme} />
          </View>
          <ThemePicker value={accent} onChange={onAccent} />
        </Card></TourTarget>

        <TourTarget id="push"><Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Bell size={18} strokeWidth={1.8} color={colors.text} />
            <Text size={14} style={{ flex: 1 }}>
              New prompt notifications
            </Text>
            <Switch value={profile.push_enabled} onValueChange={(v) => void onPush(v)} accessibilityLabel="New prompt notifications" />
          </View>
        </Card></TourTarget>

        <Pressable accessibilityRole="button" onPress={start} style={{ alignItems: 'center', padding: 6 }}>
          <Text size={12} color="accentInk">
            Take the app tour
          </Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => update.mutate({ onboarded: false })} style={{ alignItems: 'center', padding: 6 }}>
          <Text size={12} color="muted">
            Replay profile setup
          </Text>
        </Pressable>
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
