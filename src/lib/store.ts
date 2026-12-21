// Small key-value store on top of AsyncStorage. Everything is read into memory once at
// startup (hydrate), so screens can read synchronously; writes go to disk in the background.
import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'unwind-';
const mem = new Map<string, unknown>();
let ready = false;

export async function hydrate(): Promise<void> {
  if (ready) return;
  try {
    const keys = (await AsyncStorage.getAllKeys()).filter(k => k.startsWith(PREFIX));
    const pairs = await AsyncStorage.multiGet(keys);
    for (const [k, v] of pairs) {
      if (v == null) continue;
      try { mem.set(k.slice(PREFIX.length), JSON.parse(v)); } catch { /* ignore a broken value */ }
    }
  } catch { /* storage unavailable: run with defaults */ }
  ready = true;
}

export function get<T>(key: string, fallback: T): T {
  return mem.has(key) ? (mem.get(key) as T) : fallback;
}

export function set<T>(key: string, value: T): void {
  mem.set(key, value);
  AsyncStorage.setItem(PREFIX + key, JSON.stringify(value)).catch(() => {});
}

export type Prefs = { sound: boolean; haptics: boolean };
export const prefs = (): Prefs => get<Prefs>('prefs', { sound: true, haptics: true });
export const setPrefs = (p: Prefs) => set('prefs', p);
