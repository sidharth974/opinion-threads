import { useRouter } from 'expo-router';
import { MessageSquare, X } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PollBars } from '@/components/poll-bars';
import { EmptyState, ErrorState, Loading } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { VideoPlayer, useVideoHeight } from '@/components/video-player';
import { useCastVote, useWatchFeed } from '@/lib/api/feed';
import { useLocalized } from '@/lib/localize';
import { errorMessage } from '@/lib/errors';
import type { FeedPrompt } from '@/types/db';

function Page({ p: rawP, height, active, onVote, voting, onOpen }: { p: FeedPrompt; height: number; active: boolean; onVote: (id: string, o: string) => void; voting: boolean; onOpen: () => void }) {
  const p = useLocalized(rawP);
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const vh = useVideoHeight(width, !!p.video_short);
  return (
    <View style={{ height, backgroundColor: '#000', paddingTop: insets.top + 8 }}>
      <View style={{ height: vh, maxHeight: height * 0.62 }}>
        {active && p.video_id ? <VideoPlayer videoId={p.video_id} short={!!p.video_short} poster={p.cover_url} autoPlay startMuted={false} /> : null}
      </View>
      <View style={{ flex: 1, paddingHorizontal: 16, paddingTop: 12, gap: 10 }}>
        <Text size={16} weight="semibold" lineHeight={21} numberOfLines={2} style={{ color: '#fff' }}>
          {p.title}
        </Text>
        <PollBars options={p.poll_options} myVote={p.my_vote} showResults={false} disabled={voting} onSelect={(id) => onVote(p.id, id)} />
        <Pressable accessibilityRole="button" accessibilityLabel="Open discussion" onPress={onOpen} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 }}>
          <MessageSquare size={16} strokeWidth={1.8} color="#fff" />
          <Text size={13} style={{ color: '#fff' }}>
            {p.comment_count} · Discuss
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

/** Full-screen vertical pager of video polls (swipe up for the next one). */
export default function WatchScreen() {
  const router = useRouter();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const q = useWatchFeed();
  const vote = useCastVote();
  const [activeId, setActiveId] = useState<string | null>(null);
  const viewability = useMemo(() => ({ itemVisiblePercentThreshold: 70 }), []);
  const onViewable = useCallback(({ viewableItems }: { viewableItems: { item: FeedPrompt; isViewable: boolean }[] }) => {
    const hit = viewableItems.find((v) => v.isViewable);
    if (hit) setActiveId(hit.item.id);
  }, []);
  const data = q.data ?? [];
  const current = activeId ?? data[0]?.id ?? null;

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {q.isLoading ? <Loading /> : null}
      {q.error ? <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} /> : null}
      {!q.isLoading && !q.error && data.length === 0 ? <EmptyState title="No videos right now" message="Video polls show up here as they go live." /> : null}
      <FlatList
        data={data}
        keyExtractor={(p) => p.id}
        pagingEnabled
        snapToInterval={height}
        decelerationRate="fast"
        showsVerticalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
        windowSize={3}
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        viewabilityConfig={viewability}
        onViewableItemsChanged={onViewable}
        extraData={current}
        renderItem={({ item }) => (
          <Page
            p={item}
            height={height}
            active={item.id === current}
            voting={vote.isPending && vote.variables?.promptId === item.id}
            onVote={(id, option) => vote.mutate({ promptId: id, option }, { onError: (e) => toast.show(errorMessage(e), 'error') })}
            onOpen={() => router.push({ pathname: '/prompt/[id]', params: { id: item.id } })}
          />
        )}
      />
      <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => router.back()} hitSlop={10} style={{ position: 'absolute', top: insets.top + 10, left: 14, width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}>
        <X size={18} color="#fff" />
      </Pressable>
    </View>
  );
}
