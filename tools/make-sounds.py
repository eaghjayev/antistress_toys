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
for f in os.listdir(OUT):  # start clean so removed sounds don't linger
    if f.endswith('.wav'):
        os.remove(os.path.join(OUT, f))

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

# ---- smash room (44.1 kHz) ----
# Modelled on how real things break: every fragment rings at its own pitch (set by its
# size and material) and bounces several times with shorter and shorter gaps, which is
# what makes a real rattle. The break itself is a dense spray of tiny cracks. A small-room
# echo goes on top. Timings roughly match when shards land on screen.
from scipy.signal import fftconvolve

SR44 = 44100
MAT = {  # mode ratios, decay of the lowest mode (s), bounce restitution
    'glass': ([1, 2.76, 5.40, 8.93], (0.03, 0.12), 0.45),
    'ceramic': ([1, 1.73, 2.33, 2.9], (0.008, 0.03), 0.35),
    'plastic': ([1, 2.1, 3.7], (0.004, 0.012), 0.25),
    'metal': ([1, 2.76, 5.40], (0.08, 0.25), 0.5),
}


def write44(name, x, peak=0.95):
    x = np.asarray(x, dtype=float)
    x = x / max(1e-6, np.max(np.abs(x))) * peak
    with wave.open(os.path.join(OUT, name + '.wav'), 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR44)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())


def modal(out, t0, f0, mat, amp, decay=None, rng=np.random):
    """One hit on a small object: a few inharmonic modes, higher ones dying faster."""
    ratios, (d0, d1), _ = MAT[mat]
    tau = decay if decay else rng.uniform(d0, d1)
    s0 = int(t0 * SR44)
    if s0 >= len(out) or amp < 1e-4:
        return
    m = min(len(out) - s0, int(tau * 6 * SR44) + 64)
    k = np.arange(m) / SR44
    y = np.zeros(m)
    for i, r in enumerate(ratios):
        f = f0 * r * rng.uniform(0.97, 1.03)
        if f > SR44 * 0.45:
            continue
        y += (1 / r ** 0.6) * np.sin(2 * np.pi * f * k + rng.uniform(0, 6.28)) * np.exp(-k / (tau / r ** 0.7))
    y[:2] += rng.uniform(-1, 1, 2) * 0.6  # the contact click
    out[s0:s0 + m] += amp * y


def bounces(out, t0, mat, f0, energy, rng):
    """A fragment landing and bouncing: gaps and loudness shrink with each bounce."""
    e = MAT[mat][2]
    dt = rng.uniform(0.03, 0.09) * (0.5 + energy)
    t, a = t0, energy
    for _ in range(9):
        modal(out, t, f0 * rng.uniform(0.98, 1.02), mat, a, rng=rng)
        a *= e * rng.uniform(0.75, 1.15)
        dt *= e * rng.uniform(0.85, 1.1)
        t += dt
        if a < 0.01 or dt < 0.003:
            break
    for _ in range(rng.integers(1, 4)):  # settling ticks as it slides to a stop
        modal(out, t + rng.uniform(0.01, 0.08), f0 * 1.1, mat, a * 0.5, rng=rng)


def spray(out, mat, count, span, lo, hi, amp, rng):
    """The break itself: hundreds of micro-cracks in the first few tens of ms."""
    for _ in range(count):
        tt = rng.exponential(span / 3)
        modal(out, tt, rng.uniform(lo, hi), mat, amp * np.exp(-tt / span) * rng.uniform(0.3, 1), decay=rng.uniform(0.0015, 0.005), rng=rng)


def room(x, rng, rt=0.4, wet=0.22):
    n = int(rt * 1.2 * SR44)
    t = np.arange(n) / SR44
    ir = rng.normal(0, 1, n) * np.exp(-t * 6.9 / rt)
    ir = lfilter(*butter(2, 5000 / (SR44 / 2), 'lowpass'), ir)
    for d, a in [(0.007, 6), (0.013, 5), (0.019, 4), (0.027, 3), (0.034, 2.5), (0.043, 2)]:
        ir[int(d * SR44)] += a
    ir /= np.sqrt(np.sum(ir ** 2))
    w = fftconvolve(x, ir)[:len(x)]
    return x + wet * w * (np.max(np.abs(x)) / max(1e-6, np.max(np.abs(w))))


def thud(out, f_start, f_end, dur, amp):
    n = min(len(out), int(dur * 4 * SR44))
    k = np.arange(n) / SR44
    f = f_start * (f_end / f_start) ** np.clip(k / dur, 0, 1)
    out[:n] += amp * np.sin(2 * np.pi * np.cumsum(f) / SR44) * np.exp(-k / dur)


def noise_burst(out, t0, dur, lo, hi, amp, rng):
    s0 = int(t0 * SR44)
    n = min(len(out) - s0, int(dur * 5 * SR44))
    if n <= 0:
        return
    k = np.arange(n) / SR44
    b = butter(2, [lo / (SR44 / 2), min(0.99, hi / (SR44 / 2))], 'bandpass')
    y = lfilter(*b, rng.uniform(-1, 1, n))
    out[s0:s0 + n] += amp * y / max(1e-6, np.max(np.abs(y))) * np.exp(-k / dur)


def smash_sound(name, kind, seed):
    rng = np.random.default_rng(seed)
    dur = {'ceramic': 1.5, 'glass': 1.7, 'printer': 1.6, 'phone': 1.5, 'tv': 2.2}[kind]
    x = np.zeros(int(dur * SR44))
    land = lambda: min(dur - 0.4, 0.2 + rng.gamma(2.2, 0.11))  # shards reach the floor spread out, mostly 0.3-0.7 s
    mid = {'ceramic': 'ceramic', 'glass': 'glass', 'printer': 'plastic', 'phone': 'glass', 'tv': 'glass'}[kind]
    for _ in range(16):  # pieces knocking into each other in the air
        tt = rng.uniform(0.02, 0.32)
        modal(x, tt, rng.uniform(2000, 7000) if mid == 'glass' else rng.uniform(1200, 4000), mid, 0.12 * rng.uniform(0.3, 1), rng=rng)
    if kind == 'glass':
        noise_burst(x, 0, 0.004, 2500, 16000, 1.0, rng)
        modal(x, 0, rng.uniform(1300, 2400), 'glass', 0.5, decay=0.012, rng=rng)
        spray(x, 'glass', 420, 0.05, 3500, 12000, 0.35, rng)
        for _ in range(70):
            bounces(x, land(), 'glass', rng.uniform(2500, 8000), rng.uniform(0.08, 0.35), rng)
    elif kind == 'ceramic':
        noise_burst(x, 0, 0.005, 1500, 9000, 1.0, rng)
        thud(x, 260, 120, 0.03, 0.45)
        modal(x, 0, rng.uniform(700, 1300), 'ceramic', 0.8, decay=0.02, rng=rng)
        spray(x, 'ceramic', 180, 0.04, 1800, 7000, 0.4, rng)
        for _ in range(38):
            bounces(x, land(), 'ceramic', rng.uniform(1400, 4800), rng.uniform(0.12, 0.45), rng)
        for _ in range(4):  # a few big chunks
            bounces(x, land(), 'ceramic', rng.uniform(600, 1100), rng.uniform(0.4, 0.7), rng)
    elif kind == 'printer':
        noise_burst(x, 0, 0.012, 400, 5000, 1.0, rng)
        thud(x, 140, 50, 0.08, 0.9)
        spray(x, 'plastic', 160, 0.06, 500, 2500, 0.5, rng)
        for _ in range(26):
            bounces(x, land(), 'plastic', rng.uniform(400, 1500), rng.uniform(0.2, 0.6), rng)
        for _ in range(6):
            bounces(x, land(), 'metal', rng.uniform(3000, 7000), rng.uniform(0.05, 0.15), rng)
        t = np.arange(len(x)) / SR44
        buzz = np.sign(np.sin(2 * np.pi * 120 * t)) * 0.16 * np.exp(-np.clip(t - 0.05, 0, None) / 0.3) * (t > 0.05)
        x += lfilter(*butter(2, 1200 / (SR44 / 2), 'lowpass'), buzz) * 1.6
        noise_burst(x, 0.45, 0.15, 2000, 6000, 0.12, rng)  # a sheet of paper
    elif kind == 'phone':
        noise_burst(x, 0, 0.003, 3000, 16000, 0.9, rng)
        thud(x, 420, 180, 0.02, 0.6)
        modal(x, 0, rng.uniform(800, 1200), 'metal', 0.35, decay=0.05, rng=rng)
        spray(x, 'glass', 160, 0.03, 4000, 12000, 0.3, rng)
        for _ in range(24):
            bounces(x, land(), 'glass', rng.uniform(3500, 8500), rng.uniform(0.06, 0.22), rng)
        for _ in range(7):
            bounces(x, land(), 'metal', rng.uniform(2500, 6000), rng.uniform(0.08, 0.2), rng)
        for _ in range(8):
            bounces(x, land(), 'plastic', rng.uniform(800, 2000), rng.uniform(0.15, 0.4), rng)
        t = np.arange(int(0.09 * SR44)) / SR44  # the phone's last little chirp
        chirp = np.sign(np.sin(2 * np.pi * np.cumsum(1300 * (420 / 1300) ** (t / 0.09)) / SR44)) * (np.sin(2 * np.pi * 40 * t) > 0)
        s0 = int(0.06 * SR44)
        x[s0:s0 + len(t)] += 0.08 * chirp
    else:  # tv
        thud(x, 95, 38, 0.14, 1.0)
        noise_burst(x, 0, 0.02, 300, 3000, 0.7, rng)
        noise_burst(x, 0.002, 0.004, 2500, 16000, 0.9, rng)
        spray(x, 'glass', 650, 0.08, 2500, 11000, 0.35, rng)
        spray(x, 'plastic', 120, 0.06, 400, 1800, 0.4, rng)
        noise_burst(x, 0.04, 0.05, 80, 400, 0.6, rng)  # the electric pop
        for _ in range(80):
            bounces(x, land() + 0.05, 'glass', rng.uniform(2200, 8000), rng.uniform(0.08, 0.35), rng)
        for _ in range(22):
            bounces(x, land() + 0.05, 'plastic', rng.uniform(350, 1400), rng.uniform(0.2, 0.6), rng)
        t = np.arange(len(x)) / SR44
        hum = sum(np.sin(2 * np.pi * 50 * h * t) / h for h in (1, 2, 3, 5)) * 0.12 * np.exp(-t / 0.5) * (t > 0.05)
        x += hum
        for _ in range(35):  # sparks
            noise_burst(x, rng.uniform(0.05, 0.9), 0.002, 3000, 12000, rng.uniform(0.05, 0.2), rng)
    write44(name, room(x, rng))


for i in range(4):
    smash_sound(f'smash_ceramic{i}', 'ceramic', 100 + i)
    smash_sound(f'smash_glass{i}', 'glass', 200 + i)
for i in range(2):
    smash_sound(f'smash_printer{i}', 'printer', 300 + i)
for i in range(3):
    smash_sound(f'smash_phone{i}', 'phone', 400 + i)
    smash_sound(f'smash_tv{i}', 'tv', 500 + i)

# one shard landing on screen, per material
for mat, lo, hi in [('glass', 3000, 8000), ('ceramic', 1500, 4500), ('plastic', 500, 1600), ('metal', 2500, 6500)]:
    for i in range(3):
        rng = np.random.default_rng(600 + i + len(mat) * 10)
        x = np.zeros(int(0.35 * SR44))
        bounces(x, 0.0, mat, rng.uniform(lo, hi), 0.8, rng)
        write44(f'clink_{mat}{i}', x, 0.7)

# a drink hitting the wall: splash plus a few drips
for i in range(2):
    rng = np.random.default_rng(700 + i)
    x = np.zeros(int(0.9 * SR44))
    noise_burst(x, 0, 0.06, 500, 3000, 0.8, rng)
    noise_burst(x, 0.01, 0.12, 1500, 6000, 0.3, rng)
    for _ in range(10):
        t0 = rng.uniform(0.1, 0.8)
        n = int(0.04 * SR44)
        k = np.arange(n) / SR44
        f = rng.uniform(350, 600) * (2.2 ** (k / 0.04))
        s0 = int(t0 * SR44)
        x[s0:s0 + n] += rng.uniform(0.05, 0.15) * np.sin(2 * np.pi * np.cumsum(f) / SR44) * np.exp(-k / 0.012)
    write44(f'drink{i}', room(x, rng, 0.3, 0.15), 0.8)

rng = np.random.default_rng(50)  # broom sweep with the shard rattle in it
n = int(0.9 * SR44)
t = np.arange(n) / SR44
sw = lfilter(*butter(2, [600 / 22050, 3500 / 22050], 'bandpass'), rng.uniform(-1, 1, n))
sw = sw / np.max(np.abs(sw)) * np.sin(np.pi * t / 0.9) * (0.75 + 0.25 * np.sin(2 * np.pi * 13 * t))
for _ in range(60):
    modal(sw, rng.uniform(0.05, 0.8), rng.uniform(2000, 7000), 'glass', 0.15, decay=0.01, rng=rng)
write44('sweep', sw, 0.7)

# ---- typed list of the bundled sounds for the app ----
names = sorted(f[:-4] for f in os.listdir(OUT) if f.endswith('.wav'))
ts = ['// Generated by tools/make-sounds.py. Do not edit by hand.', 'export const SOUNDS = {']
ts += [f"  {n}: require('../../assets/sounds/{n}.wav')," for n in names]
ts += ['} as const;', '', 'export type SoundName = keyof typeof SOUNDS;', '']
with open(os.path.join(os.path.dirname(__file__), '..', 'src', 'lib', 'sounds.generated.ts'), 'w') as fh:
    fh.write('\n'.join(ts))

print('wrote', len(os.listdir(OUT)), 'sounds to', os.path.abspath(OUT))
