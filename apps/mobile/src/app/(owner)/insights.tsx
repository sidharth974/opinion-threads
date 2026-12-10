import { useRouter } from 'expo-router';
import { Sparkles } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

import { PollBars } from '@/components/poll-bars';
import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Card, EmptyState, ErrorState, Loading } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useInsights, useInsightsPrompts, useTopComments, useVoteTimeseries } from '@/lib/api/owner';
import { errorMessage } from '@/lib/errors';
import { compactNumber } from '@/lib/format';
import { buildShareSeries } from '@/lib/insights';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';

function ShiftChart({ series, count, height = 70 }: { series: { shares: number[] }[]; count: number; height?: number }) {
  const { colors } = useTheme();
  const [w, setW] = useState(0);
  const pad = 4;
  const lines = useMemo(() => {
    if (w === 0 || series.length < 2) return [];
    const max = Math.max(0.0001, ...series.flatMap((p) => p.shares));
    const top = Math.min(1, max * 1.15);
    return Array.from({ length: count }, (_, i) =>
      series
        .map((p, j) => `${(j / (series.length - 1)) * w},${pad + (1 - p.shares[i] / top) * (height - pad * 2)}`)
        .join(' '),
    );
  }, [series, count, w, height]);

  return (
    <View onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height, marginTop: 6 }}>
      {series.length < 2 ? (
        <Text size={11} color="muted">Not enough activity yet to show a trend.</Text>
      ) : (
        <Svg width={w} height={height}>
          {lines.map((pts, i) => (
            <Polyline key={i} points={pts} fill="none" stroke={colors.stance[i % colors.stance.length]} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          ))}
        </Svg>
      )}
    </View>
  );
}

export default function InsightsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const prompts = useInsightsPrompts();
  const [picked, setPromptId] = useState<string | null>(null);
  const [includeOwner, setIncludeOwner] = useState(true);
  const [picker, setPicker] = useState(false);

  const promptId = picked ?? prompts.data?.[0]?.id ?? null;

  const insights = useInsights(promptId, includeOwner);
  const series = useVoteTimeseries(promptId, includeOwner);
  const top = useTopComments(promptId);

  const data = insights.data;
  const options = useMemo(() => data?.options ?? [], [data]);
  const shareSeries = useMemo(() => buildShareSeries(series.data ?? [], options.map((o) => o.id)), [series.data, options]);
  const current = prompts.data?.find((p) => p.id === promptId);

  const refreshing = insights.isRefetching || top.isRefetching;
  const refresh = () => {
    void insights.refetch();
    void series.refetch();
    void top.refetch();
  };

  const topRows = top.data ?? [];

  return (
    <Screen>
      <AppBar title="Insights" subtitle={current?.title ?? (prompts.isLoading ? '' : 'No prompts yet')} onSubtitlePress={prompts.data?.length ? () => setPicker(true) : undefined} />
      {prompts.isLoading ? (
        <Loading />
      ) : !prompts.data || prompts.data.length === 0 ? (
        <EmptyState title="No insights yet" message="Insights appear once a prompt has been published." />
      ) : (
        <Body gap={10} refreshing={refreshing} onRefresh={refresh}>
          {insights.error ? <ErrorState message={errorMessage(insights.error)} onRetry={() => void insights.refetch()} /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Card onPress={() => router.push({ pathname: '/stat-list', params: { kind: 'votes_prompt', promptId: promptId ?? '' } })} style={{ flex: 1, padding: 12 }}>
              <Text size={24} weight="semibold">{data ? compactNumber(data.total_votes) : '–'}</Text>
              <Text size={11} color="muted">Votes</Text>
            </Card>
            <Card onPress={() => router.push({ pathname: '/stat-list', params: { kind: 'active_prompt', promptId: promptId ?? '' } })} style={{ flex: 1, padding: 12 }}>
              <Text size={24} weight="semibold">{data ? compactNumber(data.active_users) : '–'}</Text>
              <Text size={11} color="muted">Active users</Text>
            </Card>
          </View>

          <Card>
            <Text size={13} weight="semibold" style={{ marginBottom: 8 }}>Vote share</Text>
            <PollBars options={options.map((o) => ({ id: o.id, label: o.label, votes: o.votes }))} showResults />
          </Card>

          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text size={13} weight="semibold">Opinion shift</Text>
              <Text size={11} color="muted">last 24h</Text>
            </View>
            <ShiftChart series={shareSeries} count={options.length} />
            {shareSeries.length >= 2 ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 }}>
                {options.map((o, i) => (
                  <View key={o.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.stance[i % colors.stance.length] }} />
                    <Text size={10} color="muted">{o.label}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </Card>

          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text size={13} weight="semibold">Discussion brief</Text>
              <Pressable
                accessibilityRole="button"
                disabled={top.isFetching}
                onPress={() => void top.refetch()}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingLeft: 8, paddingRight: 10, borderRadius: 999, backgroundColor: withAlpha('#D1FE17', 0.12) }}>
                <Sparkles size={14} strokeWidth={1.8} color={colors.accentInk} />
                <Text size={11} color="accentInk">{top.isFetching ? 'Updating…' : 'Refresh'}</Text>
              </Pressable>
            </View>
            {top.isLoading ? (
              <Loading />
            ) : top.error ? (
              <Text size={12.5} color="danger" style={{ marginTop: 8 }}>{errorMessage(top.error)}</Text>
            ) : topRows.length === 0 ? (
              <Text size={12.5} color="muted" lineHeight={18} style={{ marginTop: 8 }}>No comments yet.</Text>
            ) : (
              <View style={{ marginTop: 8, gap: 10 }}>
                <Text size={10} color="muted">Most upvoted comments on each side</Text>
                {options.map((o, i) => {
                  const rows = topRows.filter((r) => r.stance === o.id);
                  if (rows.length === 0) return null;
                  return (
                    <View key={o.id} style={{ gap: 4 }}>
                      <Text size={12.5} weight="bold" style={{ color: colors.stance[i % colors.stance.length] }}>{o.label}</Text>
                      {rows.map((r) => (
                        <Text key={r.id} size={12.5} color="muted" lineHeight={18} numberOfLines={3}>
                          “{r.content}” <Text size={11} color="muted">· ▲ {r.upvotes}</Text>
                        </Text>
                      ))}
                    </View>
                  );
                })}
              </View>
            )}
          </Card>

          <Pressable accessibilityRole="switch" accessibilityState={{ checked: includeOwner }} onPress={() => setIncludeOwner((v) => !v)}>
            <Text size={11} color="muted" lineHeight={15}>
              {includeOwner ? 'Includes your own activity' : 'Excludes your own activity'} · <Text size={11} color="accentInk">toggle</Text>
            </Text>
          </Pressable>
        </Body>
      )}

      <Sheet visible={picker} onClose={() => setPicker(false)} title="Choose a prompt">
        {(prompts.data ?? []).map((p) => (
          <SheetAction key={p.id} label={p.title} selected={p.id === promptId} subtitle={p.status === 'archived' ? 'Archived' : 'Live'} onPress={() => { setPromptId(p.id); setPicker(false); }} />
        ))}
      </Sheet>
    </Screen>
  );
}
