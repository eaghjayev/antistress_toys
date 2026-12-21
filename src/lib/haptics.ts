import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { prefs } from './store';

let last = 0;

/** A light tap, or a firm one when strong is true. Rate-limited so fast loops stay crisp. */
export function haptic(strong = false): void {
  if (Platform.OS === 'web' || !prefs().haptics) return;
  const now = Date.now();
  if (!strong && now - last < 35) return;
  last = now;
  Haptics.impactAsync(strong ? Haptics.ImpactFeedbackStyle.Heavy : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/** A soft selection tick, for dials and detents. */
export function tick(): void {
  if (Platform.OS === 'web' || !prefs().haptics) return;
  const now = Date.now();
  if (now - last < 25) return;
  last = now;
  Haptics.selectionAsync().catch(() => {});
}

export function success(): void {
  if (Platform.OS === 'web' || !prefs().haptics) return;
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}
