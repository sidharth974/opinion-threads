import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useRouter } from 'expo-router';
import { Calendar, Clock, Image as ImageIcon, Plus, Repeat, Video as VideoIcon, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';

import { AttachmentTray } from '@/components/comment-input';
import { AppBar, Body, Screen } from '@/components/ui/layout';
import { Button, Chip, ErrorState, Field, Loading, Note, Segmented } from '@/components/ui/primitives';
import { Sheet, SheetAction } from '@/components/ui/sheet';
import { Tag, Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { useAppConfig } from '@/lib/api/profile';
import { useCreatePrompts, useOwnerPrompt, usePromptTransition, useUpdatePrompt } from '@/lib/api/owner';
import { errorMessage } from '@/lib/errors';
import { startsLabel } from '@/lib/format';
import { useAttachments } from '@/lib/media';
import { buildPollOptions } from '@/lib/polls';
import { MAX_SERIES, seriesTimes, type RepeatUnit } from '@/lib/schedule';
import { useTheme } from '@/theme/theme-provider';
import type { OwnerPrompt } from '@/types/db';
import { fonts } from '@/theme/tokens';

type Mode = 'draft' | 'once' | 'repeat';
const MAX_OPTIONS = 6;
const MAX_MEDIA = 5;
const UNIT_LABEL: Record<RepeatUnit, string> = { hour: 'Hour', day: 'Day', week: 'Week' };
const CLOSE_CHOICES: { label: string; hours: number | null }[] = [
  { label: 'Never', hours: null },
  { label: 'After 24 hours', hours: 24 },
  { label: 'After 48 hours', hours: 48 },
  { label: 'After 7 days', hours: 168 },
];

/** Next top-of-hour at least 1h away: a sensible default start. */
function defaultStart(): Date {
  const d = new Date(Date.now() + 60 * 60_000);
  d.setMinutes(0, 0, 0);
  return d;
}

function Input({ value, onChangeText, placeholder, multiline, maxLength, label }: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  multiline?: boolean;
  maxLength?: number;
  label: string;
}) {
  const { colors } = useTheme();
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={colors.muted}
      multiline={multiline}
      maxLength={maxLength}
      accessibilityLabel={label}
      style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.text, padding: 0, minHeight: multiline ? 36 : undefined, textAlignVertical: 'top' }}
    />
  );
}

function StartsField({ value, onChange, label = 'Starts' }: { value: Date; onChange: (d: Date) => void; label?: string }) {
  const { colors, name } = useTheme();
  const open = () => {
    DateTimePickerAndroid.open({
      value,
      mode: 'date',
      minimumDate: new Date(),
      onChange: (e: DateTimePickerEvent, d?: Date) => {
        if (e.type !== 'set' || !d) return;
        DateTimePickerAndroid.open({
          value: d,
          mode: 'time',
          onChange: (e2: DateTimePickerEvent, t?: Date) => {
            if (e2.type !== 'set' || !t) return;
            const out = new Date(d);
            out.setHours(t.getHours(), t.getMinutes(), 0, 0);
            onChange(out);
          },
        });
      },
    });
  };
  return (
    <Field
      label={label}
      icon={<Calendar size={18} strokeWidth={1.8} color={colors.text} />}
      onPress={Platform.OS === 'android' ? open : undefined}>
      {Platform.OS === 'ios' ? (
        <View style={{ alignItems: 'flex-start' }}>
          <DateTimePicker value={value} mode="datetime" display="compact" minimumDate={new Date()} themeVariant={name} accentColor={colors.accentInk} onChange={(_e, d) => d && onChange(d)} />
        </View>
      ) : (
        <Text size={13}>{startsLabel(value)}</Text>
      )}
    </Field>
  );
}

export function PromptComposer({ editId }: { editId?: string }) {
  const existing = useOwnerPrompt(editId);
  if (editId && existing.isLoading) {
    return (
      <Screen>
        <AppBar title="Edit prompt" back />
        <Loading />
      </Screen>
    );
  }
  if (editId && !existing.data) {
    return (
      <Screen>
        <AppBar title="Edit prompt" back />
        <ErrorState message={errorMessage(existing.error)} onRetry={() => void existing.refetch()} />
      </Screen>
    );
  }
  return <ComposerForm key={existing.data?.id ?? 'new'} loaded={existing.data} />;
}

function ComposerForm({ loaded }: { loaded?: OwnerPrompt }) {
  const router = useRouter();
  const toast = useToast();
  const { colors } = useTheme();
  const config = useAppConfig().data!;
  const editing = !!loaded;

  const create = useCreatePrompts();
  const update = useUpdatePrompt();
  const transition = usePromptTransition();
  const att = useAttachments('prompt', config);

  const [title, setTitle] = useState(loaded?.title ?? '');
  const [body, setBody] = useState(loaded?.body ?? '');
  const [article, setArticle] = useState(loaded?.article ?? '');
  const [category, setCategory] = useState(loaded?.category ?? '');
  const [labels, setLabels] = useState<string[]>(loaded?.poll_options.map((o) => o.label) ?? []);
  const [adding, setAdding] = useState(false);
  const [newLabel, setNewLabel] = useState('');
  const [mode, setMode] = useState<Mode>(loaded?.status === 'draft' ? 'draft' : 'once');
  const [start, setStart] = useState<Date>(() => (loaded?.scheduled_at ? new Date(loaded.scheduled_at) : defaultStart()));
  const [publishNow, setPublishNow] = useState(false);
  const [unit, setUnit] = useState<RepeatUnit>('day');
  const [count, setCount] = useState(7);
  const [closeHours, setCloseHours] = useState<number | null>(null);
  const [sheet, setSheet] = useState<null | 'media' | 'repeat' | 'close'>(null);

  const locked = !!loaded && (loaded.status === 'published' || loaded.status === 'archived');
  const times = useMemo(() => (mode === 'repeat' ? seriesTimes(start, unit, count) : [start]), [mode, start, unit, count]);

  const addLabel = () => {
    const l = newLabel.trim();
    if (!l) return setAdding(false);
    if (labels.some((x) => x.toLowerCase() === l.toLowerCase())) return toast.show('That option already exists.', 'error');
    setLabels((cur) => [...cur, l.slice(0, 60)]);
    setNewLabel('');
    if (labels.length + 1 >= MAX_OPTIONS) setAdding(false);
  };

  const mediaSlots = MAX_MEDIA - att.items.filter((a) => a.status !== 'error').length;
  const pickMedia = async (kind: 'image' | 'video') => {
    setSheet(null);
    try {
      const err = await att.add(kind, mediaSlots);
      if (err) toast.show(err, 'error');
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    }
  };

  const validate = (publishing = false): string | null => {
    if (!title.trim()) return 'Add a title.';
    if (labels.length < 2) return 'Add at least two poll options.';
    if (att.uploading) return 'Wait for uploads to finish.';
    if (att.hasError) return 'Remove the attachments that failed.';
    const futureNeeded = publishing ? false : !editing ? mode !== 'draft' && !(mode === 'once' && publishNow) : loaded?.status === 'scheduled';
    if (futureNeeded && start.getTime() < Date.now() + 30_000) return 'Pick a start time in the future.';
    return null;
  };

  const submit = (publish = false) => {
    const problem = validate(publish);
    if (problem) return toast.show(problem, 'error');
    const options = buildPollOptions(labels);

    if (loaded) {
      update.mutate(
        {
          id: loaded.id,
          title: title.trim(),
          body: body.trim(),
          article,
          category: category.trim(),
          options: locked ? undefined : options,
          scheduledAt: loaded.status === 'scheduled' ? start : undefined,
          mediaIds: att.mediaIds.length > 0 ? att.mediaIds : undefined,
        },
        {
          onSuccess: () => {
            if (publish) {
              transition.mutate(
                { id: loaded.id, status: 'published' },
                {
                  onSuccess: () => {
                    toast.show('Prompt published');
                    router.back();
                  },
                  onError: (e) => toast.show(errorMessage(e), 'error'),
                },
              );
              return;
            }
            toast.show('Changes saved');
            router.back();
          },
          onError: (e) => toast.show(errorMessage(e), 'error'),
        },
      );
      return;
    }

    const status = publish ? 'published' : mode === 'draft' ? 'draft' : mode === 'once' && publishNow ? 'published' : 'scheduled';
    create.mutate(
      {
        title: title.trim(),
        body: body.trim(),
        article,
        category: category.trim(),
        options,
        status,
        times: status === 'scheduled' ? times : null,
        closesAfterHours: mode === 'draft' && !publish ? null : closeHours,
        mediaIds: att.mediaIds,
      },
      {
        onSuccess: (rows) => {
          toast.show(
            status === 'draft' ? 'Draft saved' : status === 'published' ? 'Prompt published' : rows.length > 1 ? `Scheduled ${rows.length} prompts` : 'Prompt scheduled',
          );
          setTitle('');
          setBody('');
          setArticle('');
          setCategory('');
          setLabels([]);
          setMode('once');
          setPublishNow(false);
          setStart(defaultStart());
          setCloseHours(null);
          att.reset();
          router.navigate('/(owner)');
        },
        onError: (e) => toast.show(errorMessage(e), 'error'),
      },
    );
  };

  const busy = create.isPending || update.isPending || transition.isPending;
  const canPublish = !locked && (editing || mode !== 'repeat');
  const cta = editing
    ? 'Save changes'
    : mode === 'draft'
      ? 'Save draft'
      : mode === 'repeat'
        ? 'Schedule series'
        : publishNow
          ? 'Publish now'
          : 'Schedule prompt';

  return (
    <Screen>
      <AppBar title={editing ? 'Edit prompt' : 'New prompt'} back={editing} />
      <Body gap={9}>
        <Field label="Title">
          <Input label="Title" value={title} onChangeText={setTitle} placeholder="Ask a question people can pick a side on" maxLength={140} />
        </Field>
        <Field label="Context (optional)">
          <Input label="Context" value={body} onChangeText={setBody} placeholder="Add a sentence of background…" multiline maxLength={2000} />
          <Input label="Background article (optional)" value={article} onChangeText={setArticle} placeholder={'What it is about.\n\nWhy some say yes: …\n\nWhy others say no: …'} multiline maxLength={3000} />
        </Field>
        <Field label="Category (optional)">
          <Input label="Category" value={category} onChangeText={setCategory} placeholder="Tech, Society, Work…" maxLength={30} />
        </Field>

        <>
            <Tag style={{ marginTop: 2 }}>Media (optional)</Tag>
            {editing ? <Note>Adding images here replaces the current ones. Leave it empty to keep them.</Note> : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <AttachmentTray items={att.items} onRemove={att.remove} size={64} />
              {mediaSlots > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add media"
                  onPress={() => setSheet('media')}
                  style={{ width: 64, height: 64, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border, alignItems: 'center', justifyContent: 'center' }}>
                  <Plus size={20} color={colors.accentInk} />
                </Pressable>
              ) : null}
            </View>
        </>

        <Tag style={{ marginTop: 2 }}>Poll options</Tag>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {labels.map((l, i) => (
            <Chip
              key={`${l}-${i}`}
              label={l}
              disabled={locked}
              onPress={locked ? undefined : () => setLabels((cur) => cur.filter((_, j) => j !== i))}
              trailing={locked ? undefined : <X size={12} color={colors.muted} />}
            />
          ))}
          {!locked && labels.length < MAX_OPTIONS ? (
            <Chip label="+ Add" color="accentInk" onPress={() => setAdding(true)} />
          ) : null}
        </View>
        {adding ? (
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <View style={{ flex: 1, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, height: 40, justifyContent: 'center' }}>
              <TextInput
                autoFocus
                value={newLabel}
                onChangeText={setNewLabel}
                onSubmitEditing={addLabel}
                returnKeyType="done"
                maxLength={60}
                placeholder="Option label"
                placeholderTextColor={colors.muted}
                accessibilityLabel="New option"
                style={{ fontSize: 13, fontFamily: fonts.regular, color: colors.text, padding: 0 }}
              />
            </View>
            <Button label="Add" compact onPress={addLabel} style={{ paddingHorizontal: 18 }} />
          </View>
        ) : null}
        {locked ? <Note>Options are locked once a prompt has been published, so votes stay fair. Title, context and category can still be edited and members will see an Edited tag.</Note> : <Note>2–6 options. Tap an option to remove it.</Note>}

        {!editing ? (
          <>
            <Tag style={{ marginTop: 2 }}>Schedule</Tag>
            <Segmented
              value={mode}
              onChange={setMode}
              options={[
                { value: 'draft', label: 'Draft' },
                { value: 'once', label: 'Once' },
                { value: 'repeat', label: 'Repeat' },
              ]}
            />
          </>
        ) : null}

        {(editing && loaded?.status === 'scheduled') || (!editing && mode !== 'draft') ? (
          <>
            {!editing && mode === 'once' && publishNow ? (
              <Field icon={<Clock size={18} strokeWidth={1.8} color={colors.text} />} label="Starts" onPress={() => setPublishNow(false)}>
                <Text size={13}>Right now · tap to pick a time</Text>
              </Field>
            ) : (
              <StartsField value={start} onChange={setStart} />
            )}
            {!editing && mode === 'once' && !publishNow ? (
              <View style={{ flexDirection: 'row' }}>
                <Chip label="Publish immediately instead" onPress={() => setPublishNow(true)} />
              </View>
            ) : null}
          </>
        ) : null}

        {!editing && mode === 'repeat' ? (
          <Field icon={<Repeat size={18} strokeWidth={1.8} color={colors.text} />} label="Every" onPress={() => setSheet('repeat')}>
            <Text size={13}>
              {UNIT_LABEL[unit]} · for {count} prompts
            </Text>
          </Field>
        ) : null}

        {!editing && mode !== 'draft' ? (
          <Field icon={<Clock size={18} strokeWidth={1.8} color={colors.text} />} label="Voting closes" onPress={() => setSheet('close')}>
            <Text size={13}>{CLOSE_CHOICES.find((c) => c.hours === closeHours)?.label}</Text>
          </Field>
        ) : null}

        {!editing ? (
          <Note>
            {mode === 'draft'
              ? 'Saved privately. Nothing is published until you schedule it.'
              : mode === 'repeat'
                ? `Creates ${count} scheduled prompts. Each can be edited or cancelled before it publishes.`
                : publishNow
                  ? 'Goes live immediately and notifies members.'
                  : 'Publishes automatically at the start time. You can edit or cancel it before then.'}
          </Note>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button label={cta} loading={busy} onPress={() => submit(false)} variant={canPublish ? 'outline' : 'primary'} style={{ flex: 1 }} />
          {canPublish ? <Button label="Publish now" loading={busy} onPress={() => submit(true)} style={{ flex: 1 }} /> : null}
        </View>
      </Body>

      <Sheet visible={sheet === 'media'} onClose={() => setSheet(null)} title="Add media">
        <SheetAction label="Photo" icon={ImageIcon} onPress={() => void pickMedia('image')} />
        <SheetAction label="Video" icon={VideoIcon} subtitle={`Up to ${config.max_video_seconds}s`} onPress={() => void pickMedia('video')} />
      </Sheet>

      <Sheet visible={sheet === 'repeat'} onClose={() => setSheet(null)} title="Repeat every">
        <View style={{ padding: 10, gap: 16 }}>
          <Segmented
            value={unit}
            onChange={setUnit}
            options={(['hour', 'day', 'week'] as RepeatUnit[]).map((u) => ({ value: u, label: UNIT_LABEL[u] }))}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text size={14}>Number of prompts</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Button label="−" compact variant="outline" style={{ width: 40 }} onPress={() => setCount((c) => Math.max(2, c - 1))} />
              <Text size={16} weight="semibold" style={{ minWidth: 28, textAlign: 'center' }}>
                {count}
              </Text>
              <Button label="+" compact variant="outline" style={{ width: 40 }} onPress={() => setCount((c) => Math.min(MAX_SERIES, c + 1))} />
            </View>
          </View>
          <Note>
            First: {startsLabel(times[0])}
            {'\n'}Last: {startsLabel(times[times.length - 1])}
          </Note>
          <Button label="Done" onPress={() => setSheet(null)} />
        </View>
      </Sheet>

      <Sheet visible={sheet === 'close'} onClose={() => setSheet(null)} title="Voting closes">
        {CLOSE_CHOICES.map((c) => (
          <SheetAction key={c.label} label={c.label} selected={closeHours === c.hours} onPress={() => { setCloseHours(c.hours); setSheet(null); }} />
        ))}
      </Sheet>
    </Screen>
  );
}
