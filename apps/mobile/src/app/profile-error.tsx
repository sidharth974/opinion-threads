import { View } from 'react-native';

import { Screen } from '@/components/ui/layout';
import { Button, ErrorState } from '@/components/ui/primitives';
import { signOut } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { useProfile } from '@/providers/profile-provider';

/** Shown when the signed-in user's profile cannot be loaded (offline, or the profile row is missing). */
export default function ProfileErrorScreen() {
  const { error, refetch } = useProfile();
  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: 'center', gap: 8 }}>
        <ErrorState message={error ? errorMessage(error) : 'We could not load your profile.'} onRetry={refetch} />
        <View style={{ alignItems: 'center' }}>
          <Button label="Sign out" variant="outline" compact onPress={() => void signOut()} style={{ paddingHorizontal: 24 }} />
        </View>
      </View>
    </Screen>
  );
}
