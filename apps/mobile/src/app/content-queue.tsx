import { Image } from 'expo-image';
import { Minus, Plus } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Badge, Button, Card, EmptyState, ErrorState, Loading, Note, Switch } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { useContentActions, useContentDrafts, useContentHealth, useContentOverview, useContentSources } from '@/lib/api/owner';
import { errorMessage } from '@/lib/errors';
import { relativeTime } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';

/** Owner: control the automated content pipeline (pause, daily cap, upcoming polls, sources). */
export default function ContentQueueScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const ov = useContentOverview();
  const drafts = useContentDrafts();
  const sources = useContentSources();
  const health = useContentHealth();
  const { setting, reject, source } = useContentActions();
  const o = ov.data;
  const err = (e: unknown) => toast.show(errorMessage(e), 'error');

  const refreshing = ov.isRefetching || drafts.isRefetching || sources.isRefetching;
  const refresh = () => {
    void ov.refetch();
    void drafts.refetch();
    void sources.refetch();
    void health.refetch();
  };

  return (
    <Screen>
      <AppBar title="Auto content" back />
      <Body refreshing={refreshing} onRefresh={refresh}>
        {ov.isLoading ? <Loading /> : null}
        {ov.error ? <ErrorState message={errorMessage(ov.error)} onRetry={() => void ov.refetch()} /> : null}
        {health.data ? (() => {
          const h = health.data;
          const problems = [
            h.tick_failures_1h > 0 ? `Publisher errors in the last hour (${h.tick_failures_1h}): ${h.last_tick_error ?? ''}` : null,
            h.hours_since_last !== null && h.hours_since_last > 12 ? `No auto post for ${Math.round(h.hours_since_last)} h` : null,
            h.drafts_ready + h.drafts_pending === 0 && h.stock_left === 0 ? 'Nothing queued and no stock left' : null,
            h.last_write_error ? `Writer error: ${h.last_write_error}` : null,
            h.sources_failing > 0 ? `${h.sources_failing} source${h.sources_failing === 1 ? '' : 's'} failing` : null,
          ].filter(Boolean) as string[];
          return (
            <Card style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: problems.length ? colors.danger : colors.ok }} />
                <Text size={14} weight="semibold">
                  {problems.length ? 'Needs attention' : 'Healthy'}
                </Text>
                <Text size={11} color="muted" style={{ marginLeft: 'auto' }}>
                  Last post {h.last_auto_at ? relativeTime(h.last_auto_at) : 'never'}
                </Text>
              </View>
              {problems.map((p) => (
                <Text key={p} size={12} color="danger" lineHeight={17}>
                  • {p}
                </Text>
              ))}
              {problems.length === 0 ? <Note>Posting on schedule. Collector last ran {h.last_collect ? relativeTime(h.last_collect) : 'never'}. You get an alert if it stalls.</Note> : null}
            </Card>
          );
        })() : null}
        {o ? (
          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text size={14} weight="semibold">
                  Automatic posting
                </Text>
                <Note>{o.enabled ? 'On. Polls are collected, written and published for you.' : 'Paused. Nothing new is posted.'}</Note>
              </View>
              <Switch value={o.enabled} accessibilityLabel="Automatic posting" onValueChange={(v) => setting.mutate({ key: 'content_enabled', value: v }, { onError: err })} />
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {[
                [`${o.published_today}/${o.daily_cap}`, 'Posted today'],
                [String(o.queued), 'Queued'],
                [String(o.new_items), 'New topics'],
                [String(o.stock_left), 'Stock left'],
              ].map(([v, l]) => (
                <View key={l} style={{ flex: 1, backgroundColor: colors.surface2, borderRadius: 12, paddingVertical: 8, alignItems: 'center' }}>
                  <Text size={16} weight="semibold">
                    {v}
                  </Text>
                  <Text size={10} color="muted">
                    {l}
                  </Text>
                </View>
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text size={13} style={{ flex: 1 }}>
                Most polls per day
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Fewer per day" onPress={() => setting.mutate({ key: 'content_daily_cap', value: Math.max(1, o.daily_cap - 1) }, { onError: err })} style={{ padding: 8, borderRadius: 999, backgroundColor: colors.surface2 }}>
                <Minus size={16} color={colors.text} />
              </Pressable>
              <Text size={15} weight="semibold" style={{ minWidth: 26, textAlign: 'center' }}>
                {o.daily_cap}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="More per day" onPress={() => setting.mutate({ key: 'content_daily_cap', value: Math.min(50, o.daily_cap + 1) }, { onError: err })} style={{ padding: 8, borderRadius: 999, backgroundColor: colors.surface2 }}>
                <Plus size={16} color={colors.text} />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <Text size={13}>Publish without my review</Text>
                <Note>Off: new polls wait as pending instead of going live.</Note>
              </View>
              <Switch value={o.auto_publish} accessibilityLabel="Publish without review" onValueChange={(v) => setting.mutate({ key: 'content_auto_publish', value: v }, { onError: err })} />
            </View>
            <Text size={10.5} color="muted">
              {o.last_collect ? `Last topic check ${relativeTime(o.last_collect)}` : 'No topic check has run yet'} · {o.sources_on} sources on. If recent polls get few votes the app posts fewer automatically.
            </Text>
          </Card>
        ) : null}

        <Text size={13} weight="semibold" style={{ marginTop: 4 }}>
          Coming up
        </Text>
        {drafts.isLoading ? <Loading /> : null}
        {!drafts.isLoading && (drafts.data?.length ?? 0) === 0 ? (
          <EmptyState title="Nothing queued" message="New polls are drafted hourly once the AI key is set. The stock list covers quiet days." />
        ) : null}
        {(drafts.data ?? []).map((d) => (
          <Card key={d.id} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {d.cover_url ? <Image source={{ uri: d.cover_url }} contentFit="cover" style={{ width: 64, height: 40, borderRadius: 8, backgroundColor: colors.surface2 }} /> : null}
              <View style={{ flex: 1 }}>
                <Text size={13.5} weight="semibold" lineHeight={18}>
                  {d.title}
                </Text>
                <Text size={11} color="muted" numberOfLines={1}>
                  {d.poll_options.map((p) => p.label).join(' · ')}
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Badge label={d.origin === 'stock' ? 'Stock' : 'AI'} tone="own" />
              {d.category ? <Badge label={d.category} tone="warn" /> : null}
              {d.video_id ? <Badge label="Video" tone="pub" /> : null}
              <View style={{ flex: 1 }} />
              <Button label="Reject" variant="outline" danger compact onPress={() => reject.mutate(d.id, { onError: err })} />
            </View>
          </Card>
        ))}

        <Text size={13} weight="semibold" style={{ marginTop: 8 }}>
          Sources
        </Text>
        {sources.isLoading ? <Loading /> : null}
        <Card style={{ paddingVertical: 4 }}>
          {(sources.data ?? []).map((s, i, a) => (
            <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: i === a.length - 1 ? 0 : 1, borderBottomColor: colors.border }}>
              <View style={{ flex: 1 }}>
                <Text size={13} numberOfLines={1}>
                  {s.name}
                </Text>
                <Text size={10.5} color={s.last_error ? 'danger' : 'muted'} numberOfLines={1}>
                  {s.last_error ? s.last_error : `${s.kind === 'youtube_channel' ? 'YouTube' : s.kind}${s.category ? ` · ${s.category}` : ''}${s.last_fetched_at ? ` · ${relativeTime(s.last_fetched_at)}` : ''}`}
                </Text>
              </View>
              <Switch value={s.enabled} accessibilityLabel={`${s.name} on or off`} onValueChange={(v) => source.mutate({ id: s.id, enabled: v }, { onError: err })} />
            </View>
          ))}
        </Card>
      </Body>
    </Screen>
  );
}
