import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

/**
 * Over-the-air updates: whenever the app returns to the foreground, look for a newer JS bundle
 * published by CI, download it and reload into it. No-op in development and in builds without updates.
 */
export function useAutoUpdate() {
  useEffect(() => {
    if (__DEV__ || !Updates.isEnabled) return;
    let busy = false;
    const sync = async () => {
      if (busy) return;
      busy = true;
      try {
        const check = await Updates.checkForUpdateAsync();
        if (check.isAvailable) {
          await Updates.fetchUpdateAsync();
          await Updates.reloadAsync();
        }
      } catch {
        // Offline or the update server is unreachable: keep running the current bundle.
      } finally {
        busy = false;
      }
    };
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void sync();
    });
    return () => sub.remove();
  }, []);
}
