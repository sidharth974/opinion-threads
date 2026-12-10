import { TourTarget } from '@/providers/tour-provider';
import { Image } from 'expo-image';
import { FileText, Music, Plus, Send, Video as VideoIcon, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import type { ElementRef, Ref } from 'react';
import { Keyboard, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { formatBytes } from '@/lib/format';
import type { Attachment } from '@/lib/media';
import { fonts, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/theme-provider';

/** True while the software keyboard is open, so the composer can drop the home-indicator padding. */
function useKeyboardVisible() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  return visible;
}

export function AttachmentTray({ items, onRemove, size = 56 }: { items: Attachment[]; onRemove: (key: string) => void; size?: number }) {
  const { colors } = useTheme();
  if (items.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
      {items.map((a) => (
        <View
          key={a.key}
          style={{
            width: size,
            height: size,
            borderRadius: radius.thumb,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: a.status === 'error' ? colors.danger : colors.border,
            backgroundColor: colors.surface2,
          }}>
          {a.kind === 'file' ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 3, gap: 2 }}>
              {/\.(mp3|m4a|wav)$/i.test(a.name ?? '') ? <Music size={18} color={colors.muted} /> : <FileText size={18} color={colors.muted} />}
              <Text size={8.5} color="muted" numberOfLines={1}>
                {(a.name?.split('.').pop() ?? 'file').toUpperCase().slice(0, 5)}
              </Text>
              {a.size ? (
                <Text size={8} color="muted" numberOfLines={1}>
                  {formatBytes(a.size)}
                </Text>
              ) : null}
            </View>
          ) : a.thumbUri ?? (a.kind === 'image' ? a.localUri : null) ? (
            <Image source={{ uri: (a.thumbUri ?? a.localUri) as string }} style={{ flex: 1 }} contentFit="contain" />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <VideoIcon size={18} color={colors.muted} />
            </View>
          )}
          {a.kind === 'video' ? (
            <View style={{ position: 'absolute', left: 4, bottom: 6 }}>
              <VideoIcon size={12} color="#fff" />
            </View>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Remove attachment"
            onPress={() => onRemove(a.key)}
            hitSlop={8}
            style={{ position: 'absolute', right: 3, top: 3, width: 16, height: 16, borderRadius: 8, backgroundColor: 'rgba(11,12,16,0.75)', alignItems: 'center', justifyContent: 'center' }}>
            <X size={10} color="#fff" strokeWidth={2.5} />
          </Pressable>
          {a.status === 'uploading' ? (
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(0,0,0,0.5)' }}>
              <View style={{ height: '100%', width: `${Math.max(4, Math.round(a.progress * 100))}%`, backgroundColor: colors.accent }} />
            </View>
          ) : null}
          {a.status === 'error' ? (
            <View style={{ position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}>
              <Text size={10} style={{ color: '#fff' }}>
                Failed
              </Text>
            </View>
          ) : null}
        </View>
      ))}
    </View>
  );
}

export function CommentInput({
  value,
  onChange,
  onSend,
  sending,
  attachments,
  onRemoveAttachment,
  onAdd,
  mediaAllowed,
  replyingTo,
  onCancelReply,
  canSend,
  placeholder = 'Add to the discussion…',
  inputRef,
  gif,
  gifEnabled,
  onPickGif,
  onClearGif,
}: {
  value: string;
  onChange: (v: string) => void;
  onSend: () => void;
  sending: boolean;
  attachments: Attachment[];
  onRemoveAttachment: (key: string) => void;
  /** Opens the "+" menu (photo, video, file). */
  onAdd: () => void;
  mediaAllowed: boolean;
  replyingTo?: string | null;
  onCancelReply: () => void;
  canSend: boolean;
  placeholder?: string;
  inputRef?: Ref<ElementRef<typeof TextInput>>;
  gif?: { preview: string; width: number; height: number } | null;
  gifEnabled?: boolean;
  onPickGif?: () => void;
  onClearGif?: () => void;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardUp = useKeyboardVisible();
  return (
    <View style={{ backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border }}>
      {replyingTo ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingTop: 8, gap: 8 }}>
          <Text size={11} color="muted" style={{ flex: 1 }} numberOfLines={1}>
            Replying to <Text size={11} weight="semibold">{replyingTo}</Text>
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Cancel reply" hitSlop={10} onPress={onCancelReply}>
            <X size={14} color={colors.muted} />
          </Pressable>
        </View>
      ) : null}
      {gif ? (
        <View style={{ paddingHorizontal: 12, paddingTop: 8, flexDirection: 'row' }}>
          <View>
            <Image source={{ uri: gif.preview }} style={{ height: 96, aspectRatio: gif.width / gif.height, borderRadius: 12, backgroundColor: colors.surface2 }} contentFit="cover" />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Remove GIF"
              hitSlop={8}
              onPress={onClearGif}
              style={{ position: 'absolute', top: -6, right: -6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' }}>
              <X size={12} color={colors.bg} />
            </Pressable>
          </View>
        </View>
      ) : null}
      {attachments.length > 0 ? (
        <View style={{ paddingHorizontal: 12, paddingTop: 8 }}>
          <AttachmentTray items={attachments} onRemove={onRemoveAttachment} />
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 8, paddingBottom: keyboardUp ? 10 : Math.max(insets.bottom, 12) + 4 }}>
        {mediaAllowed ? (
          <TourTarget id="attach">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add attachment"
              hitSlop={8}
              onPress={onAdd}
              style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
              <Plus size={19} strokeWidth={2} color={colors.text} />
            </Pressable>
          </TourTarget>
        ) : null}
        {gifEnabled ? (
          <TourTarget id="gif">
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add a GIF"
            hitSlop={8}
            onPress={onPickGif}
            style={{ height: 36, paddingHorizontal: 11, borderRadius: 18, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' }}>
            <Text size={11.5} weight="bold">
              GIF
            </Text>
          </Pressable>
          </TourTarget>
        ) : null}
        <TourTarget id="compose" style={{ flex: 1 }}>
        <TextInput
          ref={inputRef}
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          multiline
          maxLength={2000}
          accessibilityLabel="Comment"
          style={{
            flex: 1,
            maxHeight: 110,
            backgroundColor: colors.surface2,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 20,
            paddingHorizontal: 14,
            paddingTop: 10,
            paddingBottom: 10,
            fontSize: 12.5,
            fontFamily: fonts.regular,
            color: colors.text,
          }}
        />
        </TourTarget>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Send"
          disabled={!canSend || sending}
          onPress={onSend}
          style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', opacity: canSend && !sending ? 1 : 0.4 }}>
          <Send size={16} strokeWidth={1.8} color={colors.onAccent} />
        </Pressable>
      </View>
    </View>
  );
}
