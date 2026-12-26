import { BookOpen, ChevronDown } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useTheme } from '@/theme/theme-provider';

export const readMinutes = (article: string) => Math.max(1, Math.round(article.trim().split(/\s+/).length / 200));

/** Blog-style background for a post, read before voting. A paragraph starting "Why …" becomes a small heading. */
export function ArticleCard({ article, defaultOpen = true }: { article: string; defaultOpen?: boolean }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(defaultOpen);
  const paras = article.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  return (
    <View style={{ borderRadius: 16, backgroundColor: colors.surface2, overflow: 'hidden' }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Background reading" onPress={() => setOpen((o) => !o)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 }}>
        <BookOpen size={16} strokeWidth={1.8} color={colors.accentInk} />
        <Text size={13} weight="semibold" style={{ flex: 1 }}>
          Before you vote · {readMinutes(article)} min read
        </Text>
        <ChevronDown size={16} color={colors.muted} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 10 }}>
          {paras.map((p, i) => {
            const m = p.match(/^(Why [^.:\n]{3,40}?)[:.]\s+([\s\S]+)$/i);
            return m ? (
              <View key={i} style={{ gap: 2 }}>
                <Text size={12.5} weight="semibold">
                  {m[1]}
                </Text>
                <Text size={13} lineHeight={19} color="text2">
                  {m[2]}
                </Text>
              </View>
            ) : (
              <Text key={i} size={13} lineHeight={19} color="text2">
                {p}
              </Text>
            );
          })}
        </View>
      ) : null}
    </View>
  );
}
