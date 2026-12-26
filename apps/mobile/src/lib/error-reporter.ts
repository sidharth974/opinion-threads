import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

const seen = new Set<string>();

/** Sends an error to the owner's error log (own table, no third party). Never throws. */
export function reportError(e: unknown, context = ''): void {
  try {
    const err = e instanceof Error ? e : new Error(typeof e === 'string' ? e : JSON.stringify(e));
    const key = `${err.message}|${context}`;
    if (seen.has(key) || seen.size > 30) return;
    seen.add(key);
    void supabase
      .rpc('report_client_error', {
        p_message: err.message,
        p_stack: err.stack ?? null,
        p_context: context || null,
        p_version: Constants.expoConfig?.version ?? null,
        p_platform: Platform.OS,
      })
      .then(
        () => undefined,
        () => undefined,
      );
  } catch {
    /* reporting must never crash the app */
  }
}

let installed = false;
/** Hooks React Native's global error handler so uncaught JS errors reach the log, then defers to the default handler. */
export function installErrorReporter(): void {
  if (installed) return;
  installed = true;
  const EU = (globalThis as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } }).ErrorUtils;
  if (!EU) return;
  const prev = EU.getGlobalHandler();
  EU.setGlobalHandler((e, fatal) => {
    reportError(e, fatal ? 'fatal' : 'uncaught');
    prev(e, fatal);
  });
}
