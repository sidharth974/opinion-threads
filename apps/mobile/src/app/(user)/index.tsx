import { type Href, useRouter } from 'expo-router';
import { Eye, Play, Search, SlidersHorizontal, X } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, TextInput, View } from 'react-native';

import { NotificationBell } from '@/components/notification-bell';
import { DiscussSheet } from '@/components/discuss-sheet';
import { PromptCard } from '@/components/prompt-card';
import { SpotlightBanner } from '@/components/spotlight-banner';
import { StreakButton } from '@/components/streak';
import { FadeRise } from '@/components/ui/motion';
import { AppBar, Screen } from '@/components/ui/layout';
import { Chip, EmptyState, ErrorState, Loading } from '@/components/ui/primitives';
import { Sheet } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { useCastVote, useCategories, useFeed, type FeedSort } from '@/lib/api/feed';
import { categoriesForInterests, FOR_YOU_PREFIX } from '@/lib/localize';
import { useFeedRealtime } from '@/lib/api/threads';
import { errorMessage } from '@/lib/errors';
import { useProfile } from '@/providers/profile-provider';
import { TourTarget, useTour } from '@/providers/tour-provider';
import { useTheme } from '@/theme/theme-provider';
import { fonts, withAlpha } from '@/theme/tokens';
import type { FeedPrompt } from '@/types/db';

export default function FeedScreen() {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const { isOwner, setViewAsUser, profile } = useProfile();
  const forYou = useMemo(() => ((profile?.followed_topics?.length ?? 0) > 0 ? profile!.followed_topics! : categoriesForInterests(profile?.interests)), [profile]);
  const forYouKey = `${FOR_YOU_PREFIX}${forYou.join(',')}`;
  const [category, setCategory] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [discuss, setDiscuss] = useState<FeedPrompt | null>(null);
  const [topics, setTopics] = useState(false);

  const { offer } = useTour();
  const [sort, setSort] = useState<FeedSort>('latest');
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query), 350);
    return () => clearTimeout(t);
  }, [query]);
  const feed = useFeed(category, sort, debounced);
  const categories = useCategories();
  const vote = useCastVote();
  useFeedRealtime();

  const prompts = useMemo<FeedPrompt[]>(() => feed.data?.pages.flat() ?? [], [feed.data]);
  const firstId = prompts[0]?.id ?? null;
  const ready = !feed.isLoading;
  useEffect(() => {
    if (ready) offer(firstId);
  }, [ready, firstId, offer]);
  const newToday = useMemo(() => {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    return prompts.filter((p) => new Date(p.published_at) >= start).length;
  }, [prompts]);

  const open = useCallback((id: string) => router.push({ pathname: '/prompt/[id]', params: { id } }), [router]);
  // Autoplay: the first post that is mostly on screen and has a video plays (muted), like Instagram.
  const viewability = useMemo(() => ({ itemVisiblePercentThreshold: 60 }), []);
  const onViewable = useCallback(({ viewableItems }: { viewableItems: { item: FeedPrompt; isViewable: boolean }[] }) => {
    const hit = viewableItems.find((v) => v.isViewable && v.item.is_open && (v.item.video_id || v.item.media[0]?.kind === 'video'));
    setActiveId(hit?.item.id ?? null);
  }, []);
  const onVote = useCallback(
    (promptId: string, option: string) => {
      vote.mutate({ promptId, option }, { onError: (e) => toast.show(errorMessage(e), 'error') });
    },
    [vote, toast],
  );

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
                accessibilityLabel="Exit preview"
                onPress={() => setViewAsUser(false)}
                hitSlop={8}
                style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: withAlpha(colors.accent, 0.16) }}>
                <Eye size={16} strokeWidth={1.9} color={colors.accentInk} />
              </Pressable>
            ) : null}
            <Pressable accessibilityRole="button" accessibilityLabel="Search" onPress={() => { setSearching((v) => !v); if (searching) setQuery(''); }} hitSlop={8}>
              {searching ? <X size={20} strokeWidth={1.8} color={colors.text} /> : <Search size={20} strokeWidth={1.8} color={colors.text} />}
            </Pressable>
            <TourTarget id="streak">
              <StreakButton />
            </TourTarget>
            <TourTarget id="bell">
              <NotificationBell />
            </TourTarget>
          </View>
        }
      />
      <FlatList
        data={prompts}
        keyExtractor={(p) => p.id}
        renderItem={({ item, index }) => {
          const card = <PromptCard prompt={item} active={item.id === activeId} onOpen={open} onVote={onVote} onDiscuss={() => setDiscuss(item)} voting={vote.isPending && vote.variables?.promptId === item.id} />;
          const el = index === 0 ? <TourTarget id="prompt">{card}</TourTarget> : card;
          return index < 7 ? <FadeRise index={index}>{el}</FadeRise> : el;
        }}
        viewabilityConfig={viewability}
        onViewableItemsChanged={onViewable}
        extraData={activeId}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        contentContainerStyle={{ paddingTop: 4, paddingBottom: 24 }}
        ListHeaderComponent={
          <View style={{ paddingHorizontal: 14 }}>
            <SpotlightBanner />
            {searching ? (
              <TextInput
                autoFocus
                value={query}
                onChangeText={setQuery}
                placeholder="Search polls…"
                placeholderTextColor={colors.muted}
                returnKeyType="search"
                style={{ height: 42, borderRadius: 14, paddingHorizontal: 14, marginBottom: 10, backgroundColor: colors.surface2, color: colors.text, fontFamily: fonts.regular, fontSize: 14 }}
              />
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 12 }}>
              <View style={{ flex: 1, flexDirection: 'row', padding: 4, borderRadius: 999, backgroundColor: colors.surface2 }}>
                {([['latest', 'Latest'], ['trending', '🔥 Trending'], ['heated', '⚡ Heated']] as const).map(([id, label]) => (
                  <Pressable
                    key={id}
                    accessibilityRole="button"
                    onPress={() => setSort(id)}
                    style={{ flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 999, backgroundColor: sort === id ? colors.accent : 'transparent' }}>
                    <Text size={12} weight={sort === id ? 'semibold' : 'regular'} color={sort === id ? 'onAccent' : 'muted'} numberOfLines={1}>
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <TourTarget id="filters">
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Topics"
                  onPress={() => setTopics(true)}
                  style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface2 }}>
                  <SlidersHorizontal size={18} strokeWidth={1.8} color={colors.text} />
                  {category ? <View style={{ position: 'absolute', top: 8, right: 8, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.surface2 }} /> : null}
                </Pressable>
              </TourTarget>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Watch videos"
                onPress={() => router.push('/watch' as Href)}
                style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface2 }}>
                <Play size={16} strokeWidth={2} color={colors.text} fill={colors.text} />
              </Pressable>
            </View>
            {category ? (
              <Pressable onPress={() => setCategory(null)} style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 12, paddingVertical: 6, paddingLeft: 12, paddingRight: 8, borderRadius: 999, backgroundColor: withAlpha(colors.accent, 0.16) }}>
                <Text size={12} weight="semibold" color="accentInk">
                  {category === forYouKey ? '✨ For you' : category}
                </Text>
                <X size={13} strokeWidth={2} color={colors.accentInk} />
              </Pressable>
            ) : null}
          </View>
        }
        refreshing={feed.isRefetching && !feed.isFetchingNextPage}
        onRefresh={() => {
          void feed.refetch();
          void categories.refetch();
        }}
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
            <EmptyState title={debounced ? 'No matches' : 'No prompts yet'} message={debounced ? 'Try a different word.' : sort === 'heated' ? 'No near-even debates right now.' : 'New prompts appear here the moment they go live.'} />
          )
        }
      />
      <Sheet visible={topics} onClose={() => setTopics(false)} title="Topics">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 }}>
          <Chip label="All" selected={category === null} onPress={() => { setCategory(null); setTopics(false); }} />
          {forYou.length > 0 ? <Chip label="✨ For you" selected={category === forYouKey} onPress={() => { setCategory(forYouKey); setTopics(false); }} /> : null}
          {(categories.data ?? []).map((c) => (
            <Chip key={c} label={c} selected={category === c} onPress={() => { setCategory(c); setTopics(false); }} />
          ))}
        </View>
      </Sheet>
      {discuss ? (
        <DiscussSheet
          prompt={discuss}
          onClose={() => setDiscuss(null)}
          onJoin={() => {
            const id = discuss.id;
            setDiscuss(null);
            open(id);
          }}
        />
      ) : null}
    </Screen>
  );
}
