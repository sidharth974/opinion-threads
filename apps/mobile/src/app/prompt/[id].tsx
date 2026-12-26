import { useLocalSearchParams } from 'expo-router';
import { Ban, Bookmark, EyeOff, Flag, Pencil, Share2, Trash2, Archive, Eye, FileText, ImageIcon, Video as VideoIcon } from 'lucide-react-native';
import { type ElementRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Pressable, Share, TextInput, View } from 'react-native';
import { showAlert } from '@/components/ui/dialog';

import { AnimatedEmoji } from '@/components/animated-emoji';
import { ArticleCard } from '@/components/article-card';
import { Comment } from '@/components/comment';
import { ShareCard, shareCardImage } from '@/components/share-card';
import { SteelmanSheet } from '@/components/steelman-sheet';
import { MediaView } from '@/components/media-view';
import { PromptCover } from '@/components/prompt-cover';
import { CommentInput } from '@/components/comment-input';
import { PollBars } from '@/components/poll-bars';
import { GifPicker } from '@/components/gif-picker';
import type { Gif } from '@/lib/api/gifs';
import { PredictRow } from '@/components/predict-row';
import { Button, EmptyState, ErrorState, Loading, Note } from '@/components/ui/primitives';
import { AppBar, Screen } from '@/components/ui/layout';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { useBookmarkIds, usePrediction, useSubmitPrediction, useToggleBookmark } from '@/lib/api/community';
import { useCastVote, usePrompt, usePromptResults } from '@/lib/api/feed';
import { useAppConfig } from '@/lib/api/profile';
import { useSetThreadHidden, useSetUserBan, useTopComments } from '@/lib/api/owner';
import {
  useAppealThread,
  useArchivePrompt,
  useAuthorNames,
  useDeleteThread,
  useEditThread,
  usePostSteelman,
  usePostThread,
  useReportThread,
  useThreadRealtime,
  useThreads,
  useReact,
  useToggleUpvote,
} from '@/lib/api/threads';
import { REACTIONS } from '@/lib/emoji';
import { errorMessage } from '@/lib/errors';
import { useAttachments, type PickMode } from '@/lib/media';
import { dayTimeLabel, formatBytes } from '@/lib/format';
import { buildThreadTree, flattenTree, type FlatThread, type ThreadNode } from '@/lib/threads';
import { useLocalized } from '@/lib/localize';
import { useProfile } from '@/providers/profile-provider';
import { TourTarget } from '@/providers/tour-provider';
import { percentages } from '@/lib/polls';
import { useTheme } from '@/theme/theme-provider';
import { fonts } from '@/theme/tokens';
import { REPORT_REASONS, type ReportReason } from '@/types/db';

const REASON_LABEL: Record<ReportReason, string> = {
  spam: 'Spam',
  harassment: 'Harassment or hate',
  nsfw: 'Sexual or explicit content',
  violence: 'Violence or threats',
  other: 'Something else',
};

function winnerId(results: { option_id: string; votes: number | string }[]) {
  return [...results].sort((a, b) => Number(b.votes) - Number(a.votes))[0]?.option_id;
}

export default function ThreadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const promptId = String(id);
  const { colors } = useTheme();
  const toast = useToast();
  const { isOwner, viewAsUser } = useProfile();
  const moderating = isOwner && !viewAsUser;

  const promptQ = usePrompt(promptId);
  const threadsQ = useThreads(promptId);
  const configQ = useAppConfig();
  const config = configQ.data!;
  useThreadRealtime(promptId);

  const prompt = useLocalized(promptQ.data);
  const open = !!prompt?.is_open;
  const archived = prompt?.status === 'archived';
  const resultsQ = usePromptResults(promptId, !!prompt && (!!prompt.my_vote || archived || moderating), open);

  const vote = useCastVote();
  const bookmarks = useBookmarkIds();
  const toggleBm = useToggleBookmark();
  const prediction = usePrediction(promptId);
  const predict = useSubmitPrediction(promptId);
  const topQ = useTopComments(archived ? promptId : null, 2);
  const post = usePostThread(promptId);
  const upvote = useToggleUpvote(promptId);
  const react = useReact(promptId);
  const [reactFor, setReactFor] = useState<ThreadNode | null>(null);
  const edit = useEditThread(promptId);
  const del = useDeleteThread(promptId);
  const report = useReportThread();
  const hide = useSetThreadHidden();
  const ban = useSetUserBan();
  const archive = useArchivePrompt();

  const listRef = useRef<FlatList<FlatThread>>(null);
  const scrollToId = useRef<string | null>(null);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ThreadNode | null>(null);
  const [gif, setGif] = useState<Gif | null>(null);
  const [gifOpen, setGifOpen] = useState(false);
  const inputRef = useRef<ElementRef<typeof TextInput>>(null);
  const [menu, setMenu] = useState<ThreadNode | null>(null);
  const [steelOpen, setSteelOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const cardRef = useRef<import('react-native-svg').default>(null);
  const steelman = usePostSteelman(promptId);
  const appeal = useAppealThread(promptId);
  const [reporting, setReporting] = useState<ThreadNode | null>(null);
  const [editing, setEditing] = useState<ThreadNode | null>(null);
  const [editText, setEditText] = useState('');
  const [promptMenu, setPromptMenu] = useState(false);

  const att = useAttachments('thread', config);
  const [addOpen, setAddOpen] = useState(false);

  const rows = threadsQ.data;
  const flat = useMemo<FlatThread[]>(() => flattenTree(buildThreadTree(rows ?? [])), [rows]);
  // After sending, bring the new comment into view above the keyboard once it appears in the list.
  useEffect(() => {
    const target = scrollToId.current;
    if (!target) return;
    const index = flat.findIndex((f) => f.node.id === target);
    if (index < 0) return;
    scrollToId.current = null;
    const t = setTimeout(() => listRef.current?.scrollToIndex({ index, viewPosition: 0.5, animated: true }), 80);
    return () => clearTimeout(t);
  }, [flat]);
  const authorIds = useMemo(() => (rows ?? []).map((r) => r.author_id).filter((x): x is string => !!x), [rows]);
  const names = useAuthorNames(promptId, authorIds, moderating).data;

  const options = prompt?.poll_options ?? [];
  const results = resultsQ.data;
  const barOptions = options.map((o) => ({
    id: o.id,
    label: o.label,
    votes: results?.find((r) => r.option_id === o.id)?.votes ?? 0,
  }));

  const needsVote = config.require_vote_to_comment && !prompt?.my_vote;
  const commentsOn = config.comments_enabled || isOwner;
  const canComment = !!prompt && prompt.status === 'published' && commentsOn && !needsVote;

  const onVote = useCallback(
    (option: string) => {
      if (!prompt || !open || option === prompt.my_vote) return;
      vote.mutate({ promptId, option }, { onError: (e) => toast.show(errorMessage(e), 'error') });
    },
    [prompt, open, vote, promptId, toast],
  );

  const send = () => {
    const content = text.trim();
    if ((!content && !gif) || att.uploading) return;
    post.mutate(
      { parentId: replyTo?.id ?? null, content, mediaIds: att.mediaIds, gif },
      {
        onSuccess: (newId) => {
          scrollToId.current = newId;
          setText('');
          setReplyTo(null);
          setGif(null);
          att.reset();
        },
        onError: (e) => toast.show(errorMessage(e), 'error'),
      },
    );
  };

  const pick = async (mode: PickMode) => {
    setAddOpen(false);
    const remaining =
      mode === 'image'
        ? config.max_images_per_comment - att.imageCount
        : mode === 'video'
          ? config.max_videos_per_comment - att.videoCount
          : config.max_files_per_comment - att.fileCount;
    if (remaining <= 0) {
      showAlert(
        'Attachment limit reached',
        mode === 'image'
          ? `A comment can have up to ${config.max_images_per_comment} images.`
          : mode === 'video'
            ? `A comment can have ${config.max_videos_per_comment} video.`
            : `A comment can have up to ${config.max_files_per_comment} files.`,
        [{ text: 'OK' }],
      );
      return;
    }
    try {
      const err = await att.add(mode, remaining);
      if (err) toast.show(err, 'error');
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    }
  };

  const confirmDelete = (n: ThreadNode) =>
    showAlert('Delete comment?', 'This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => del.mutate(n.id, { onError: (e) => toast.show(errorMessage(e), 'error') }) },
    ]);

  const confirmBan = (n: ThreadNode) => {
    if (!n.author_id) return;
    showAlert('Ban this user?', `${names?.[n.author_id] ?? 'This user'} will no longer be able to vote or comment.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Ban user',
        style: 'destructive',
        onPress: () => ban.mutate({ userId: n.author_id!, banned: true, reason: 'Banned from thread' }, { onSuccess: () => toast.show('User banned'), onError: (e) => toast.show(errorMessage(e), 'error') }),
      },
    ]);
  };

  const renderItem = useCallback(
    ({ item }: { item: FlatThread }) => (
      <Comment
        node={item.node}
        level={item.level}
        options={options}
        realName={moderating && item.node.author_id ? names?.[item.node.author_id] : undefined}
        canReply={canComment}
        onUpvote={(tid) => {
          if (item.node.id === tid && item.node.is_mine) return toast.show('You can’t like your own comment, but you can react to it.', 'info');
          upvote.mutate(tid, { onError: (e) => toast.show(errorMessage(e), 'error') });
        }}
        onReact={(tid, reaction) => react.mutate({ threadId: tid, reaction }, { onError: (e) => toast.show(errorMessage(e), 'error') })}
        onPickReaction={setReactFor}
        onReply={(n) => {
          setReplyTo(n);
          setTimeout(() => inputRef.current?.focus(), 50);
        }}
        onMore={setMenu}
        onAppeal={(n) =>
          showAlert('Appeal this removal?', 'The owner will take another look at your comment.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Appeal', onPress: () => appeal.mutate({ threadId: n.id }, { onSuccess: () => toast.show('Appeal sent'), onError: (e) => toast.show(errorMessage(e), 'error') }) },
          ])
        }
        tourReact={item.node.id === flat[0]?.node.id}
      />
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [options, moderating, names, canComment, flat[0]?.node.id],
  );

  if (promptQ.isLoading) {
    return (
      <Screen>
        <AppBar title="Thread" back titleSize={15} />
        <Loading />
      </Screen>
    );
  }
  if (promptQ.error || !prompt) {
    return (
      <Screen>
        <AppBar title="Thread" back titleSize={15} />
        {promptQ.error ? <ErrorState message={errorMessage(promptQ.error)} onRetry={() => void promptQ.refetch()} /> : <EmptyState title="Prompt not found" message="It may have been removed or is not published yet." />}
      </Screen>
    );
  }

  const saved = (bookmarks.data ?? []).includes(promptId);
  const sharePrompt = async () => {
    const pcts = results ? percentages(results.map((r) => Number(r.votes))) : null;
    const lines = prompt.poll_options.map((o, i) => `${o.label}${pcts ? `: ${pcts[i]}%` : ''}`);
    try {
      await Share.share({ message: `${prompt.title}\n${lines.join('\n')}\n\nJoin the debate on Opinion Threads: https://sidharth974.github.io/opinion-threads/p.html?id=${promptId}` });
    } catch {
      /* dismissed */
    }
  };

  const shareImage = async () => {
    try {
      await shareCardImage(cardRef.current);
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    }
  };

  const header = (
    <View style={{ gap: 10, paddingBottom: 12 }}>
      {prompt.media.map((m) => (
        <MediaView key={m.id} item={m} autoplay />
      ))}
      {prompt.media.length === 0 ? (
        <View style={{ marginHorizontal: -14 }}>
          <PromptCover {...prompt} variant="thread" />
        </View>
      ) : null}
      <Text size={15} weight="semibold" lineHeight={20}>
        {prompt.title}
      </Text>
      {prompt.edited_at ? (
        <Text size={11} color="muted">
          Edited {dayTimeLabel(new Date(prompt.edited_at))}
        </Text>
      ) : null}
      {prompt.body ? (
        <Text size={12.5} color="muted" lineHeight={18}>
          {prompt.body}
        </Text>
      ) : null}
      {prompt.article ? <ArticleCard article={prompt.article} defaultOpen={!prompt.my_vote} /> : null}
      {open && !prompt.my_vote ? (
        <TourTarget id="predict">
          <PredictRow
            options={prompt.poll_options}
            picked={prediction.data ?? null}
            busy={predict.isPending}
            onPick={(id) => predict.mutate(id, { onError: (e) => toast.show(errorMessage(e), 'error') })}
          />
        </TourTarget>
      ) : null}
      <TourTarget id="poll">
      <PollBars
        options={barOptions}
        myVote={prompt.my_vote}
        showResults={!!results}
        onSelect={open ? onVote : undefined}
        disabled={vote.isPending}
      />
      </TourTarget>
      {open && prompt.my_vote && canComment ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Steelman the other side" onPress={() => setSteelOpen(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 }}>
          <Text size={12.5} weight="medium" color="accentInk">
            🧠 Steelman: argue the other side
          </Text>
        </Pressable>
      ) : null}
      {prompt.my_vote && prediction.data ? (
        <Text size={11.5} color="muted">
          You predicted {prompt.poll_options.find((o) => o.id === prediction.data)?.label ?? '–'}
          {archived && results ? (winnerId(results) === prediction.data ? '. You called it! 🎯' : '. Not this time.') : '. We’ll tell you how you did when it closes.'}
        </Text>
      ) : null}
      {archived && (topQ.data?.length ?? 0) > 0 ? (
        <View style={{ gap: 8, padding: 12, borderRadius: 16, backgroundColor: colors.surface2 }}>
          <Text size={12.5} weight="semibold">
            Best arguments
          </Text>
          {topQ.data!.map((c) => {
            const o = prompt.poll_options.find((x) => x.id === c.stance);
            return (
              <View key={c.id} style={{ gap: 2 }}>
                <Text size={10.5} color="muted">
                  {o?.label ?? 'Comment'} · {c.upvotes} like{c.upvotes === 1 ? '' : 's'}
                </Text>
                <Text size={12.5} lineHeight={17}>
                  {c.content}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}
      <Note align="right">
        {!open ? 'Voting is closed' : prompt.my_vote ? 'Tap an option to change your vote' : 'Vote to see results and join the discussion'}
      </Note>
    </View>
  );

  return (
    <Screen>
      <AppBar
        title="Thread"
        back
        titleSize={15}
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <TourTarget id="save">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={saved ? 'Remove bookmark' : 'Save prompt'}
                  hitSlop={10}
                  onPress={() => toggleBm.mutate(promptId, { onError: (e) => toast.show(errorMessage(e), 'error') })}>
                  <Bookmark size={19} strokeWidth={1.8} color={saved ? colors.accentInk : colors.muted} fill={saved ? colors.accentInk : 'transparent'} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Share result" hitSlop={10} onPress={() => setShareOpen(true)}>
                  <Share2 size={18} strokeWidth={1.8} color={colors.muted} />
                </Pressable>
              </View>
            </TourTarget>
            {moderating ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Prompt options" hitSlop={10} onPress={() => setPromptMenu(true)}>
                <Text size={18} color="muted">⋯</Text>
              </Pressable>
            ) : null}
          </View>
        }
      />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <FlatList
          ref={listRef}
          onScrollToIndexFailed={(info) => {
            listRef.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true });
            setTimeout(() => listRef.current?.scrollToIndex({ index: info.index, viewPosition: 0.5, animated: true }), 200);
          }}
          data={flat}
          keyExtractor={(i) => i.node.id}
          renderItem={renderItem}
          ListHeaderComponent={header}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          contentContainerStyle={{ paddingHorizontal: 14, paddingTop: 4, paddingBottom: 20 }}
          keyboardShouldPersistTaps="handled"
          refreshing={threadsQ.isRefetching}
          onRefresh={() => {
            void threadsQ.refetch();
            void promptQ.refetch();
          }}
          ListEmptyComponent={
            threadsQ.isLoading ? (
              <Loading />
            ) : threadsQ.error ? (
              <ErrorState message={errorMessage(threadsQ.error)} onRetry={() => void threadsQ.refetch()} />
            ) : (
              <EmptyState title="No comments yet" message={canComment ? 'Be the first to share your take.' : 'Nothing here yet.'} />
            )
          }
        />

        {canComment ? (
          <CommentInput
            inputRef={inputRef}
            value={text}
            onChange={setText}
            onSend={send}
            sending={post.isPending}
            attachments={att.items}
            onRemoveAttachment={att.remove}
            onAdd={() => setAddOpen(true)}
            mediaAllowed={config.allow_user_media || isOwner}
            replyingTo={replyTo ? replyTo.author_label : null}
            onCancelReply={() => setReplyTo(null)}
            canSend={(text.trim().length > 0 || !!gif) && !att.uploading}
            gif={gif}
            gifEnabled={!!config.gif_api_key}
            onPickGif={() => setGifOpen(true)}
            onClearGif={() => setGif(null)}
          />
        ) : (
          <View style={{ backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, padding: 16, paddingBottom: 28 }}>
            <Text size={12.5} color="muted" style={{ textAlign: 'center' }}>
              {!commentsOn
                ? 'Comments are turned off right now.'
                : archived
                  ? 'This prompt is archived. The discussion is read-only.'
                  : 'Vote to join the discussion.'}
            </Text>
          </View>
        )}
      </KeyboardAvoidingView>

      {/* Reaction picker */}
      <GifPicker visible={gifOpen} apiKey={config.gif_api_key} onClose={() => setGifOpen(false)} onPick={(g) => { setGif(g); setGifOpen(false); }} />
      <Sheet visible={shareOpen} onClose={() => setShareOpen(false)} title="Share this poll">
        <SheetAction label="Share as image" icon={ImageIcon} subtitle="A poster with the question and results" onPress={() => { setShareOpen(false); setTimeout(() => void shareImage(), 250); }} />
        <SheetAction label="Share link" icon={Share2} subtitle="Opens the poll in the app" onPress={() => { setShareOpen(false); void sharePrompt(); }} />
      </Sheet>
      <ShareCard
        ref={cardRef}
        data={{
          title: prompt.title,
          options: prompt.poll_options.map((o, i) => ({ label: o.label, pct: results ? percentages(results.map((r) => Number(r.votes)))[i] : null })),
          votes: prompt.vote_count,
          mine: prompt.poll_options.find((o) => o.id === prompt.my_vote)?.label ?? null,
        }}
      />

      <SteelmanSheet
        visible={steelOpen}
        onClose={() => setSteelOpen(false)}
        options={prompt.poll_options}
        myVote={prompt.my_vote}
        busy={steelman.isPending}
        onSubmit={(stance, content) =>
          steelman.mutate(
            { stance, content },
            { onSuccess: () => { setSteelOpen(false); toast.show('Steelman posted'); }, onError: (e) => toast.show(errorMessage(e), 'error') },
          )
        }
      />

      <Sheet visible={!!reactFor} onClose={() => setReactFor(null)} title="React">
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 6, padding: 12 }}>
          {REACTIONS.map((r) => (
            <Pressable
              key={r.id}
              accessibilityRole="button"
              accessibilityLabel={r.label}
              onPress={() => {
                if (reactFor) react.mutate({ threadId: reactFor.id, reaction: r.id }, { onError: (e) => toast.show(errorMessage(e), 'error') });
                setReactFor(null);
              }}
              style={{
                width: 64,
                paddingVertical: 8,
                alignItems: 'center',
                gap: 2,
                borderRadius: 14,
                backgroundColor: reactFor?.my_reaction === r.id ? colors.surface2 : 'transparent',
                borderWidth: 1,
                borderColor: reactFor?.my_reaction === r.id ? colors.accentInk : 'transparent',
              }}>
              <AnimatedEmoji emoji={r.emoji} size={40} />
              <Text size={10} color="muted">
                {r.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </Sheet>

      {/* "+" menu: photo, video, file */}
      <Sheet visible={addOpen} onClose={() => setAddOpen(false)} title="Add to your comment">
        <SheetAction label="Photo" icon={ImageIcon} subtitle={`Up to ${config.max_images_per_comment}, ${formatBytes(config.max_image_bytes)} each`} onPress={() => void pick('image')} />
        {config.allow_user_video || isOwner ? (
          <SheetAction label="Video" icon={VideoIcon} subtitle={`Up to ${config.max_video_seconds}s, ${formatBytes(config.max_video_bytes)} max`} onPress={() => void pick('video')} />
        ) : null}
        <SheetAction label="File" icon={FileText} subtitle={`PDF, Word, Excel, text, ZIP, audio · ${formatBytes(config.max_file_bytes)} max`} onPress={() => void pick('file')} />
      </Sheet>

      {/* Comment actions */}
      <Sheet visible={!!menu} onClose={() => setMenu(null)}>
        {menu ? (
          <>
            {menu.is_mine && menu.state === 'visible' ? (
              <>
                <SheetAction label="Edit" icon={Pencil} onPress={() => { setEditText(menu.content ?? ''); setEditing(menu); setMenu(null); }} />
                <SheetAction label="Delete" icon={Trash2} danger onPress={() => { const n = menu; setMenu(null); confirmDelete(n); }} />
              </>
            ) : null}
            {!menu.is_mine && menu.state === 'visible' ? (
              <SheetAction label="Report" icon={Flag} onPress={() => { setReporting(menu); setMenu(null); }} />
            ) : null}
            {moderating ? (
              <>
                <SheetAction
                  label={menu.is_hidden ? 'Unhide comment' : 'Hide comment'}
                  icon={menu.is_hidden ? Eye : EyeOff}
                  onPress={() => {
                    const n = menu;
                    setMenu(null);
                    hide.mutate({ threadId: n.id, hidden: !n.is_hidden }, { onError: (e) => toast.show(errorMessage(e), 'error') });
                  }}
                />
                {!menu.is_mine && menu.author_id ? (
                  <SheetAction label="Ban user" icon={Ban} danger onPress={() => { const n = menu; setMenu(null); confirmBan(n); }} />
                ) : null}
              </>
            ) : null}
          </>
        ) : null}
      </Sheet>

      <Sheet visible={!!reporting} onClose={() => setReporting(null)} title="Report comment">
        {REPORT_REASONS.map((r) => (
          <SheetAction
            key={r}
            label={REASON_LABEL[r]}
            onPress={() => {
              const n = reporting!;
              setReporting(null);
              report.mutate({ id: n.id, reason: r }, { onSuccess: () => toast.show('Thanks — the owner will review this.'), onError: (e) => toast.show(errorMessage(e), 'error') });
            }}
          />
        ))}
      </Sheet>

      <Sheet visible={!!editing} onClose={() => setEditing(null)} title="Edit comment">
        <View style={{ padding: 10, gap: 12 }}>
          <TextInput
            value={editText}
            onChangeText={setEditText}
            multiline
            maxLength={2000}
            autoFocus
            style={{ minHeight: 90, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border, borderRadius: 14, padding: 12, color: colors.text, fontFamily: fonts.regular, fontSize: 14, textAlignVertical: 'top' }}
          />
          <Button
            label="Save"
            loading={edit.isPending}
            disabled={!editText.trim()}
            onPress={() =>
              edit.mutate(
                { id: editing!.id, content: editText.trim() },
                { onSuccess: () => setEditing(null), onError: (e) => toast.show(errorMessage(e), 'error') },
              )
            }
          />
        </View>
      </Sheet>

      <Sheet visible={promptMenu} onClose={() => setPromptMenu(false)}>
        {prompt.status === 'published' ? (
          <SheetAction
            label="Archive prompt"
            subtitle="Closes voting and comments. Results stay visible."
            icon={Archive}
            onPress={() => {
              setPromptMenu(false);
              showAlert('Archive this prompt?', 'Voting and new comments will stop.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Archive', onPress: () => archive.mutate(promptId, { onError: (e) => toast.show(errorMessage(e), 'error') }) },
              ]);
            }}
          />
        ) : (
          <Note style={{ padding: 12 }}>This prompt is archived.</Note>
        )}
      </Sheet>
    </Screen>
  );
}
