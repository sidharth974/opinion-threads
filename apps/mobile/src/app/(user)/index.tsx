import { useRouter } from 'expo-router';
import { Bell, Eye } from 'lucide-react-native';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';

import { PromptCard } from '@/components/prompt-card';
import { AppBar, Screen } from '@/components/ui/layout';
import { Chip, EmptyState, ErrorState, Loading, Switch } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { useCastVote, useCategories, useFeed } from '@/lib/api/feed';
import { useUpdateProfile } from '@/lib/api/profile';
import { useFeedRealtime } from '@/lib/api/threads';
import { errorMessage } from '@/lib/errors';
import { registerForPush } from '@/lib/push';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';
import type { FeedPrompt } from '@/types/db';

export default function FeedScreen() {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const { profile, isOwner, setViewAsUser } = useProfile();
  const [category, setCategory] = useState<string | null>(null);
  const [bell, setBell] = useState(false);

  const feed = useFeed(category);
  const categories = useCategories();
  const vote = useCastVote();
  const updateProfile = useUpdateProfile();
  useFeedRealtime();

  const prompts = useMemo<FeedPrompt[]>(() => feed.data?.pages.flat() ?? [], [feed.data]);
  const newToday = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return prompts.filter((p) => new Date(p.published_at) >= start).length;
  }, [prompts]);

  const open = useCallback((id: string) => router.push({ pathname: '/prompt/[id]', params: { id } }), [router]);
  const onVote = useCallback(
    (promptId: string, option: string) => {
      vote.mutate({ promptId, option }, { onError: (e) => toast.show(errorMessage(e), 'error') });
    },
    [vote, toast],
  );

  const togglePush = async (on: boolean) => {
    try {
      if (on) {
        const r = await registerForPush();
        if (r.result === 'denied') {
          toast.show('Notifications are blocked. Enable them in system settings.', 'error');
          return;
        }
        if (r.result === 'unsupported') toast.show('Push notifications need a physical device.', 'error');
      }
      updateProfile.mutate({ push_enabled: on });
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    }
  };

  return (
    <Screen>
      <AppBar
        title="Today"
        subtitle={newToday > 0 ? `${newToday} new prompt${newToday === 1 ? '' : 's'}` : 'Nothing new yet'}
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            {isOwner ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => setViewAsUser(false)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingLeft: 8, paddingRight: 10, borderRadius: 999, backgroundColor: withAlpha('#D1FE17', 0.12) }}>
                <Eye size={14} strokeWidth={1.8} color={colors.accentInk} />
                <Text size={11} color="accentInk">
                  Exit preview
                </Text>
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Notification settings" hitSlop={10} onPress={() => setBell(true)}>
              <Bell size={22} strokeWidth={1.8} color={colors.text} />
            </Pressable>
          </View>
        }
      />
      <FlatList
        data={prompts}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => <PromptCard prompt={item} onOpen={open} onVote={onVote} voting={vote.isPending && vote.variables?.promptId === item.id} />}
        ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
        contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 24 }}
        ListHeaderComponent={
          (categories.data?.length ?? 0) > 0 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 12 }}>
              <Chip label="All" selected={category === null} onPress={() => setCategory(null)} />
              {categories.data!.map((c) => (
                <Chip key={c} label={c} selected={category === c} onPress={() => setCategory(c)} />
              ))}
            </ScrollView>
          ) : undefined
        }
        refreshing={feed.isRefetching && !feed.isFetchingNextPage}
        onRefresh={() => void feed.refetch()}
        onEndReachedThreshold={0.6}
        onEndReached={() => {
          if (feed.hasNextPage && !feed.isFetchingNextPage) void feed.fetchNextPage();
        }}
        ListFooterComponent={feed.isFetchingNextPage ? <Loading /> : undefined}
        ListEmptyComponent={
          feed.isLoading ? (
            <Loading />
          ) : feed.error ? (
            <ErrorState message={errorMessage(feed.error)} onRetry={() => void feed.refetch()} />
          ) : (
            <EmptyState title="No prompts yet" message="New prompts appear here the moment they go live." />
          )
        }
      />

      <Sheet visible={bell} onClose={() => setBell(false)} title="New prompt notifications">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
          <Text size={13} color="muted" style={{ flex: 1 }} lineHeight={18}>
            Get a notification when a new prompt goes live.
          </Text>
          <Switch value={!!profile?.push_enabled} onValueChange={(v) => void togglePush(v)} accessibilityLabel="New prompt notifications" />
        </View>
      </Sheet>
    </Screen>
  );
}
