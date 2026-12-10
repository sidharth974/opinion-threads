import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useEffect } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { showAlert } from '@/components/ui/dialog';
import { isNewerVersion } from '@/lib/version';

const REPO = 'sidharth974/opinion-threads';
const PAGE = 'https://sidharth974.github.io/opinion-threads/#install';
const SNOOZE_KEY = 'ot.apk_update_snooze';
const SNOOZE_MS = 24 * 60 * 60 * 1000;

/**
 * Native changes (icon, native modules, permissions) can't ship over the air, so the Android app checks the
 * latest GitHub release and offers the new APK. Android still asks the user to confirm the install.
 */
export function useApkUpdatePrompt() {
  useEffect(() => {
    if (__DEV__ || Platform.OS !== 'android') return;
    const current = Constants.expoConfig?.version;
    if (!current) return;
    let shown = false;

    const check = async () => {
      if (shown) return;
      try {
        const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
        if (!res.ok) return;
        const rel = (await res.json()) as { tag_name?: string; assets?: { name: string; browser_download_url: string }[] };
        const tag = rel.tag_name;
        if (!tag || !isNewerVersion(tag, current)) return;

        const snoozed = await AsyncStorage.getItem(SNOOZE_KEY);
        if (snoozed) {
          const [v, until] = snoozed.split('|');
          if (v === tag && Number(until) > Date.now()) return;
        }
        const apk = rel.assets?.find((a) => a.name.endsWith('.apk'))?.browser_download_url ?? PAGE;
        shown = true;
        showAlert('Update available', `Version ${tag.replace(/^v/i, '')} is ready. You have ${current}. Download it, open the file and tap Install. Your data is kept.`, [
          {
            text: 'Later',
            style: 'cancel',
            onPress: () => {
              shown = false;
              void AsyncStorage.setItem(SNOOZE_KEY, `${tag}|${Date.now() + SNOOZE_MS}`);
            },
          },
          { text: 'Download', onPress: () => void Linking.openURL(apk) },
        ]);
      } catch {
        // Offline or rate-limited: try again next time the app is opened.
      }
    };

    const t = setTimeout(() => void check(), 4000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void check();
    });
    return () => {
      clearTimeout(t);
      sub.remove();
    };
  }, []);
}
