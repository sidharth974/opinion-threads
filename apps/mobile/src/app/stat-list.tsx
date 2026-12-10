import { useLocalSearchParams, useRouter } from 'expo-router';
import { View } from 'react-native';

import { FadeRise } from '@/components/ui/motion';
import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Avatar, Card, EmptyState, ErrorState, Loading } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useAllScheduledPrompts, useOwnerStatList, type StatKind, type StatRow } from '@/lib/api/owner';
import { errorMessage } from '@/lib/errors';
import { dayTimeLabel, relativeTime } from '@/lib/format';

const TITLES: Record<string, string> = {
  votes_today: 'Votes today',
  comments_today: 'Comments today',
  active_today: 'Active users today',
  votes_prompt: 'Votes',
  active_prompt: 'Active users',
  scheduled: 'Scheduled prompts',
};

export default function StatListScreen() {
  const { kind, promptId } = useLocalSearchParams<{ kind: string; promptId?: string }>();
  const isScheduled = kind === 'scheduled';
  return (
    <Screen>
      <AppBar title={TITLES[kind ?? ''] ?? 'Details'} back />
      {isScheduled ? <ScheduledList /> : <StatList kind={kind as StatKind} promptId={promptId} />}
    </Screen>
  );
}

function ScheduledList() {
  const router = useRouter();
  const q = useAllScheduledPrompts();
  const rows = q.data ?? [];
  return (
    <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {q.isLoading ? <Loading /> : null}
      {q.error ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : null}
      {!q.isLoading && !q.error && rows.length === 0 ? <EmptyState title="Nothing scheduled" message="Use Compose to schedule prompts." /> : null}
      {rows.map((p, i) => (
        <FadeRise key={p.id} index={Math.min(i, 8)}>
          <Card onPress={() => router.push({ pathname: '/compose', params: { id: p.id } })} style={{ gap: 4 }}>
            <Text size={13.5} weight="semibold" lineHeight={19}>{p.title}</Text>
            <Text size={11} color="muted">{p.scheduled_at ? dayTimeLabel(new Date(p.scheduled_at)) : 'No time set'}</Text>
          </Card>
        </FadeRise>
      ))}
    </Body>
  );
}

function StatList({ kind, promptId }: { kind: StatKind; promptId?: string }) {
  const router = useRouter();
  const q = useOwnerStatList(kind, promptId);
  const rows = q.data ?? [];
  const isUsers = kind === 'active_today' || kind === 'active_prompt';
  return (
    <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {q.isLoading ? <Loading /> : null}
      {q.error ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : null}
      {!q.isLoading && !q.error && rows.length === 0 ? <EmptyState title="Nothing here yet" message="Activity will show up as members take part." /> : null}
      {rows.length > 0 ? (
        <Text size={11} color="muted">
          {rows.length}{rows.length >= 200 ? '+' : ''} {isUsers ? 'people' : 'entries'} · you see real identities
        </Text>
      ) : null}
      {rows.map((r, i) => (
        <FadeRise key={r.row_id} index={Math.min(i, 8)}>
          <Row r={r} isUsers={isUsers} onOpen={r.prompt_id ? () => router.push({ pathname: '/prompt/[id]', params: { id: r.prompt_id! } }) : undefined} />
        </FadeRise>
      ))}
    </Body>
  );
}

function Row({ r, isUsers, onOpen }: { r: StatRow; isUsers: boolean; onOpen?: () => void }) {
  return (
    <Card onPress={onOpen} style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Avatar seed={r.anon_handle} size={34} emoji={r.avatar_emoji} color={r.avatar_color} />
        <View style={{ flex: 1 }}>
          <Text size={13.5} weight="semibold" numberOfLines={1}>{r.display_name}</Text>
          <Text size={11} color="muted" numberOfLines={1}>{r.email}{r.is_anonymous ? ` · shown as ${r.anon_handle}` : ''}</Text>
        </View>
        {r.at ? <Text size={11} color="muted">{relativeTime(r.at)}</Text> : null}
      </View>
      {isUsers ? (
        r.detail ? <Text size={12} color="muted">{r.detail}</Text> : null
      ) : (
        <>
          {r.prompt_title ? <Text size={11.5} color="muted" numberOfLines={1}>{r.prompt_title}</Text> : null}
          {r.label ? <Text size={13} lineHeight={19}>{r.label}</Text> : null}
          {r.detail ? <Text size={11} color="muted">{r.detail}</Text> : null}
        </>
      )}
    </Card>
  );
}
