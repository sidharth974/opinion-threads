import * as AppleAuthentication from 'expo-apple-authentication';
import { LinearGradient } from 'expo-linear-gradient';
import { MessageSquare } from 'lucide-react-native';
import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Note } from '@/components/ui/primitives';
import { Text } from '@/components/ui/text';
import { useToast } from '@/components/ui/toast';
import { isNativeAppleSignIn, signInWithApple, signInWithGoogle } from '@/lib/auth';
import { errorMessage } from '@/lib/errors';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useTheme } from '@/theme/theme-provider';
import { withAlpha } from '@/theme/tokens';

export default function LoginScreen() {
  const { colors, name } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const [busy, setBusy] = useState<'google' | 'apple' | null>(null);

  const run = async (kind: 'google' | 'apple', fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(kind);
    try {
      await fn();
    } catch (e) {
      toast.show(errorMessage(e), 'error');
    } finally {
      setBusy(null);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <LinearGradient
        colors={[withAlpha('#D1FE17', name === 'dark' ? 0.1 : 0.22), 'transparent']}
        style={{ position: 'absolute', left: 0, right: 0, top: 0, height: '55%' }}
      />
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: 26, gap: 14, paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <View style={{ width: 58, height: 58, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <MessageSquare size={30} strokeWidth={2} color={colors.onAccent} />
        </View>
        <Text size={28} weight="bold" lineHeight={31} style={{ marginTop: 6 }} accessibilityRole="header">
          {'What do\nyou think?'}
        </Text>
        <Text size={12.5} color="muted" lineHeight={18}>
          One prompt at a time. Cast your vote, then join the conversation.
        </Text>
        <View style={{ height: 22 }} />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Continue with Google"
          disabled={!!busy || !isSupabaseConfigured}
          onPress={() => void run('google', signInWithGoogle)}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            height: 48,
            borderRadius: 999,
            backgroundColor: colors.accent,
            opacity: !isSupabaseConfigured ? 0.5 : pressed ? 0.85 : 1,
          })}>
          {busy === 'google' ? (
            <ActivityIndicator color={colors.onAccent} />
          ) : (
            <>
              <View style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 1.8, borderColor: colors.onAccent, alignItems: 'center', justifyContent: 'center' }}>
                <Text size={10} weight="bold" style={{ color: colors.onAccent }}>
                  G
                </Text>
              </View>
              <Text size={14} weight="semibold" style={{ color: colors.onAccent }}>
                Continue with Google
              </Text>
            </>
          )}
        </Pressable>

        {isNativeAppleSignIn() ? (
          <View style={{ borderRadius: 999, borderWidth: 1, borderColor: colors.border, overflow: 'hidden', opacity: busy || !isSupabaseConfigured ? 0.5 : 1 }}>
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={name === 'dark' ? AppleAuthentication.AppleAuthenticationButtonStyle.BLACK : AppleAuthentication.AppleAuthenticationButtonStyle.WHITE_OUTLINE}
              cornerRadius={999}
              style={{ height: 48 }}
              onPress={() => (busy || !isSupabaseConfigured ? undefined : void run('apple', signInWithApple))}
            />
          </View>
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Continue with Apple"
            disabled={!!busy || !isSupabaseConfigured}
            onPress={() => void run('apple', signInWithApple)}
            style={{ height: 48, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', opacity: !isSupabaseConfigured ? 0.5 : 1 }}>
            {busy === 'apple' ? <ActivityIndicator color={colors.text} /> : <Text size={14} weight="semibold">Continue with Apple</Text>}
          </Pressable>
        )}

        <Note align="center">Comments are anonymous by default. You can change that anytime.</Note>
        {!isSupabaseConfigured ? (
          <Text size={11} color="danger" style={{ textAlign: 'center' }}>
            App is missing its server configuration (EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY).
          </Text>
        ) : null}
      </View>
    </View>
  );
}
