"""Render Unwind's sound effects to small WAV files in assets/sounds.

The web version synthesized these live with Web Audio. These are the same recipes
(oscillators with pitch sweeps, filtered noise, short envelopes), rendered offline.

Run:  python3 tools/make-sounds.py
Needs numpy and scipy.
"""
import os
import wave
import numpy as np
from scipy.signal import lfilter

SR = 22050
MIN_LEN = 0.3  # seconds; see save()
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sounds')
rng = np.random.default_rng(7)


def env(n, peak, attack=0.004):
    """Fast attack, exponential fall to silence (like the web env())."""
    t = np.arange(n) / SR
    dur = n / SR
    a = max(1, int(attack * SR))
    g = peak * (1e-4 / peak) ** (np.clip(t - attack, 0, None) / max(1e-3, dur - attack))
    g[:a] = np.linspace(1e-4, peak, a)
    return g


def tone(kind, f0, f1, dur, peak, delay=0.0):
    n = int((dur + 0.05) * SR)
    t = np.arange(n) / SR
    f = f0 * (f1 / f0) ** np.clip(t / dur, 0, 1) if f1 else np.full(n, float(f0))
    ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == 'sine':
        w = np.sin(ph)
    elif kind == 'square':
        w = np.sign(np.sin(ph)) * 0.6
    elif kind == 'sawtooth':
        w = 2 * ((ph / (2 * np.pi)) % 1) - 1
    else:  # triangle
        w = 2 * np.abs(2 * ((ph / (2 * np.pi)) % 1) - 1) - 1
    out = w * env(n, peak)
    return np.concatenate([np.zeros(int(delay * SR)), out])


def biquad(x, kind, f, q):
    """Time-varying RBJ biquad. f is an array of cutoff frequencies (Hz)."""
    y = np.zeros_like(x)
    blk = 64
    zi = np.zeros(2)
    for s in range(0, len(x), blk):
        fc = float(np.clip(f[min(s, len(f) - 1)], 20, SR * 0.45))
        w0 = 2 * np.pi * fc / SR
        al = np.sin(w0) / (2 * q)
        c = np.cos(w0)
        if kind == 'lowpass':
            b = [(1 - c) / 2, 1 - c, (1 - c) / 2]
        elif kind == 'highpass':
            b = [(1 + c) / 2, -(1 + c), (1 + c) / 2]
        else:  # bandpass (constant peak gain)
            b = [al, 0, -al]
        a = [1 + al, -2 * c, 1 - al]
        b = np.array(b) / a[0]
        a = np.array(a) / a[0]
        seg, zi = lfilter(b, a, x[s:s + blk], zi=zi)
        y[s:s + blk] = seg
    return y


def noise(dur, peak, kind, f0, f1=None, q=1.0, delay=0.0):
    n = int((dur + 0.05) * SR)
    t = np.arange(n) / SR
    f = f0 * (f1 / f0) ** np.clip(t / dur, 0, 1) if f1 else np.full(n, float(f0))
    x = biquad(rng.uniform(-1, 1, n), kind, f, q)
    x /= max(1e-6, np.max(np.abs(x))) / 0.9
    out = x * env(n, peak, 0.003)
    return np.concatenate([np.zeros(int(delay * SR)), out])


def mix(*parts):
    n = max(len(p) for p in parts)
    out = np.zeros(n)
    for p in parts:
        out[:len(p)] += p
    return out


def save(name, x, norm=None):
    x = np.asarray(x, dtype=float)
    if norm:
        x = x / max(1e-6, np.max(np.abs(x))) * norm
    x = np.clip(x, -1, 1)
    # trim trailing silence
    nz = np.nonzero(np.abs(x) > 1e-3)[0]
    if len(nz):
        x = x[:min(len(x), nz[-1] + int(0.02 * SR))]
    # iOS players can drop very short clips (tens of milliseconds), so pad every
    # one-shot sound with trailing silence to at least MIN_LEN seconds.
    if len(x) < int(MIN_LEN * SR):
        x = np.concatenate([x, np.zeros(int(MIN_LEN * SR) - len(x))])
    data = (x * 32767).astype('<i2').tobytes()
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data)


def save_loop(name, x, fade=0.25):
    """Make a seamless loop by crossfading the tail into the head."""
    f = int(fade * SR)
    x = np.asarray(x, dtype=float)
    head, body, tail = x[:f], x[f:-f], x[-f:]
    k = np.linspace(0, 1, f)
    start = tail * (1 - k) + head * k
    y = np.concatenate([start, body])
    y = np.clip(y, -1, 1)
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((y * 32767).astype('<i2').tobytes())


os.makedirs(OUT, exist_ok=True)

# ---- shared ----
for i in range(8):
    p = 1 + i * 0.07
    save(f'pop{i}', mix(tone('sine', 620 * p, 170 * p, 0.09, 0.5), noise(0.02, 0.22, 'bandpass', 2600 * p, None, 1.5)))
save('click', mix(noise(0.012, 0.55, 'bandpass', 3400, None, 2), tone('square', 1500, 900, 0.015, 0.06), noise(0.01, 0.3, 'bandpass', 2300, None, 2, 0.035)))
save('squish', noise(0.24, 0.47, 'lowpass', 280, 1300, 5))
for name, a in [('boing_soft', 0.3), ('boing', 0.6), ('boing_big', 1.0)]:
    n = int(0.48 * SR)
    t = np.arange(n) / SR
    f = (170 + 130 * a) * (105 / (170 + 130 * a)) ** np.clip(t / 0.38, 0, 1) + 28 * a * np.sin(2 * np.pi * 13 * t)
    save(name, np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.06 + 0.24 * a, 0.01))
save('creak', tone('sawtooth', 95, 55, 0.14, 0.05), norm=0.35)
save('plop', mix(tone('sine', 420, 140, 0.12, 0.35), noise(0.06, 0.3, 'lowpass', 900, 300, 2)))

# chimes and little tunes
for name, f in [('bell_g4', 392.0), ('bell_c5', 523.25), ('bell_e4', 329.63), ('bell_a4', 440.0)]:
    save(name, mix(tone('sine', f, None, 1.4, 0.15)), norm=0.5)
save('arp', mix(*[tone('sine', f, None, 0.6, 0.14, i * 0.18) for i, f in enumerate([523.25, 659.25, 783.99])]), norm=0.55)
save('arp_fast', mix(*[tone('sine', f, None, 0.3, 0.16, i * 0.1) for i, f in enumerate([523.25, 659.25, 783.99])]), norm=0.55)
save('gone', mix(*[tone('sine', f, None, 1.1, 0.1, i * 0.28) for i, f in enumerate([523.25, 659.25, 783.99])]), norm=0.45)
save('win', mix(*[tone('sine', f, None, 0.35, 0.18, i * 0.12) for i, f in enumerate([523.25, 659.25, 783.99, 1046.5])]), norm=0.6)
save('gold', mix(*[tone('sine', f, None, 0.25, 0.14, i * 0.06) for i, f in enumerate([988, 1319, 1568])]), norm=0.5)
save('unlock', mix(tone('sine', 523, None, 0.3, 0.16), tone('sine', 784, None, 0.3, 0.16, 0.12)), norm=0.5)
save('beep', tone('sine', 660, None, 0.12, 0.2), norm=0.45)
save('go', tone('sine', 990, None, 0.2, 0.25), norm=0.5)

# click board
save('rocker', mix(noise(0.02, 0.6, 'bandpass', 1200, None, 2), tone('sine', 120, 70, 0.05, 0.3)))
save('keydown', mix(noise(0.018, 0.7, 'bandpass', 2600, None, 3), tone('triangle', 240, 140, 0.03, 0.25)))
save('keyup', noise(0.012, 0.35, 'bandpass', 3400, None, 3))
save('bigbtn', mix(tone('square', 140, 60, 0.07, 0.12), noise(0.03, 0.5, 'lowpass', 900, None, 1)))
save('tick', noise(0.008, 0.5, 'bandpass', 4200, None, 4))
save('thunk', tone('sine', 110, 60, 0.08, 0.35))

# ---- worry shredder ----
n = int(3.0 * SR)
t = np.arange(n) / SR
motor = biquad(rng.uniform(-1, 1, n), 'bandpass', np.full(n, 900.0), 0.7)
motor = motor / np.max(np.abs(motor)) * 0.5 + 0.12 * (2 * ((72 * t) % 1) - 1)
save_loop('motor', motor * 0.8)
for i in range(3):
    save(f'crunch{i}', noise(0.02, 0.4, 'highpass', 2200 + i * 600, None, 1))
save('stall', noise(0.14, 0.5, 'lowpass', 480, None, 1.2))
save('grab', noise(0.09, 0.55, 'bandpass', 1300, None, 1.4))
save('rustle', noise(0.05, 0.25, 'highpass', 3500, None, 1))
save('clunk', tone('sine', 110, 55, 0.3, 0.4))
fire = biquad(rng.uniform(-1, 1, int(4 * SR)), 'lowpass', np.full(int(4 * SR), 520.0), 0.7)
fire = fire / np.max(np.abs(fire)) * 0.55
for k in range(70):  # crackles baked into the bed
    s = int(rng.uniform(0, 3.9) * SR)
    c = noise(0.01 + rng.uniform() * 0.02, 0.25 + rng.uniform() * 0.35, 'highpass', 1800 + rng.uniform() * 2500, None, 1)
    fire[s:s + len(c)] += c[:len(fire) - s]
save_loop('fire', fire * 0.85)
save('strike', mix(noise(0.16, 0.6, 'highpass', 3200, None, 1.2), noise(0.45, 0.3, 'bandpass', 700, 1600, 1)))
save('ignite', noise(0.6, 0.6, 'lowpass', 250, 900, 1))
for i in range(3):
    save(f'crinkle{i}', noise(0.02 + i * 0.008, 0.45, 'highpass', 2500 + i * 1200, None, 1))
save('crumple', noise(0.12, 0.55, 'highpass', 2000, None, 1))
save('unfold', noise(0.3, 0.12, 'highpass', 4500, None, 1))
save('whoosh', noise(0.35, 0.35, 'bandpass', 500, 2200, 1.2))
save('tink', mix(tone('triangle', 1300, 1150, 0.25, 0.2), noise(0.04, 0.35, 'bandpass', 2600, None, 2)))
save('thud', mix(tone('sine', 140, 60, 0.18, 0.5), noise(0.08, 0.45, 'lowpass', 700, None, 1)))

# ---- beat the boss ----
save('slap', mix(noise(0.07, 0.9, 'highpass', 1100, None, 0.7), tone('sine', 150, 60, 0.09, 0.45)))
save('squeak', mix(tone('sawtooth', 650, 1400, 0.09, 0.12), tone('sawtooth', 1400, 520, 0.32, 0.1, 0.09)), norm=0.5)
save('splat', mix(noise(0.28, 0.75, 'lowpass', 1000, 180, 1), tone('sine', 120, 45, 0.16, 0.4)))
save('splash', mix(noise(0.4, 0.5, 'bandpass', 1900, 450, 0.8), *[tone('sine', 900 + rng.uniform() * 700, 1800, 0.05, 0.06, 0.08 + i * 0.07) for i in range(4)]))
save('bonk', mix(tone('triangle', 280, 110, 0.14, 0.6), noise(0.04, 0.5, 'bandpass', 900, None, 2)))
save('swish', noise(0.16, 0.3, 'bandpass', 500, 2600, 1.2))
save('oof', tone('sine', 190, 85, 0.16, 0.4))

# ---- spinner hum (pitch follows playback rate) ----
n = int(2.0 * SR)
t = np.arange(n) / SR
hum = 2 * ((60 * t) % 1) - 1 + 0.8 * (2 * np.abs(2 * ((120 * t) % 1) - 1) - 1)
hum = biquad(hum, 'lowpass', np.full(n, 700.0), 0.7)
save_loop('hum', hum / np.max(np.abs(hum)) * 0.6, fade=0.05)

# ---- breathe ambience ----
n = int(8 * SR)
rain = biquad(rng.uniform(-1, 1, n), 'bandpass', np.full(n, 1400.0), 0.5)
rain = rain / np.max(np.abs(rain)) * 0.35
for k in range(int(8 / 0.07 * 0.6)):
    s = int(rng.uniform(0, 7.9) * SR)
    d = tone('sine', 1800 + rng.uniform() * 2400, 600, 0.03, 0.02 + rng.uniform() * 0.03)
    rain[s:s + len(d)] += d[:n - s]
save_loop('rain', rain, fade=0.5)
period = 11.0
n = int(period * SR)
t = np.arange(n) / SR
lfo = np.sin(2 * np.pi * t / period)
src = rng.uniform(-1, 1, n)
ocean = biquad(src, 'lowpass', 600 + 350 * lfo, 0.7)
ocean = ocean / np.max(np.abs(ocean)) * (0.3 + 0.25 * lfo)
save_loop('ocean', ocean, fade=0.6)

# ---- bubble wrap: a real pop is an instant crack, a short plastic ring, a puff of air
# and a soft low thump. No build-up before the crack, so the sound lands on the tap.
# Rendered at 44.1 kHz so the crack keeps its bite.
from scipy.signal import butter


def bubble_pop(seed, small=False):
    r = np.random.default_rng(seed)
    sr = 44100
    n = int(0.3 * sr)
    t = np.arange(n) / sr
    hp = butter(2, (1400 if small else 900) / (sr / 2), 'highpass')
    crack = lfilter(*hp, r.uniform(-1, 1, n)) * np.exp(-t / (0.0016 if small else 0.0024))
    res = np.zeros(n)
    for _ in range(3):  # stiff plastic membrane modes
        f = r.uniform(2400, 5200) if small else r.uniform(1300, 3600)
        tau = r.uniform(0.003, 0.006) if small else r.uniform(0.004, 0.009)
        res += r.uniform(0.5, 1.0) * np.sin(2 * np.pi * f * t + r.uniform(0, 6.28)) * np.exp(-t / tau)
    lp = butter(2, r.uniform(900, 1400) / (sr / 2), 'lowpass')
    puff = lfilter(*lp, r.uniform(-1, 1, n)) * np.exp(-t / (0.008 if small else 0.014)) * (1 - np.exp(-t / 0.0006))
    f0 = r.uniform(180, 240) if small else r.uniform(105, 160)
    thump = np.sin(2 * np.pi * f0 * t) * np.exp(-t / (0.012 if small else 0.02))
    tail = np.zeros(n)
    for _ in range(r.integers(2, 5)):  # the film settling: a couple of tiny ticks
        s0 = int(r.uniform(0.012, 0.05) * sr)
        k = np.arange(n - s0) / sr
        tail[s0:] += r.uniform(0.04, 0.1) * lfilter(*hp, r.uniform(-1, 1, n - s0)) * np.exp(-k / 0.0012)
    x = (1.0 * crack / max(1e-6, np.max(np.abs(crack))) + 0.32 * res / 3 + 0.3 * puff / max(1e-6, np.max(np.abs(puff)))
         + (0.12 if small else 0.22) * thump + tail)
    x = x / np.max(np.abs(x)) * 0.95
    with wave.open(os.path.join(OUT, ('wrapS' + str(seed - 50) if small else 'wrap' + str(seed)) + '.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())


for i in range(6):
    bubble_pop(i)
for i in range(4):
    bubble_pop(50 + i, small=True)

# ---- smash room (44.1 kHz): an impact crash, then a cascade of shards hitting the floor ----
def write44(name, x, peak=0.95):
    x = np.asarray(x, dtype=float)
    x = x / max(1e-6, np.max(np.abs(x))) * peak
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(44100)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())


def ping(n, s0, f, tau, a, sr=44100):
    """A damped sine (one shard or one clink) starting at sample s0."""
    out = np.zeros(n)
    if s0 >= n:
        return out
    k = np.arange(n - s0) / sr
    out[s0:] = a * np.sin(2 * np.pi * f * k + np.random.uniform(0, 6.28)) * np.exp(-k / tau)
    return out


def smash(seed, kind):
    np.random.seed(seed)
    sr = 44100
    dur = {'ceramic': 0.9, 'glass': 1.1, 'plastic': 0.7, 'printer': 1.2}[kind]
    n = int(dur * sr)
    t = np.arange(n) / sr
    hp = butter(2, (2500 if kind == 'glass' else 1200) / (sr / 2), 'highpass')
    bp = butter(2, [700 / (sr / 2), 3000 / (sr / 2)], 'bandpass')
    lp = butter(2, 900 / (sr / 2), 'lowpass')
    wn = np.random.uniform(-1, 1, n)
    crack = lfilter(*hp, wn) * np.exp(-t / (0.006 if kind != 'plastic' else 0.01))
    body = lfilter(*bp, wn) * np.exp(-t / 0.045)
    thump = np.sin(2 * np.pi * np.cumsum(170 * (60 / 170) ** np.clip(t / 0.12, 0, 1)) / sr) * np.exp(-t / 0.06)
    x = 1.0 * crack / np.max(np.abs(crack)) + 0.6 * body / np.max(np.abs(body)) + (0.5 if kind in ('plastic', 'printer') else 0.35) * thump
    # shard cascade: clinks, dense at first and thinning out
    count = {'ceramic': 55, 'glass': 90, 'plastic': 30, 'printer': 45}[kind]
    for _ in range(count):
        tt = min(dur - 0.05, np.random.exponential(0.16 if kind != 'glass' else 0.22) + 0.015)
        if kind == 'glass':
            f, tau = np.random.uniform(3000, 9000), np.random.uniform(0.004, 0.014)
        elif kind == 'ceramic':
            f, tau = np.random.uniform(1800, 5200), np.random.uniform(0.002, 0.006)
        else:
            f, tau = np.random.uniform(500, 1800), np.random.uniform(0.002, 0.005)
        x += ping(n, int(tt * sr), f, tau, np.random.uniform(0.15, 0.6) * np.exp(-tt * 3))
    if kind == 'printer':  # dying electronics: a buzz, sparks, a sheet of paper
        buzz = np.sign(np.sin(2 * np.pi * 120 * t)) * 0.18 * np.exp(-t / 0.25) * (t > 0.05)
        x += lfilter(*lp, buzz) * 2
        for _ in range(25):
            tt = np.random.uniform(0.05, 0.6)
            x += lfilter(*hp, np.random.uniform(-1, 1, n)) * 0.25 * np.exp(-np.clip(t - tt, 0, None) / 0.003) * (t >= tt)
        x += lfilter(*butter(2, [2000 / (sr / 2), 6000 / (sr / 2)], 'bandpass'), np.random.uniform(-1, 1, n)) * 0.12 * np.exp(-np.abs(t - 0.45) / 0.12)
    write44('smash_' + kind + str(seed % 10), x)


for i in range(3):
    smash(i, 'ceramic')
    smash(10 + i, 'glass')
for i in range(2):
    smash(20 + i, 'plastic')
smash(30, 'printer')

for i in range(4):  # one shard landing on the floor
    np.random.seed(40 + i)
    n = int(0.3 * 44100)
    write44('clink' + str(i), ping(n, 0, np.random.uniform(2500, 6000), 0.006, 1) + 0.4 * ping(n, int(0.02 * 44100), np.random.uniform(2500, 6000), 0.004, 1), 0.6)

np.random.seed(50)  # broom sweep with the shard rattle in it
n = int(0.9 * 44100)
t = np.arange(n) / 44100
sw = lfilter(*butter(2, [600 / 22050, 3500 / 22050], 'bandpass'), np.random.uniform(-1, 1, n))
sw = sw / np.max(np.abs(sw)) * np.sin(np.pi * t / 0.9) * (0.75 + 0.25 * np.sin(2 * np.pi * 13 * t))
for _ in range(40):
    sw += ping(n, int(np.random.uniform(0.05, 0.8) * 44100), np.random.uniform(2000, 6000), 0.003, 0.25)
write44('sweep', sw, 0.7)

# ---- typed list of the bundled sounds for the app ----
names = sorted(f[:-4] for f in os.listdir(OUT) if f.endswith('.wav'))
ts = ['// Generated by tools/make-sounds.py. Do not edit by hand.', 'export const SOUNDS = {']
ts += [f"  {n}: require('../../assets/sounds/{n}.wav')," for n in names]
ts += ['} as const;', '', 'export type SoundName = keyof typeof SOUNDS;', '']
with open(os.path.join(os.path.dirname(__file__), '..', 'src', 'lib', 'sounds.generated.ts'), 'w') as fh:
    fh.write('\n'.join(ts))

print('wrote', len(os.listdir(OUT)), 'sounds to', os.path.abspath(OUT))
