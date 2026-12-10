import { CircleAlert, Download, Package } from 'lucide-react-native';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { dismissUpdate, installUpdate, openDownloadPage, startUpdate, useUpdateState } from '@/lib/app-update';
import { formatBytes } from '@/lib/format';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';

/** In-app update card: Update → progress → installer opens (Android asks for one confirmation). */
export function UpdateBanner() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = useUpdateState();
  if (s.kind === 'idle') return null;

  const btn = (label: string, onPress: () => void, primary = true) => (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={{ paddingVertical: 9, paddingHorizontal: 16, borderRadius: 999, backgroundColor: primary ? colors.accent : colors.surface2 }}>
      <Text size={12.5} weight="semibold" style={{ color: primary ? colors.onAccent : colors.text }}>
        {label}
      </Text>
    </Pressable>
  );

  const Icon = s.kind === 'error' ? CircleAlert : s.kind === 'ready' ? Package : Download;
  const title =
    s.kind === 'available' ? `Update ${s.version} is ready` : s.kind === 'downloading' ? `Downloading ${s.version}…` : s.kind === 'ready' ? `Update ${s.version} downloaded` : "Couldn't update";
  const sub =
    s.kind === 'available'
      ? `${formatBytes(s.size)} · your data is kept`
      : s.kind === 'downloading'
        ? `${Math.round(s.pct * 100)}%`
        : s.kind === 'ready'
          ? 'Tap Install, then confirm in Android.'
          : s.message;

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, top: insets.top + 8, zIndex: 900, elevation: 900 }}>
      <View
        accessibilityLiveRegion="polite"
        style={{ backgroundColor: colors.surface, borderRadius: 20, borderWidth: 1, borderColor: colors.border, padding: 14, gap: 10, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: withAlpha(s.kind === 'error' ? colors.danger : colors.accent, 0.22), alignItems: 'center', justifyContent: 'center' }}>
            <Icon size={19} strokeWidth={1.9} color={s.kind === 'error' ? colors.danger : colors.accentInk} />
          </View>
          <View style={{ flex: 1 }}>
            <Text size={14} weight="semibold">
              {title}
            </Text>
            <Text size={11.5} color="muted">
              {sub}
            </Text>
          </View>
        </View>
        {s.kind === 'downloading' ? (
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surface2, overflow: 'hidden' }}>
            <View style={{ width: `${Math.max(4, Math.round(s.pct * 100))}%`, height: 6, borderRadius: 3, backgroundColor: colors.accent }} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 8 }}>
            {btn('Later', dismissUpdate, false)}
            {s.kind === 'available' ? btn('Update', () => void startUpdate()) : null}
            {s.kind === 'ready' ? btn('Install', () => void installUpdate()) : null}
            {s.kind === 'error' ? btn('Open page', openDownloadPage, false) : null}
            {s.kind === 'error' ? btn('Try again', () => void startUpdate()) : null}
          </View>
        )}
      </View>
    </View>
  );
}
