import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { Avatar, Chip } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { AVATAR_COLORS, AVATAR_EMOJIS } from '@/lib/emoji';
import { useTheme } from '@/theme/theme-provider';
import { Monitor, Moon, Sun } from 'lucide-react-native';
import type { ThemePref } from '@/theme/theme-provider';
import { ACCENT_IDS, accentThemes, fonts, palettes, withAccent, type AccentId } from '@/theme/tokens';
import type { Profile } from '@/types/db';

export const GENDERS: { value: NonNullable<Profile['gender']>; label: string }[] = [
  { value: 'female', label: 'Woman' },
  { value: 'male', label: 'Man' },
  { value: 'non_binary', label: 'Non-binary' },
  { value: 'self_describe', label: 'Self-describe' },
  { value: 'prefer_not', label: 'Prefer not to say' },
];

export const AGE_RANGES: { value: NonNullable<Profile['age_range']>; label: string }[] = [
  { value: '13_17', label: '13–17' },
  { value: '18_24', label: '18–24' },
  { value: '25_34', label: '25–34' },
  { value: '35_44', label: '35–44' },
  { value: '45_54', label: '45–54' },
  { value: '55_plus', label: '55+' },
];

export const INTEREST_OPTIONS = [
  'Tech', 'Politics', 'Sports', 'Music', 'Movies & TV', 'Gaming', 'Food', 'Science',
  'Business', 'Health', 'Travel', 'Fashion', 'Books', 'Climate', 'Education', 'Relationships',
] as const;
export const MAX_INTERESTS = 8;

export function SectionLabel({ title, hint }: { title: string; hint?: string }) {
  return (
    <View style={{ gap: 2 }}>
      <Text size={13} weight="semibold">
        {title}
      </Text>
      {hint ? (
        <Text size={11.5} color="muted">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export function TextField({ label, ...props }: { label: string } & TextInputProps) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text size={12} weight="semibold">
        {label}
      </Text>
      <TextInput
        placeholderTextColor={colors.muted}
        accessibilityLabel={label}
        {...props}
        style={[
          {
            backgroundColor: colors.surface2,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 14,
            paddingHorizontal: 14,
            paddingVertical: 11,
            fontSize: 13.5,
            fontFamily: fonts.regular,
            color: colors.text,
          },
          props.style,
        ]}
      />
    </View>
  );
}

/** Pick the animated emoji and colour of your avatar. */
export function AvatarPicker({
  seed,
  emoji,
  color,
  onChange,
}: {
  seed: string;
  emoji: string | null;
  color: string | null;
  onChange: (v: { emoji: string | null; color: string | null }) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 14 }}>
      <View style={{ alignItems: 'center' }}>
        <Avatar seed={seed} size={92} emoji={emoji} color={color} />
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
        {AVATAR_EMOJIS.map((e) => (
          <Pressable
            key={e}
            accessibilityRole="button"
            accessibilityLabel={`Avatar ${e}`}
            accessibilityState={{ selected: emoji === e }}
            onPress={() => onChange({ emoji: e, color })}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 1.5,
              borderColor: emoji === e ? colors.accentInk : colors.border,
              backgroundColor: colors.surface2,
            }}>
            <Avatar seed={e} size={36} emoji={e} color={color} />
          </Pressable>
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10 }}>
        {AVATAR_COLORS.map((c) => (
          <Pressable
            key={c}
            accessibilityRole="button"
            accessibilityLabel={`Colour ${c}`}
            accessibilityState={{ selected: color === c }}
            onPress={() => onChange({ emoji, color: color === c ? null : c })}
            style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c, borderWidth: color === c ? 3 : 0, borderColor: colors.text }}
          />
        ))}
      </View>
    </View>
  );
}

export function ChoiceChips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (v: T | null) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => (
        <Chip key={o.value} label={o.label} selected={value === o.value} onPress={() => onChange(value === o.value ? null : o.value)} />
      ))}
    </View>
  );
}

export function InterestChips({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {INTEREST_OPTIONS.map((i) => {
        const on = value.includes(i);
        return (
          <Chip
            key={i}
            label={i}
            selected={on}
            onPress={() => onChange(on ? value.filter((x) => x !== i) : value.length >= MAX_INTERESTS ? value : [...value, i])}
          />
        );
      })}
    </View>
  );
}

/** Colour theme picker: each tile previews its own palette in the current light/dark mode. */
export function ThemePicker({ value, onChange }: { value: AccentId; onChange: (v: AccentId) => void }) {
  const { colors, name } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {ACCENT_IDS.map((id) => {
        const p = withAccent(palettes[name], name, id);
        const on = value === id;
        return (
          <Pressable
            key={id}
            accessibilityRole="button"
            accessibilityLabel={`${accentThemes[id].label} theme`}
            accessibilityState={{ selected: on }}
            onPress={() => onChange(id)}
            style={{ width: '31%', flexGrow: 1, borderRadius: 16, padding: 8, backgroundColor: p.bg, borderWidth: 2, borderColor: on ? p.accent : colors.border }}>
            <View style={{ borderRadius: 10, padding: 7, gap: 5, backgroundColor: p.surface }}>
              <View style={{ height: 5, width: '70%', borderRadius: 3, backgroundColor: p.text }} />
              <View style={{ height: 5, width: '45%', borderRadius: 3, backgroundColor: p.muted }} />
              <View style={{ flexDirection: 'row', gap: 3, marginTop: 2 }}>
                {p.stance.slice(0, 3).map((c, i) => (
                  <View key={i} style={{ flex: 1, height: 7, borderRadius: 4, backgroundColor: c }} />
                ))}
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 7, gap: 6 }}>
              <Text size={12} weight="semibold" style={{ color: p.text, flex: 1 }}>
                {accentThemes[id].label}
              </Text>
              {on ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: p.accent }} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Tiny system / light / dark switch. */
export function ModeToggle({ value, onChange }: { value: ThemePref; onChange: (v: ThemePref) => void }) {
  const { colors } = useTheme();
  const opts: { v: ThemePref; Icon: typeof Sun; label: string }[] = [
    { v: 'system', Icon: Monitor, label: 'System' },
    { v: 'light', Icon: Sun, label: 'Light' },
    { v: 'dark', Icon: Moon, label: 'Dark' },
  ];
  return (
    <View style={{ flexDirection: 'row', padding: 2, borderRadius: 999, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border }}>
      {opts.map(({ v, Icon, label }) => (
        <Pressable
          key={v}
          accessibilityRole="button"
          accessibilityLabel={`${label} mode`}
          accessibilityState={{ selected: value === v }}
          hitSlop={4}
          onPress={() => onChange(v)}
          style={{ width: 28, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: value === v ? colors.accent : 'transparent' }}>
          <Icon size={13} strokeWidth={2} color={value === v ? colors.onAccent : colors.muted} />
        </Pressable>
      ))}
    </View>
  );
}
