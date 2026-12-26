import { View } from 'react-native';

import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Badge, Button, Card, EmptyState, ErrorState, Loading, Note, Switch } from '@/components/ui/primitives';
import { Tag, Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { useAppConfig } from '@/lib/api/profile';
import { useFeedbackInbox, useMarkFeedbackRead, useSetFeedbackEnabled } from '@/lib/api/feedback';
import { errorMessage } from '@/lib/errors';
import { relativeTime } from '@/lib/format';

const KIND: Record<string, string> = { idea: '💡 Idea', bug: '🐞 Problem', praise: '❤️ Love it', other: 'Other' };

/** Owner: everything members sent from the in-app feedback form (also emailed when a Resend key is configured). */
export default function FeedbackInboxScreen() {
  const toast = useToast();
  const q = useFeedbackInbox();
  const read = useMarkFeedbackRead();
  const enabled = useSetFeedbackEnabled();
  const config = useAppConfig().data;
  const rows = q.data ?? [];
  return (
    <Screen>
      <AppBar title="Feedback" back />
      <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1 }}>
            <Text size={14} weight="semibold">
              Feedback form
            </Text>
            <Note>{config?.feedback_enabled ? 'On. Members see “Send feedback” in Profile.' : 'Off. The form is hidden from members.'}</Note>
          </View>
          <Switch value={config?.feedback_enabled ?? true} accessibilityLabel="Feedback form" onValueChange={(v) => enabled.mutate(v, { onError: (e) => toast.show(errorMessage(e), 'error') })} />
        </Card>
        {q.isLoading ? <Loading /> : null}
        {q.error ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : null}
        {!q.isLoading && !q.error && rows.length === 0 ? <EmptyState title="No feedback yet" message="Messages from the in-app form appear here." /> : null}
        {rows.map((f) => (
          <Card key={f.id} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Tag>
                {KIND[f.kind] ?? f.kind}
                {f.rating ? ` · ${'★'.repeat(f.rating)}` : ''}
              </Tag>
              {f.status === 'new' ? <Badge label="New" tone="pub" /> : null}
              <Text size={11} color="muted" style={{ marginLeft: 'auto' }}>
                {relativeTime(f.created_at)}
              </Text>
            </View>
            <Text size={13.5} lineHeight={19} selectable>
              {f.message}
            </Text>
            <Text size={11} color="muted">
              {f.user_label ?? 'Unknown'}
              {f.user_email ? ` · ${f.user_email}` : ''} · v{f.app_version ?? '?'} {f.platform ?? ''}
              {f.emailed ? ' · emailed' : ''}
            </Text>
            {f.status === 'new' ? <Button label="Mark as read" variant="outline" compact onPress={() => read.mutate(f.id)} /> : null}
          </Card>
        ))}
      </Body>
    </Screen>
  );
}
