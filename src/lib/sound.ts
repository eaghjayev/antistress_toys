// Sound effects and loops, played with expo-audio from the bundled WAV files.
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { SOUNDS, type SoundName } from './sounds.generated';
import { prefs } from './store';

export type { SoundName };

type Pool = { list: AudioPlayer[]; rates: number[]; ready: boolean[]; stamp: number[]; i: number };
const pools = new Map<SoundName, Pool>();
let modeSet = false;
let stampN = 0;

function ensureMode() {
  if (modeSet) return;
  modeSet = true;
  setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'mixWithOthers' }).catch(() => {});
}

function pool(name: SoundName, size = 3): Pool {
  let p = pools.get(name);
  if (!p) {
    ensureMode();
    p = { list: [], rates: [], ready: [], stamp: [], i: 0 };
    pools.set(name, p);
  }
  // Grow (never shrink) when a toy asks for more voices for fast tapping.
  while (p.list.length < size) { p.list.push(createAudioPlayer(SOUNDS[name])); p.rates.push(1); p.ready.push(true); p.stamp.push(0); }
  return p;
}

/** Create the players for these sounds now, so the first play has no delay.
 *  voices: how many copies can play at once (use more for sounds tapped quickly). */
export function preload(names: SoundName[], voices = 3): void {
  names.forEach(n => pool(n, voices));
}

/** Play a one-shot sound. vol 0..1, rate changes speed and pitch, delay in ms.
 *  Each player is rewound in the background as soon as its sound ends, so a tap only has
 *  to start playback. Rewinding at tap time is what makes iOS sounds lag behind the finger. */
export function play(name: SoundName, vol = 1, rate = 1, delay = 0): void {
  if (!prefs().sound) return;
  if (delay > 0) { setTimeout(() => play(name, vol, rate), delay); return; }
  const p = pool(name), n = p.list.length;
  let k = -1;
  for (let m = 0; m < n; m++) { const j = (p.i + m) % n; if (p.ready[j]) { k = j; break; } }
  let rewind = false;
  if (k < 0) { k = p.i; rewind = true; } // every voice busy: reuse the oldest
  p.i = (k + 1) % n;
  const pl = p.list[k], stamp = ++stampN;
  p.ready[k] = false; p.stamp[k] = stamp;
  try {
    pl.volume = Math.max(0, Math.min(1, vol));
    if (Math.abs(p.rates[k] - rate) > 0.001) { pl.setPlaybackRate(rate); p.rates[k] = rate; }
    if (rewind) pl.seekTo(0).catch(() => {});
    pl.play();
    const ms = ((pl.duration > 0 ? pl.duration : 0.35) / rate) * 1000 + 40;
    setTimeout(() => {
      if (p.stamp[k] !== stamp) return;
      try {
        pl.pause();
        pl.seekTo(0).then(() => { if (p.stamp[k] === stamp) p.ready[k] = true; }, () => { if (p.stamp[k] === stamp) p.ready[k] = true; });
      } catch { p.ready[k] = true; }
    }, ms);
  } catch { /* a sound failing must never break a toy */ }
}

export const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)];

/** A looping sound whose volume and speed can follow the toy (motor, fire, hum, rain). */
export type Loop = { set(vol: number, rate?: number): void; fade(ms?: number): void; stop(): void };

export function loop(name: SoundName): Loop {
  ensureMode();
  let pl: AudioPlayer | null = null, started = false, vol = 0, rate = 1, timer: ReturnType<typeof setInterval> | null = null;
  const get = () => {
    if (!pl) { pl = createAudioPlayer(SOUNDS[name]); pl.loop = true; pl.volume = 0; }
    return pl;
  };
  const apply = (v: number, r: number) => {
    const p = get();
    const target = prefs().sound ? Math.max(0, Math.min(1, v)) : 0;
    try {
      if (Math.abs(target - vol) > 0.008 || (target === 0 && vol !== 0)) { p.volume = target; vol = target; }
      if (Math.abs(r - rate) > 0.01) { p.setPlaybackRate(Math.max(0.25, Math.min(2, r))); rate = r; }
      if (target > 0.001 && !started) { started = true; p.play(); }
    } catch { /* ignore */ }
  };
  return {
    set(v, r = rate) { if (timer) { clearInterval(timer); timer = null; } apply(v, r); },
    fade(ms = 600) {
      if (!pl || timer) return;
      const from = vol, steps = Math.max(1, Math.round(ms / 50));
      let k = 0;
      timer = setInterval(() => {
        k++;
        apply(from * (1 - k / steps), rate);
        if (k >= steps && timer) { clearInterval(timer); timer = null; try { pl?.pause(); } catch { /* ignore */ } started = false; }
      }, 50);
    },
    stop() {
      if (timer) { clearInterval(timer); timer = null; }
      if (pl) { try { pl.pause(); pl.remove(); } catch { /* ignore */ } }
      pl = null; started = false; vol = 0;
    }
  };
}
