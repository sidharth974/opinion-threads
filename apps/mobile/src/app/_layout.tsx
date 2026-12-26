import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  useFonts,
} from '@expo-google-fonts/inter';
import { QueryClientProvider } from '@tanstack/react-query';
import { type Href, Stack, useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { UpdateBanner } from '@/components/update-banner';
import { installErrorReporter } from '@/lib/error-reporter';
import { AppDialogHost } from '@/components/ui/dialog';
import { ToastProvider } from '@/components/ui/toast';
import { TourProvider } from '@/providers/tour-provider';
import { keys, queryClient } from '@/lib/query';
import { registerForPush } from '@/lib/push';
import { useIntroSeen } from '@/lib/intro';
import { useApkUpdatePrompt } from '@/lib/app-update';
import { useAutoUpdate } from '@/lib/updates';
import { AuthProvider, useAuth } from '@/providers/auth-provider';
import { ProfileProvider, useProfile } from '@/providers/profile-provider';
import { ThemeProvider, useTheme } from '@/theme/theme-provider';

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootStack() {
  const router = useRouter();
  const { colors, name } = useTheme();
  const { session, loading: authLoading } = useAuth();
  const { profile, loading: profileLoading, error, isOwner, viewAsUser } = useProfile();

  const introSeen = useIntroSeen();
  const ready = !authLoading && !(session && profileLoading) && introSeen !== null;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  // Keep this device's push token fresh for signed-in members who have notifications on.
  const pushOn = profile?.push_enabled && !profile.is_banned;
  useEffect(() => {
    if (pushOn) registerForPush().catch(() => {});
  }, [pushOn]);

  // Tapping a "new prompt" notification opens its thread.
  useEffect(() => {
    const open = (data: Record<string, unknown> | undefined) => {
      const id = data?.prompt_id;
      if (typeof id === 'string') router.push({ pathname: '/prompt/[id]', params: { id } });
      else if (data?.route === 'spotlight') router.push('/spotlight');
      else if (data?.route === 'feedback') router.push('/feedback-inbox' as Href);
    };
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data));
    // A push that arrives while the app is open refreshes the inbox and the bell badge.
    const recv = Notifications.addNotificationReceivedListener(() => void queryClient.invalidateQueries({ queryKey: keys.notifications }));
    Notifications.getLastNotificationResponseAsync().then((r) => r && open(r.notification.request.content.data));
    return () => {
      sub.remove();
      recv.remove();
    };
  }, [router]);

  if (!ready) return null;

  const signedIn = !!session;
  const profileFailed = signedIn && !profile;
  const banned = signedIn && !!profile?.is_banned;
  const needsOnboarding = signedIn && !!profile && !banned && !profile.onboarded;
  const ownerMode = signedIn && !!profile && !banned && isOwner && !viewAsUser && !needsOnboarding;
  const userMode = signedIn && !!profile && !banned && !ownerMode && !needsOnboarding;

  return (
    <>
      <StatusBar style={name === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade_from_bottom' }}>
        <Stack.Protected guard={!signedIn && !introSeen}>
          <Stack.Screen name="welcome" />
        </Stack.Protected>
        <Stack.Protected guard={!signedIn && !!introSeen}>
          <Stack.Screen name="login" />
        </Stack.Protected>
        <Stack.Protected guard={profileFailed && !!error}>
          <Stack.Screen name="profile-error" />
        </Stack.Protected>
        <Stack.Protected guard={needsOnboarding}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={banned}>
          <Stack.Screen name="banned" />
        </Stack.Protected>
        <Stack.Protected guard={userMode}>
          <Stack.Screen name="(user)" />
        </Stack.Protected>
        <Stack.Protected guard={ownerMode}>
          <Stack.Screen name="(owner)" />
        </Stack.Protected>
        <Stack.Protected guard={userMode || ownerMode}>
          <Stack.Screen name="prompt/[id]" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="compose" options={{ presentation: 'modal' }} />
          <Stack.Screen name="watch" options={{ animation: 'slide_from_bottom' }} />
          <Stack.Screen name="feedback" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="feedback-inbox" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="app-errors" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="notifications" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="spotlight" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="suggest" options={{ presentation: 'modal' }} />
          <Stack.Screen name="activity" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="stat-list" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="content-queue" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="edit-profile" options={{ animation: 'slide_from_right' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  useEffect(() => installErrorReporter(), []);
  useAutoUpdate();
  useApkUpdatePrompt();
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  if (!fontsLoaded) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <AuthProvider>
              <ProfileProvider>
                <ToastProvider>
                  <TourProvider>
                    <RootStack />
                  </TourProvider>
                  <UpdateBanner />
                  <AppDialogHost />
                </ToastProvider>
              </ProfileProvider>
            </AuthProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
