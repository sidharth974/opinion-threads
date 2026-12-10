import { Ban } from 'lucide-react-native';
import { View } from 'react-native';

import { Screen } from '@/components/ui/layout';
import { Button } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { signOut } from '@/lib/auth';
import { useTheme } from '@/theme/theme-provider';

export default function BannedScreen() {
  const { colors } = useTheme();
  return (
    <Screen>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 }}>
        <Ban size={36} color={colors.danger} strokeWidth={1.8} />
        <Text size={20} weight="semibold">
          Account suspended
        </Text>
        <Text size={13} color="muted" style={{ textAlign: 'center' }} lineHeight={19}>
          This account can no longer vote or comment. If you think this is a mistake, contact the app owner.
        </Text>
        <View style={{ height: 8 }} />
        <Button label="Sign out" variant="outline" onPress={() => void signOut()} style={{ paddingHorizontal: 28 }} />
      </View>
    </Screen>
  );
}
