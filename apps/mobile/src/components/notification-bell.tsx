import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { useUnreadCount } from '@/lib/api/notifications';
import { useTheme } from '@/theme/theme-provider';

/** Bell with an unread badge; opens the notifications inbox. */
export function NotificationBell() {
  const router = useRouter();
  const { colors } = useTheme();
  const unread = useUnreadCount().data ?? 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
      hitSlop={10}
      onPress={() => router.push('/notifications')}>
      <Bell size={22} strokeWidth={1.8} color={colors.text} />
      {unread > 0 ? (
        <View
          style={{
            position: 'absolute',
            top: -5,
            right: -7,
            minWidth: 16,
            height: 16,
            paddingHorizontal: 4,
            borderRadius: 8,
            backgroundColor: colors.accent,
            alignItems: 'center',
            justifyContent: 'center',
          }}>
          <Text size={9.5} weight="bold" style={{ color: colors.onAccent }}>
            {unread > 9 ? '9+' : unread}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}
