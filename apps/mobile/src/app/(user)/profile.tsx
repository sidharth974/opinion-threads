import { useRouter } from 'expo-router';
import { Bell, ChevronRight, Dices, EyeOff, Flame, History, Palette, Pencil, Trophy, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { showAlert } from '@/components/ui/dialog';

import { StatsCard } from '@/components/stats-card';
import { StreakCard } from '@/components/streak';
import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Sheet } from '@/components/ui/sheet';
import { Avatar, Button, Card, Note, Switch } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { ModeToggle, ThemePicker } from '@/features/profile-form';
import { useMyStats } from '@/lib/api/community';
import { useMyStreak } from '@/lib/api/streak';
import { levelOf, xpOf } from '@/lib/progress';
import { useRegenerateHandle, useUpdateProfile } from '@/lib/api/profile';
import { signOut, deleteAccount } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { shortHandle } from '@/lib/format';
import { registerForPush, unregisterPush } from '@/lib/push';
import { useProfile } from '@/providers/profile-provider';
import { useTour } from '@/providers/tour-provider';
import { useTheme, type ThemePref } from '@/theme/theme-provider';
import { accentThemes, withAlpha, type AccentId } from '@/theme/tokens';

function Row({ icon: Icon, title, value, onPress }: { icon: LucideIcon; title: string; value?: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <Icon size={19} strokeWidth={1.8} color={colors.text} />
      <Text size={14.5} style={{ flex: 1 }}>
        {title}
      </Text>
      {value ? (
        <Text size={12.5} color="muted" numberOfLines={1} style={{ maxWidth: '45%' }}>
          {value}
        </Text>
      ) : null}
      <ChevronRight size={16} color={colors.muted} />
    </Pressable>
  );
}

export default function ProfileScreen() {
  const toast = useToast();
  const router = useRouter();
  const { colors, pref, setPref, accent, setAccent } = useTheme();
  const { start } = useTour();
  const { profile, isOwner } = useProfile();
  const update = useUpdateProfile();
  const regen = useRegenerateHandle();
  const [deleting, setDeleting] = useState(false);
  const [sheet, setSheet] = useState<null | 'progress' | 'appearance' | 'privacy'>(null);
  const stats = useMyStats().data;
  const streak = useMyStreak().data;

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

  const lv = stats ? levelOf(xpOf(stats)) : null;

  return (
    <Screen>
      <AppBar title="Profile" />
      <Body>
        <View style={{ alignItems: 'center', gap: 6, paddingVertical: 6 }}>
          <Avatar seed={profile.anon_handle} size={84} emoji={profile.avatar_emoji} color={profile.avatar_color} />
          <Text size={18} weight="semibold">
            {label}
          </Text>
          {profile.bio ? (
            <Text size={12.5} color="muted" style={{ textAlign: 'center' }}>
              {profile.bio}
            </Text>
          ) : null}
          <Button label="Edit profile" icon={Pencil} compact style={{ paddingHorizontal: 18, marginTop: 4 }} onPress={() => router.push('/edit-profile')} />
        </View>

        {lv ? (
          <Card onPress={() => setSheet('progress')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Text size={17} weight="bold" style={{ color: colors.onAccent }}>
                {lv.index}
              </Text>
            </View>
            <View style={{ flex: 1, gap: 5 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text size={14} weight="semibold" style={{ flex: 1 }}>
                  {lv.name}
                </Text>
                {streak && streak.streak > 0 ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                    <Flame size={14} color={colors.accentInk} />
                    <Text size={12} weight="semibold">
                      {streak.streak}
                    </Text>
                  </View>
                ) : null}
              </View>
              <View style={{ height: 5, borderRadius: 3, backgroundColor: colors.surface2, overflow: 'hidden' }}>
                <View style={{ width: `${Math.round(lv.pct * 100)}%`, height: 5, borderRadius: 3, backgroundColor: colors.accent }} />
              </View>
            </View>
            <ChevronRight size={16} color={colors.muted} />
          </Card>
        ) : null}

        <Card style={{ paddingVertical: 2 }}>
          <Row icon={Trophy} title="Stats and badges" value={stats ? `${stats.votes} votes` : undefined} onPress={() => setSheet('progress')} />
          <Row icon={History} title="My activity" value="Saved, votes, comments" onPress={() => router.push('/activity')} />
          <Row icon={EyeOff} title="Privacy" value={showName ? 'Name shown' : 'Anonymous'} onPress={() => setSheet('privacy')} />
          <Row icon={Palette} title="Appearance" value={`${pref === 'system' ? 'Auto' : pref === 'dark' ? 'Dark' : 'Light'} · ${accentThemes[accent].label}`} onPress={() => setSheet('appearance')} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
            <Bell size={19} strokeWidth={1.8} color={colors.text} />
            <Text size={14.5} style={{ flex: 1 }}>
              New prompt notifications
            </Text>
            <Switch value={profile.push_enabled} onValueChange={(v) => void onPush(v)} accessibilityLabel="New prompt notifications" />
          </View>
        </Card>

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

      <Sheet visible={sheet === 'progress'} onClose={() => setSheet(null)} title="Your progress">
        <View style={{ padding: 10, gap: 18 }}>
          <StreakCard />
          <StatsCard />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'appearance'} onClose={() => setSheet(null)} title="Appearance">
        <View style={{ padding: 10, gap: 14 }}>
          <ModeToggle value={pref} onChange={onTheme} />
          <ThemePicker value={accent} onChange={onAccent} />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'privacy'} onClose={() => setSheet(null)} title="Privacy">
        <View style={{ padding: 10, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text size={14} weight="semibold">
                Show my name on comments
              </Text>
              <Note>Off: others see your handle. The app owner can always see who you are.</Note>
            </View>
            <Switch value={showName} onValueChange={onToggleName} accessibilityLabel="Show my name on comments" />
          </View>
          <View style={{ flexDirection: 'row', gap: 9, padding: 12, borderRadius: 14, backgroundColor: colors.surface2 }}>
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
          <Button
            label="New anonymous handle"
            icon={Dices}
            variant="outline"
            compact
            loading={regen.isPending}
            onPress={() => regen.mutate(undefined, { onError: (e) => toast.show(errorMessage(e), 'error') })}
          />
        </View>
      </Sheet>
    </Screen>
  );
}
