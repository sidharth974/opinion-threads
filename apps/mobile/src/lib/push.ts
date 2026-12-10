import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const projectId = (): string | undefined =>
  (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId ?? Constants.easConfig?.projectId;

export type PushResult = 'registered' | 'denied' | 'unsupported';

/** Asks for permission (once) and registers this device's Expo push token for the signed-in user. */
export async function registerForPush(): Promise<{ result: PushResult; token?: string }> {
  if (!Device.isDevice || !projectId()) return { result: 'unsupported' };
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'New prompts',
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return { result: 'denied' };

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
  const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
  if (error) throw error;
  return { result: 'registered', token };
}

export async function unregisterPush(): Promise<void> {
  if (!Device.isDevice || !projectId()) return;
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: projectId() });
    await supabase.rpc('unregister_push_token', { p_token: token });
  } catch {
    // Best effort: a stale token is also pruned server-side when Expo reports it unregistered.
  }
}
