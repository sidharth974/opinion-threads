import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Linking, Platform } from 'react-native';

import { isNewerVersion } from '@/lib/version';

const REPO = 'sidharth974/opinion-threads';
const PAGE = 'https://sidharth974.github.io/opinion-threads/#install';
const SNOOZE_KEY = 'ot.apk_update_snooze';
const SNOOZE_MS = 24 * 60 * 60 * 1000;
const FILE_PREFIX = 'ot-update-';

export type UpdateState =
  | { kind: 'idle' }
  | { kind: 'available'; tag: string; version: string; url: string; size: number }
  | { kind: 'downloading'; tag: string; version: string; pct: number }
  | { kind: 'ready'; tag: string; version: string; uri: string }
  | { kind: 'error'; tag: string; version: string; message: string };

let state: UpdateState = { kind: 'idle' };
const listeners = new Set<() => void>();
const set = (s: UpdateState) => {
  state = s;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};
export const useUpdateState = () => useSyncExternalStore(subscribe, () => state);

const apkPath = (tag: string) => `${FileSystem.cacheDirectory}${FILE_PREFIX}${tag.replace(/[^\w.-]/g, '_')}.apk`;
let release: { tag: string; url: string; size: number } | null = null;
let download: FileSystem.DownloadResumable | null = null;

/** Remove APKs left over from older updates. */
async function cleanOld(keep?: string) {
  try {
    const dir = FileSystem.cacheDirectory!;
    for (const f of await FileSystem.readDirectoryAsync(dir)) {
      if (f.startsWith(FILE_PREFIX) && (!keep || !keep.endsWith(f))) await FileSystem.deleteAsync(dir + f, { idempotent: true });
    }
  } catch {
    // Best effort.
  }
}

/** Opens Android's installer on the downloaded file. Android always asks the user to confirm. */
export async function installUpdate() {
  if (state.kind !== 'ready') return;
  const s = state;
  try {
    const content = await FileSystem.getContentUriAsync(s.uri);
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: content,
      flags: 1, // FLAG_GRANT_READ_URI_PERMISSION
      type: 'application/vnd.android.package-archive',
    });
  } catch {
    set({ kind: 'error', tag: s.tag, version: s.version, message: "Couldn't open the installer." });
  }
}

export async function startUpdate() {
  if (state.kind !== 'available' && state.kind !== 'error') return;
  const r = release;
  if (!r) return;
  const version = r.tag.replace(/^v/i, '');
  const uri = apkPath(r.tag);
  set({ kind: 'downloading', tag: r.tag, version, pct: 0 });
  try {
    await FileSystem.deleteAsync(uri, { idempotent: true });
    download = FileSystem.createDownloadResumable(r.url, uri, {}, (p) => {
      const total = p.totalBytesExpectedToWrite || r.size;
      if (total > 0 && state.kind === 'downloading') set({ kind: 'downloading', tag: r.tag, version, pct: Math.min(0.99, p.totalBytesWritten / total) });
    });
    const res = await download.downloadAsync();
    download = null;
    if (!res || res.status !== 200) throw new Error('download failed');
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || (r.size > 0 && 'size' in info && info.size !== r.size)) throw new Error('incomplete download');
    set({ kind: 'ready', tag: r.tag, version, uri });
    await installUpdate();
  } catch {
    download = null;
    await FileSystem.deleteAsync(uri, { idempotent: true }).catch(() => {});
    set({ kind: 'error', tag: r.tag, version, message: "The download didn't finish. Check your connection and try again." });
  }
}

export function dismissUpdate() {
  if (state.kind === 'downloading') return;
  const tag = 'tag' in state ? state.tag : null;
  if (tag) void AsyncStorage.setItem(SNOOZE_KEY, `${tag}|${Date.now() + SNOOZE_MS}`);
  set({ kind: 'idle' });
}

export const openDownloadPage = () => void Linking.openURL(release?.url ?? PAGE);

/**
 * Native changes (icon, native modules, permissions) can't ship over the air, so the Android app checks the
 * latest GitHub release, downloads the new APK in the app, and opens Android's installer (one confirm tap).
 */
export function useApkUpdatePrompt() {
  useEffect(() => {
    if (__DEV__ || Platform.OS !== 'android') return;
    const current = Constants.expoConfig?.version;
    if (!current) return;

    const check = async () => {
      if (state.kind !== 'idle') return;
      try {
        const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
        if (!res.ok) return;
        const rel = (await res.json()) as { tag_name?: string; assets?: { name: string; size: number; browser_download_url: string }[] };
        const tag = rel.tag_name;
        if (!tag || !isNewerVersion(tag, current)) {
          void cleanOld();
          return;
        }
        const snoozed = await AsyncStorage.getItem(SNOOZE_KEY);
        if (snoozed) {
          const [v, until] = snoozed.split('|');
          if (v === tag && Number(until) > Date.now()) return;
        }
        const asset = rel.assets?.find((a) => a.name.endsWith('.apk'));
        if (!asset) return;
        release = { tag, url: asset.browser_download_url, size: asset.size };
        const version = tag.replace(/^v/i, '');
        const uri = apkPath(tag);
        void cleanOld(uri);
        const have = await FileSystem.getInfoAsync(uri);
        if (state.kind !== 'idle') return;
        if (have.exists && 'size' in have && have.size === asset.size) set({ kind: 'ready', tag, version, uri });
        else set({ kind: 'available', tag, version, url: asset.browser_download_url, size: asset.size });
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
