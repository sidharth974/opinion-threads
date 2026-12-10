import { useRouter } from 'expo-router';
import { ArrowBigUp, Crown, Lightbulb, Plus, Trophy } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { FadeRise } from '@/components/ui/motion';
import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Loading, Note, Segmented, Switch } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { useArchive, useLeaderboard, useSuggestions, useToggleSuggestionVote } from '@/lib/api/community';
import { useUpdateProfile } from '@/lib/api/profile';
import { errorMessage } from '@/lib/errors';
import { relativeTime } from '@/lib/format';
import { useProfile } from '@/providers/profile-provider';
import { TourTarget } from '@/providers/tour-provider';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';
import type { FeedPrompt } from '@/types/db';

type Tab = 'ideas' | 'results' | 'leaders';

export default function ExploreScreen() {
  const [tab, setTab] = useState<Tab>('ideas');
  return (
    <Screen>
      <AppBar title="Explore" subtitle="Ideas, results and the weekly board" />
      <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
        <TourTarget id="explore-tabs">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'ideas', label: 'Ideas' },
            { value: 'results', label: 'Results' },
            { value: 'leaders', label: 'Leaders' },
          ]}
        />
        </TourTarget>
      </View>
      {tab === 'ideas' ? <Ideas /> : tab === 'results' ? <Results /> : <Leaders />}
    </Screen>
  );
}

/* --------------------------------- ideas --------------------------------- */

function Ideas() {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const q = useSuggestions();
  const vote = useToggleSuggestionVote();
  const rows = q.data ?? [];
  return (
    <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: withAlpha(colors.accent, 0.25), alignItems: 'center', justifyContent: 'center' }}>
          <Lightbulb size={20} strokeWidth={1.8} color={colors.accentInk} />
        </View>
        <View style={{ flex: 1 }}>
          <Text size={14} weight="semibold">
            Got a question worth debating?
          </Text>
          <Note>Suggest a prompt. The community votes and the owner picks the best ones.</Note>
        </View>
        <TourTarget id="suggest">
          <Button label="Suggest" icon={Plus} compact onPress={() => router.push('/suggest')} />
        </TourTarget>
      </Card>
      {q.isLoading ? <Loading /> : null}
      {q.error ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : null}
      {!q.isLoading && !q.error && rows.length === 0 ? <EmptyState title="No ideas yet" message="Be the first to suggest a prompt." /> : null}
      {rows.map((s, i) => (
        <FadeRise key={s.id} index={i}>
          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 12 }}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={s.my_vote ? 'Remove your vote' : 'Vote for this idea'}
                disabled={s.status !== 'pending'}
                onPress={() => vote.mutate(s.id, { onError: (e) => toast.show(errorMessage(e), 'error') })}
                style={{ alignItems: 'center', justifyContent: 'center', width: 46, borderRadius: 14, paddingVertical: 8, backgroundColor: s.my_vote ? colors.accent : colors.surface2 }}>
                <ArrowBigUp size={20} strokeWidth={1.8} color={s.my_vote ? colors.onAccent : colors.text} fill={s.my_vote ? colors.onAccent : 'transparent'} />
                <Text size={12.5} weight="semibold" style={{ color: s.my_vote ? colors.onAccent : colors.text }}>
                  {s.votes_count}
                </Text>
              </Pressable>
              <View style={{ flex: 1, gap: 4 }}>
                <Text size={14} weight="semibold" lineHeight={19}>
                  {s.title}
                </Text>
                {s.body ? (
                  <Text size={12.5} color="muted" lineHeight={17}>
                    {s.body}
                  </Text>
                ) : null}
                <Text size={11.5} color="muted">
                  {s.poll_options.map((o) => o.label).join('  ·  ')}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
                  <Text size={11} color="muted">
                    {relativeTime(s.created_at)}
                  </Text>
                  {s.is_mine ? <Badge label="Yours" tone="own" /> : null}
                  {s.status === 'approved' ? <Badge label="Picked" tone="pub" /> : null}
                  {s.status === 'rejected' ? <Badge label="Not picked" tone="ban" /> : null}
                </View>
              </View>
            </View>
          </Card>
        </FadeRise>
      ))}
    </Body>
  );
}

/* --------------------------------- results --------------------------------- */

function Results() {
  const router = useRouter();
  const { colors } = useTheme();
  const q = useArchive();
  const rows = q.data ?? [];
  const winner = (p: FeedPrompt) => {
    return p.my_vote ? p.poll_options.find((o) => o.id === p.my_vote)?.label : null;
  };
  return (
    <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Note>Closed prompts. Open one to see the final result and the best comment from each side.</Note>
      {q.isLoading ? <Loading /> : null}
      {q.error ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : null}
      {!q.isLoading && !q.error && rows.length === 0 ? <EmptyState title="Nothing closed yet" message="Finished prompts will appear here with their results." /> : null}
      {rows.map((p, i) => (
        <FadeRise key={p.id} index={i}>
          <Card onPress={() => router.push({ pathname: '/prompt/[id]', params: { id: p.id } })} style={{ gap: 6 }}>
            <Text size={14} weight="semibold" lineHeight={19}>
              {p.title}
            </Text>
            <Text size={11.5} color="muted">
              {p.vote_count} votes · {p.comment_count} comments{p.category ? ` · ${p.category}` : ''}
            </Text>
            {winner(p) ? (
              <Text size={11.5} style={{ color: colors.accentInk }}>
                You voted: {winner(p)}
              </Text>
            ) : null}
          </Card>
        </FadeRise>
      ))}
    </Body>
  );
}

/* --------------------------------- leaders --------------------------------- */

function Leaders() {
  const { colors } = useTheme();
  const toast = useToast();
  const { profile } = useProfile();
  const update = useUpdateProfile();
  const q = useLeaderboard();
  const rows = q.data ?? [];
  const on = !!profile?.show_on_leaderboard;
  return (
    <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Trophy size={20} strokeWidth={1.8} color={colors.accentInk} />
        <View style={{ flex: 1 }}>
          <Text size={14} weight="semibold">
            Show me on the weekly board
          </Text>
          <Note>Off by default. You appear with your handle (or your name if you show it), never your email.</Note>
        </View>
        <Switch
          value={on}
          accessibilityLabel="Show me on the weekly leaderboard"
          onValueChange={(v) => update.mutate({ show_on_leaderboard: v }, { onSuccess: () => void q.refetch(), onError: (e) => toast.show(errorMessage(e), 'error') })}
        />
      </Card>
      <Note>Points over the last 7 days: votes 1, comments 3, replies 2, likes received 1 each.</Note>
      {q.isLoading ? <Loading /> : null}
      {q.error ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : null}
      {rows.map((r, i) => (
        <FadeRise key={`${r.rank}-${r.name}`} index={i}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: r.is_me ? 1.5 : 0, borderColor: colors.accent }}>
            <View style={{ width: 28, alignItems: 'center' }}>
              {r.rank === 1 ? <Crown size={20} strokeWidth={1.8} color={colors.accentInk} /> : <Text size={14} weight="semibold" color="muted">{r.rank}</Text>}
            </View>
            <Avatar seed={r.anon_handle} size={34} emoji={r.avatar_emoji} color={r.avatar_color} />
            <View style={{ flex: 1 }}>
              <Text size={13.5} weight="semibold" numberOfLines={1}>
                {r.name}
                {r.is_me ? '  (you)' : ''}
              </Text>
              {r.is_me && !on ? (
                <Text size={11} color="muted">
                  Only you can see this
                </Text>
              ) : null}
            </View>
            <Text size={14} weight="semibold">
              {r.score}
            </Text>
          </Card>
        </FadeRise>
      ))}
      {!q.isLoading && !q.error && rows.length === 0 ? <EmptyState title="No one on the board yet" message="Vote and comment this week, then switch the toggle on." /> : null}
    </Body>
  );
}
