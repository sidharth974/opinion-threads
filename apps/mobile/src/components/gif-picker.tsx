import { Image } from 'expo-image';
import { Search, X } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Modal, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Chip, EmptyState, ErrorState, Loading } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { GIF_TOPICS, useDebounced, useGifs, type Gif } from '@/lib/api/gifs';
import { errorMessage } from '@/lib/errors';
import { useTheme } from '@/theme/theme-provider';
import { fonts } from '@/theme/tokens';

/** Full-height GIF search (GIPHY). Starts on Indian reaction GIFs; tap one to attach it. */
export function GifPicker({ visible, apiKey, onClose, onPick }: { visible: boolean; apiKey?: string; onClose: () => void; onPick: (g: Gif) => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const q = useDebounced(text);
  const gifs = useGifs(q, apiKey, visible);
  const rows = gifs.data ?? [];
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.surface2, borderRadius: 999, paddingHorizontal: 14 }}>
            <Search size={16} color={colors.muted} />
            <TextInput
              value={text}
              onChangeText={setText}
              placeholder="Search GIFs (Bollywood, cricket, desi…)"
              placeholderTextColor={colors.muted}
              autoFocus
              returnKeyType="search"
              accessibilityLabel="Search GIFs"
              style={{ flex: 1, paddingVertical: 11, fontSize: 13.5, fontFamily: fonts.regular, color: colors.text }}
            />
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close GIF picker" hitSlop={10} onPress={onClose}>
            <X size={22} color={colors.text} />
          </Pressable>
        </View>
        <View style={{ height: 52, paddingTop: 10 }}>
          <FlatList
            horizontal
            data={GIF_TOPICS}
            keyExtractor={(t) => t}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingHorizontal: 14 }}
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => <Chip label={item} selected={text.toLowerCase() === item.toLowerCase()} onPress={() => setText(item)} />}
          />
        </View>
        {gifs.isLoading ? <Loading /> : null}
        {gifs.error ? <ErrorState message={errorMessage(gifs.error)} onRetry={() => void gifs.refetch()} /> : null}
        {!gifs.isLoading && !gifs.error && rows.length === 0 ? <EmptyState title="No GIFs found" message="Try a different word." /> : null}
        <FlatList
          data={rows}
          numColumns={2}
          keyExtractor={(g) => g.id}
          keyboardShouldPersistTaps="handled"
          columnWrapperStyle={{ gap: 6 }}
          contentContainerStyle={{ paddingHorizontal: 10, paddingBottom: insets.bottom + 28, gap: 6 }}
          renderItem={({ item }) => (
            <Pressable accessibilityRole="button" accessibilityLabel="Use this GIF" onPress={() => onPick(item)} style={{ flex: 1 }}>
              <Image source={{ uri: item.preview }} style={{ width: '100%', aspectRatio: item.width / item.height, borderRadius: 10, backgroundColor: colors.surface2 }} contentFit="cover" />
            </Pressable>
          )}
        />
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', paddingBottom: insets.bottom + 6, paddingTop: 6, backgroundColor: colors.bg }}>
          <Text size={10.5} color="muted">
            Powered by GIPHY
          </Text>
        </View>
      </View>
    </Modal>
  );
}
