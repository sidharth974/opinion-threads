import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/** Whether the welcome tour has been seen on this device (null while loading). */
const KEY = 'ot.intro_seen';
let seen: boolean | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

AsyncStorage.getItem(KEY)
  .then((v) => {
    seen = v === '1';
    emit();
  })
  .catch(() => {
    seen = true;
    emit();
  });

export function markIntroSeen() {
  seen = true;
  AsyncStorage.setItem(KEY, '1').catch(() => {});
  emit();
}

export function useIntroSeen(): boolean | null {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => seen,
    () => seen,
  );
}
