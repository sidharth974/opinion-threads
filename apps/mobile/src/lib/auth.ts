import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession();

/** OAuth via Supabase (PKCE) in an in-app browser session. */
async function signInWithOAuth(provider: 'google' | 'apple'): Promise<void> {
  const redirectTo = Linking.createURL('auth-callback');
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider,
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  if (!data.url) throw new Error('No OAuth URL returned');

  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return; // cancelled / dismissed

  const url = new URL(result.url);
  const authError = url.searchParams.get('error_description') ?? url.searchParams.get('error');
  if (authError) throw new Error(authError);
  const code = url.searchParams.get('code');
  if (!code) throw new Error('Sign-in returned no auth code');
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
  if (exchangeError) throw exchangeError;
}

export const signInWithGoogle = () => signInWithOAuth('google');

export const isNativeAppleSignIn = () => Platform.OS === 'ios';

/** Apple: native sheet on iOS (identity token -> Supabase session); web OAuth elsewhere. */
export async function signInWithApple(): Promise<void> {
  if (!isNativeAppleSignIn()) return signInWithOAuth('apple');
  try {
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
    });
    if (!credential.identityToken) throw new Error('Apple sign-in returned no identity token');
    const { error } = await supabase.auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken,
    });
    if (error) throw error;
    // Apple only returns the name on the very first authorisation, so persist it now.
    const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ').trim();
    if (name) {
      const { data } = await supabase.auth.getUser();
      if (data.user) await supabase.from('profiles').update({ display_name: name.slice(0, 40) }).eq('id', data.user.id);
    }
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return;
    throw e;
  }
}

export async function signOut(): Promise<void> {
  await supabase.auth.signOut();
  queryClient.clear();
}

/** Server anonymises content, removes media and deletes the auth user (required by App Store 5.1.1(v)). */
export async function deleteAccount(): Promise<void> {
  const { error } = await supabase.functions.invoke('delete-account', { body: {} });
  if (error) {
    const ctx = (error as { context?: Response }).context;
    const body = ctx && typeof ctx.json === 'function' ? await ctx.json().catch(() => null) : null;
    throw new Error(body?.error ?? error.message);
  }
  await signOut();
}
