import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { MediaView } from '@/components/media-view';
import { FadeRise } from '@/components/ui/motion';
import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Card, EmptyState, ErrorState, Loading, Segmented } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useActivityPrompts, useMyComments } from '@/lib/api/community';
import { errorMessage } from '@/lib/errors';
import { relativeTime } from '@/lib/format';
import type { FeedPrompt } from '@/types/db';

type Tab = 'saved' | 'votes' | 'comments';

export default function ActivityScreen() {
  const [tab, setTab] = useState<Tab>('saved');
  return (
    <Screen>
      <AppBar title="My activity" back />
      <View style={{ paddingHorizontal: 14, paddingBottom: 8 }}>
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'saved', label: 'Saved' },
            { value: 'votes', label: 'My votes' },
            { value: 'comments', label: 'Comments' },
          ]}
        />
      </View>
      {tab === 'comments' ? <Comments /> : <Prompts kind={tab} />}
    </Screen>
  );
}

function Prompts({ kind }: { kind: 'saved' | 'votes' }) {
  const router = useRouter();
  const q = useActivityPrompts(kind);
  const rows = q.data ?? [];
  const mine = (p: FeedPrompt) => p.poll_options.find((o) => o.id === p.my_vote)?.label;
  return (
    <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {q.isLoading ? <Loading /> : null}
      {q.error ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : null}
      {!q.isLoading && !q.error && rows.length === 0 ? (
        <EmptyState title={kind === 'saved' ? 'Nothing saved yet' : 'No votes yet'} message={kind === 'saved' ? 'Tap the bookmark on a prompt to keep it here.' : 'Vote on a prompt and it will show up here.'} />
      ) : null}
      {rows.map((p, i) => (
        <FadeRise key={p.id} index={i}>
          <Card onPress={() => router.push({ pathname: '/prompt/[id]', params: { id: p.id } })} style={{ gap: 4 }}>
            <Text size={14} weight="semibold" lineHeight={19}>
              {p.title}
            </Text>
            <Text size={11.5} color="muted">
              {p.is_open ? 'Live' : 'Closed'} · {p.vote_count} votes{mine(p) ? ` · You: ${mine(p)}` : ''}
            </Text>
          </Card>
        </FadeRise>
      ))}
    </Body>
  );
}

function Comments() {
  const router = useRouter();
  const q = useMyComments();
  const rows = q.data ?? [];
  return (
    <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {q.isLoading ? <Loading /> : null}
      {q.error ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : null}
      {!q.isLoading && !q.error && rows.length === 0 ? <EmptyState title="No comments yet" message="Join a discussion and your comments will be listed here." /> : null}
      {rows.map((c, i) => (
        <FadeRise key={c.id} index={i}>
          <Card onPress={() => router.push({ pathname: '/prompt/[id]', params: { id: c.prompt_id } })} style={{ gap: 4 }}>
            <Text size={11.5} color="muted" numberOfLines={1}>
              {c.prompt_title}
            </Text>
            {c.content ? (
              <Text size={13.5} lineHeight={19}>
                {c.content}
              </Text>
            ) : null}
            {(c.media ?? []).map((m) => (
              <MediaView key={m.id} item={m} />
            ))}
            {c.gif_url ? (
              <Image
                source={{ uri: c.gif_url }}
                accessibilityLabel="GIF"
                style={{ width: Math.min(240, c.gif_width ?? 240), aspectRatio: (c.gif_width ?? 1) / (c.gif_height ?? 1), borderRadius: 12, marginVertical: 4 }}
                contentFit="cover"
              />
            ) : null}
            <Text size={11} color="muted">
              {relativeTime(c.created_at)} · {c.upvotes_count} like{c.upvotes_count === 1 ? '' : 's'}
            </Text>
          </Card>
        </FadeRise>
      ))}
    </Body>
  );
}
