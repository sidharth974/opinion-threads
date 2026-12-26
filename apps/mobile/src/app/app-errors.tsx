import { View } from 'react-native';

import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Card, EmptyState, ErrorState, Loading } from '@/components/ui/primitives';
import { Tag, Text } from '@/components/ui/text';
import { useClientErrors } from '@/lib/api/owner';
import { errorMessage } from '@/lib/errors';
import { relativeTime } from '@/lib/format';

/** Owner: recent uncaught errors reported by members' devices. */
export default function AppErrorsScreen() {
  const q = useClientErrors();
  return (
    <Screen>
      <AppBar title="App errors" back />
      <Body refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        {q.isLoading ? <Loading /> : null}
        {q.error ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : null}
        {q.data && q.data.length === 0 ? <EmptyState title="No errors reported" message="Crashes and uncaught errors from devices show up here." /> : null}
        {(q.data ?? []).map((e) => (
          <Card key={e.id} style={{ gap: 4 }}>
            <Tag>
              {e.platform ?? '?'} · v{e.app_version ?? '?'} · {relativeTime(e.created_at)}
              {e.context ? ` · ${e.context}` : ''}
            </Tag>
            <Text size={13} weight="semibold">
              {e.message}
            </Text>
            {e.stack ? (
              <View>
                <Text size={10.5} color="muted" numberOfLines={6} selectable>
                  {e.stack}
                </Text>
              </View>
            ) : null}
            <Text size={11} color="muted">
              {e.user_label ?? 'Unknown user'}
            </Text>
          </Card>
        ))}
      </Body>
    </Screen>
  );
}
