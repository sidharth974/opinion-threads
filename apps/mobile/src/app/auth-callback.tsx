import { Redirect } from 'expo-router';

/**
 * The OAuth redirect (opinionthreads:///auth-callback?code=…) lands here when the system opens the app from the
 * browser. The code is exchanged in lib/auth.ts; this route only has to exist and hand over to the auth guards.
 */
export default function AuthCallback() {
  return <Redirect href="/" />;
}
