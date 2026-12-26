import { TourTarget, useTour } from '@/providers/tour-provider';
import { type Href, useRouter } from 'expo-router';
import { Clock, Eye, FileText, MessageSquare, Pencil, Radio, Rocket, Trash2, Lock } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { showAlert } from '@/components/ui/dialog';

import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Badge, Button, Card, ErrorState, Loading } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import {
  useDashboardStats,
  useDeletePrompt,
  useDraftPrompts,
  useLivePrompts,
  usePromptTransition,
  useScheduledPrompts,
} from '@/lib/api/owner';
import { compactNumber, dayTimeLabel } from '@/lib/format';
import { useReviewSuggestion, useSuggestions } from '@/lib/api/community';
import { NotificationBell } from '@/components/notification-bell';
import { errorMessage } from '@/lib/errors';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';
import type { OwnerPrompt } from '@/types/db';

function Kpi({ value, label, kind }: { value: number | undefined; label: string; kind: string }) {
  const router = useRouter();
  return (
    <Card onPress={() => router.push({ pathname: '/stat-list', params: { kind } })} style={{ flexBasis: '47.5%', flexGrow: 1, padding: 12 }}>
      <Text size={24} weight="semibold">
        {value === undefined ? '–' : compactNumber(value)}
      </Text>
      <Text size={11} color="muted">
        {label}
      </Text>
    </Card>
  );
}

export default function DashboardScreen() {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const { setViewAsUser } = useProfile();
  const stats = useDashboardStats();
  const scheduled = useScheduledPrompts();
  const drafts = useDraftPrompts();
  const live = useLivePrompts();
  const { offer } = useTour();
  const ideas = useSuggestions();
  const review = useReviewSuggestion();
  const pendingIdeas = (ideas.data ?? []).filter((s) => s.status === 'pending');
  const ready = !live.isLoading;
  useEffect(() => {
    if (ready) offer(null);
  }, [ready, offer]);
  const transition = usePromptTransition();
  const del = useDeletePrompt();
  const [selected, setSelected] = useState<OwnerPrompt | null>(null);
  const [liveSel, setLiveSel] = useState<OwnerPrompt | null>(null);

  const refreshing = stats.isRefetching || scheduled.isRefetching || drafts.isRefetching || live.isRefetching;
  const refresh = () => {
    void stats.refetch();
    void scheduled.refetch();
    void drafts.refetch();
    void live.refetch();
  };

  const publishNow = (p: OwnerPrompt) =>
    showAlert('Publish now?', `"${p.title}" will go live immediately and notify members.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Publish', onPress: () => transition.mutate({ id: p.id, status: 'published' }, { onSuccess: () => toast.show('Prompt published'), onError: (e) => toast.show(errorMessage(e), 'error') }) },
    ]);
  const closeVoting = (p: OwnerPrompt) =>
    showAlert('Close this prompt?', 'Voting stops and it moves to the archive. Members can still read the discussion.', [
      { text: 'Keep open', style: 'cancel' },
      { text: 'Close prompt', style: 'destructive', onPress: () => transition.mutate({ id: p.id, status: 'archived' }, { onSuccess: () => toast.show('Prompt closed'), onError: (e) => toast.show(errorMessage(e), 'error') }) },
    ]);
  const remove = (p: OwnerPrompt) =>
    showAlert(p.status === 'scheduled' ? 'Cancel this prompt?' : 'Delete this draft?', 'This cannot be undone.', [
      { text: 'Keep', style: 'cancel' },
      { text: p.status === 'scheduled' ? 'Cancel prompt' : 'Delete', style: 'destructive', onPress: () => del.mutate(p.id, { onError: (e) => toast.show(errorMessage(e), 'error') }) },
    ]);

  const row = (p: OwnerPrompt, kind: 'scheduled' | 'draft') => (
    <Pressable
      key={p.id}
      accessibilityRole="button"
      onPress={() => setSelected(p)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      {kind === 'scheduled' ? <Clock size={18} strokeWidth={1.8} color={colors.stance[1]} /> : <FileText size={18} strokeWidth={1.8} color={colors.muted} />}
      <View style={{ flex: 1 }}>
        <Text size={13} numberOfLines={1}>
          {p.title}
        </Text>
        <Text size={11} color="muted">
          {kind === 'scheduled' && p.scheduled_at ? dayTimeLabel(new Date(p.scheduled_at)) : 'Not scheduled'}
        </Text>
      </View>
      <Badge label={kind === 'scheduled' ? 'Scheduled' : 'Draft'} tone={kind === 'scheduled' ? 'sch' : 'warn'} />
    </Pressable>
  );

  const s = stats.data;
  return (
    <Screen>
      <AppBar
        title="Dashboard"
        subtitle="Owner"
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <NotificationBell />
          <TourTarget id="viewas">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="View as User"
            onPress={() => setViewAsUser(true)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingLeft: 8, paddingRight: 10, borderRadius: 999, backgroundColor: withAlpha('#D1FE17', 0.12) }}>
            <Eye size={14} strokeWidth={1.8} color={colors.accentInk} />
            <Text size={11} color="accentInk">
              View as User
            </Text>
          </Pressable>
          </TourTarget>
          </View>
        }
      />
      <Body refreshing={refreshing} onRefresh={refresh}>
        {stats.error && !s ? <ErrorState message={errorMessage(stats.error)} onRetry={() => void stats.refetch()} /> : null}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          <Kpi value={s?.votes_today} label="Votes today" kind="votes_today" />
          <Kpi value={s?.active_users_today} label="Active users" kind="active_today" />
          <Kpi value={s?.comments_today} label="Comments" kind="comments_today" />
          <Kpi value={s?.scheduled_count} label="Scheduled" kind="scheduled" />
        </View>

        <Card>
          <Text size={13} weight="semibold" style={{ marginBottom: 4 }}>
            Up next
          </Text>
          {scheduled.isLoading ? (
            <Loading />
          ) : (scheduled.data?.length ?? 0) === 0 ? (
            <Text size={12} color="muted" style={{ paddingVertical: 10 }}>
              Nothing scheduled. Use Compose to schedule prompts.
            </Text>
          ) : (
            scheduled.data!.map((p) => row(p, 'scheduled'))
          )}
        </Card>

        <Card onPress={() => router.push('/content-queue')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text size={14} weight="semibold">
              Auto content
            </Text>
            <Text size={11.5} color="muted">
              Pause, set the daily limit, see what is queued
            </Text>
          </View>
          <Text size={12} color="accentInk">
            Open
          </Text>
        </Card>

        <Card onPress={() => router.push('/feedback-inbox' as Href)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text size={14} weight="semibold">
              Feedback
            </Text>
            <Text size={11.5} color="muted">
              What members send from the app
            </Text>
          </View>
          <Text size={12} color="accentInk">
            Open
          </Text>
        </Card>

        <Card onPress={() => router.push('/app-errors' as Href)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text size={14} weight="semibold">
              App errors
            </Text>
            <Text size={11.5} color="muted">
              Crashes and uncaught errors from devices
            </Text>
          </View>
          <Text size={12} color="accentInk">
            Open
          </Text>
        </Card>

        {pendingIdeas.length > 0 ? (
          <Card>
            <Text size={13} weight="semibold" style={{ marginBottom: 4 }}>
              Prompt ideas · {pendingIdeas.length}
            </Text>
            {pendingIdeas.slice(0, 5).map((s) => (
              <View key={s.id} style={{ gap: 6, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <Text size={13} weight="semibold" lineHeight={18}>
                  {s.title}
                </Text>
                <Text size={11} color="muted">
                  {s.votes_count} vote{s.votes_count === 1 ? '' : 's'} · {s.poll_options.map((o) => o.label).join(' · ')}
                  {s.author_name ? ` · by ${s.author_name}` : ''}
                </Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <Button label="Approve as draft" compact onPress={() => review.mutate({ id: s.id, approve: true }, { onSuccess: () => toast.show('Added to your drafts', 'info'), onError: (e) => toast.show(errorMessage(e), 'error') })} />
                  <Button label="Skip" variant="outline" compact onPress={() => review.mutate({ id: s.id, approve: false }, { onError: (e) => toast.show(errorMessage(e), 'error') })} />
                </View>
              </View>
            ))}
          </Card>
        ) : null}

        {(live.data?.length ?? 0) > 0 ? (
          <Card>
            <Text size={13} weight="semibold" style={{ marginBottom: 4 }}>
              Live now
            </Text>
            {live.data!.map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                onPress={() => setLiveSel(p)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <Radio size={18} strokeWidth={1.8} color={colors.ok} />
                <View style={{ flex: 1 }}>
                  <Text size={13} numberOfLines={1}>
                    {p.title}
                  </Text>
                  <Text size={11} color="muted">
                    {p.published_at ? dayTimeLabel(new Date(p.published_at)) : ''}
                  </Text>
                </View>
                <Badge label="Live" tone="pub" />
              </Pressable>
            ))}
          </Card>
        ) : null}

        {(drafts.data?.length ?? 0) > 0 ? (
          <Card>
            <Text size={13} weight="semibold" style={{ marginBottom: 4 }}>
              Drafts
            </Text>
            {drafts.data!.map((p) => row(p, 'draft'))}
          </Card>
        ) : null}
      </Body>

      <Sheet visible={!!liveSel} onClose={() => setLiveSel(null)} title={liveSel?.title}>
        {liveSel ? (
          <>
            <SheetAction label="Edit title, context or category" icon={Pencil} onPress={() => { const id = liveSel.id; setLiveSel(null); router.push({ pathname: '/compose', params: { id } }); }} />
            <SheetAction label="Open thread" icon={MessageSquare} onPress={() => { const id = liveSel.id; setLiveSel(null); router.push({ pathname: '/prompt/[id]', params: { id } }); }} />
            <SheetAction label="Close voting now" icon={Lock} danger onPress={() => { const p = liveSel; setLiveSel(null); closeVoting(p); }} />
          </>
        ) : null}
      </Sheet>

      <Sheet visible={!!selected} onClose={() => setSelected(null)} title={selected?.title}>
        {selected ? (
          <>
            <SheetAction label="Edit" icon={Pencil} onPress={() => { const id = selected.id; setSelected(null); router.push({ pathname: '/compose', params: { id } }); }} />
            <SheetAction label="Publish now" icon={Rocket} onPress={() => { const p = selected; setSelected(null); publishNow(p); }} />
            <SheetAction label={selected.status === 'scheduled' ? 'Cancel prompt' : 'Delete draft'} icon={Trash2} danger onPress={() => { const p = selected; setSelected(null); remove(p); }} />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}
