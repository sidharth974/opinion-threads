import { Ban, Search } from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { showAlert } from '@/components/ui/dialog';

import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Avatar, Badge, Button, Card, EmptyState, ErrorState, Loading } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Tag, Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import {
  useDashboardStats,
  useOpenReports,
  useOwnerUsers,
  useResolveReport,
  useSetThreadHidden,
  useSetUserBan,
} from '@/lib/api/owner';
import { errorMessage } from '@/lib/errors';
import { shortHandle } from '@/lib/format';
import { useProfile } from '@/providers/profile-provider';
import { useTheme } from '@/theme/theme-provider';
import { fonts } from '@/theme/tokens';
import type { OwnerReport, OwnerUser } from '@/types/db';

const REASONS: Record<string, string> = { spam: 'Spam', harassment: 'Harassment', nsfw: 'Explicit', violence: 'Violence', other: 'Other' };

export default function UsersScreen() {
  const { colors } = useTheme();
  const toast = useToast();
  const { profile } = useProfile();
  const [search, setSearch] = useState('');
  const [debounced, setDebounced] = useState('');
  const [selected, setSelected] = useState<OwnerUser | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  const stats = useDashboardStats();
  const users = useOwnerUsers(debounced);
  const reports = useOpenReports();
  const ban = useSetUserBan();
  const hide = useSetThreadHidden();
  const resolve = useResolveReport();

  const rows = useMemo(() => users.data?.pages.flat() ?? [], [users.data]);
  const fail = (e: unknown) => toast.show(errorMessage(e), 'error');

  const confirmBan = (u: { id: string; name: string; banned: boolean }) => {
    if (u.banned) {
      ban.mutate({ userId: u.id, banned: false }, { onSuccess: () => toast.show(`${u.name} unbanned`), onError: fail });
      return;
    }
    showAlert(`Ban ${u.name}?`, 'They will no longer be able to vote or comment.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Ban user', style: 'destructive', onPress: () => ban.mutate({ userId: u.id, banned: true }, { onSuccess: () => toast.show(`${u.name} banned`), onError: fail }) },
    ]);
  };

  const refreshing = users.isRefetching || reports.isRefetching;

  return (
    <Screen>
      <AppBar title="Users" subtitle={stats.data ? `${stats.data.total_users} users` : undefined} />
      <Body refreshing={refreshing} onRefresh={() => { void users.refetch(); void reports.refetch(); }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 13, height: 42 }}>
          <Search size={14} strokeWidth={1.8} color={colors.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search name, handle, email"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            clearButtonMode="while-editing"
            accessibilityLabel="Search users"
            style={{ flex: 1, fontSize: 13, fontFamily: fonts.regular, color: colors.text, padding: 0 }}
          />
        </View>

        <Card style={{ paddingVertical: 4 }}>
          {users.isLoading ? (
            <Loading />
          ) : users.error ? (
            <ErrorState message={errorMessage(users.error)} onRetry={() => void users.refetch()} />
          ) : rows.length === 0 ? (
            <EmptyState title="No users found" message={debounced ? 'Try a different search.' : undefined} />
          ) : (
            rows.map((u, i) => {
              const me = u.id === profile?.id;
              return (
                <Pressable
                  key={u.id}
                  accessibilityRole="button"
                  disabled={me || u.role === 'owner'}
                  onPress={() => setSelected(u)}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderBottomWidth: i === rows.length - 1 ? 0 : 1, borderBottomColor: colors.border }}>
                  <Avatar seed={u.anon_handle} size={36} />
                  <View style={{ flex: 1 }}>
                    <Text size={13} numberOfLines={1}>{me ? 'You' : u.display_name}</Text>
                    <Text size={11} color="muted" numberOfLines={1}>
                      {u.role === 'owner'
                        ? 'Owner'
                        : `${u.is_anonymous ? `${shortHandle(u.anon_handle)} · anonymous` : 'Public name'} · ${u.comment_count} comment${u.comment_count === 1 ? '' : 's'}`}
                    </Text>
                  </View>
                  {u.role === 'owner' ? <Badge label="Owner" tone="own" /> : u.is_banned ? <Badge label="Banned" tone="ban" /> : <Ban size={18} strokeWidth={1.8} color={colors.muted} />}
                </Pressable>
              );
            })
          )}
          {users.hasNextPage ? (
            <Button label="Load more" variant="outline" compact loading={users.isFetchingNextPage} onPress={() => void users.fetchNextPage()} style={{ marginVertical: 8 }} />
          ) : null}
        </Card>

        {reports.isLoading ? null : (reports.data ?? []).length === 0 ? (
          <Card>
            <Tag style={{ marginBottom: 6 }}>Flagged comments</Tag>
            <Text size={12.5} color="muted">No open reports. 🎉</Text>
          </Card>
        ) : (
          (reports.data as OwnerReport[]).map((r) => (
            <Card key={r.id}>
              <Tag style={{ marginBottom: 6 }}>{r.details?.startsWith('APPEAL:') ? 'Appeal' : 'Flagged comment'} · {REASONS[r.reason] ?? r.reason}</Tag>
              <Text size={12.5} color="text2" lineHeight={18}>“{r.thread_content}”</Text>
              {r.details ? (
                <Text size={11.5} color="text2" style={{ marginTop: 4 }}>
                  {r.details}
                </Text>
              ) : null}
              <Text size={11} color="muted" style={{ marginTop: 4, marginBottom: 10 }}>
                by {r.author_is_anonymous ? `${shortHandle(r.author_handle ?? 'Unknown')}${r.author_name ? ` (${r.author_name})` : ''}` : r.author_name ?? 'Deleted user'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {r.thread_hidden ? (
                  <Button label="Restore" variant="outline" compact style={{ flex: 1 }} onPress={() => hide.mutate({ threadId: r.thread_id, hidden: false, reason: 'restored after review' }, { onSuccess: () => resolve.mutate(r.id), onError: fail })} />
                ) : (
                  <Button label="Hide" variant="outline" compact style={{ flex: 1 }} onPress={() => hide.mutate({ threadId: r.thread_id, hidden: true, reason: r.reason }, { onError: fail })} />
                )}
                {r.author_id && !r.author_banned ? (
                  <Button label="Ban user" variant="outline" danger compact style={{ flex: 1 }} onPress={() => confirmBan({ id: r.author_id!, name: r.author_name ?? 'this user', banned: false })} />
                ) : null}
                <Button label="Dismiss" variant="outline" compact style={{ flex: 1 }} onPress={() => resolve.mutate(r.id, { onError: fail })} />
              </View>
            </Card>
          ))
        )}
      </Body>

      <Sheet visible={!!selected} onClose={() => setSelected(null)} title={selected?.display_name}>
        {selected ? (
          <>
            <View style={{ paddingHorizontal: 12, paddingBottom: 8 }}>
              <Text size={12} color="muted">{selected.email}</Text>
              <Text size={12} color="muted">{selected.vote_count} votes · {selected.comment_count} comments · joined {new Date(selected.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}</Text>
            </View>
            <SheetAction
              label={selected.is_banned ? 'Unban user' : 'Ban user'}
              icon={Ban}
              danger={!selected.is_banned}
              onPress={() => { const u = selected; setSelected(null); confirmBan({ id: u.id, name: u.display_name, banned: u.is_banned }); }}
            />
          </>
        ) : null}
      </Sheet>
    </Screen>
  );
}
