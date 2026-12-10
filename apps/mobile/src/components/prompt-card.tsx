import { MessageSquare, Users } from 'lucide-react-native';
import { memo } from 'react';
import { View } from 'react-native';

import { MediaView } from '@/components/media-view';
import { PromptCover } from '@/components/prompt-cover';
import { Badge, Card, Chip } from '@/components/ui/primitives';
import { Tag, Text } from '@/components/ui/text';
import { compactNumber, dayLabel, timeLabel } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';
import type { FeedPrompt } from '@/types/db';

function PromptCardBase({
  prompt,
  onOpen,
  onVote,
  voting,
}: {
  prompt: FeedPrompt;
  onOpen: (id: string) => void;
  onVote: (promptId: string, option: string) => void;
  voting?: boolean;
}) {
  const { colors } = useTheme();
  const published = new Date(prompt.published_at);
  const cover = prompt.media[0];
  const myOption = prompt.poll_options.find((o) => o.id === prompt.my_vote);

  const meta = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Users size={14} strokeWidth={1.8} color={colors.muted} />
        <Text size={11} color="muted">
          {compactNumber(prompt.vote_count)}
          {prompt.is_open ? ' votes' : ''}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <MessageSquare size={14} strokeWidth={1.8} color={colors.muted} />
        <Text size={11} color="muted">
          {compactNumber(prompt.comment_count)}
        </Text>
      </View>
      {!prompt.is_open && myOption ? (
        <View style={{ marginLeft: 'auto' }}>
          <Badge label={`You voted · ${myOption.label}`} tone="pub" />
        </View>
      ) : null}
    </View>
  );

  return (
    <Card onPress={() => onOpen(prompt.id)} accessibilityLabel={prompt.title}>
      {prompt.is_open && cover ? <MediaView item={cover} cover /> : null}
      {prompt.is_open && !cover ? <PromptCover {...prompt} variant="card" /> : null}
      {prompt.is_open ? (
        <Tag live>
          ● Live · {timeLabel(published)}
          {prompt.is_guest ? ' · Guest host' : ''}
          {prompt.edited_at ? ' · Edited' : ''}
        </Tag>
      ) : (
        <Tag>
          {prompt.status === 'archived' ? `Archived · ${dayLabel(published)}` : dayLabel(published)}
          {prompt.is_guest ? ' · Guest host' : ''}
          {prompt.edited_at ? ' · Edited' : ''}
        </Tag>
      )}
      <Text size={16} weight="semibold" lineHeight={21} style={{ marginTop: 6, marginBottom: 4 }}>
        {prompt.title}
      </Text>
      {prompt.is_open && prompt.body ? (
        <Text size={12.5} color="muted" lineHeight={18} numberOfLines={2}>
          {prompt.body}
        </Text>
      ) : null}
      {prompt.is_open ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
          {prompt.poll_options.map((o) => (
            <Chip
              key={o.id}
              label={o.label}
              selected={prompt.my_vote === o.id}
              disabled={voting}
              onPress={() => onVote(prompt.id, o.id)}
            />
          ))}
        </View>
      ) : null}
      {meta}
    </Card>
  );
}

export const PromptCard = memo(PromptCardBase);
