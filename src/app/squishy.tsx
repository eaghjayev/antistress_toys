// Squishy: a multi-touch soft body. Characters (blob, bread, peach, cat), textures and materials.
// Press inside to smash, grab the edge to stretch, push from outside to dent. Use several fingers.
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Stage, type Touch } from '../components/Stage';
import { Chip, Chips, Screen, Seg, TopBar, styles as ui } from '../components/ui';
import { ellipse, ellipseR, fill, path, radial, shaded, stroke, type SkCanvas } from '../lib/draw';
import { haptic } from '../lib/haptics';
import { play, preload } from '../lib/sound';
import { get, set } from '../lib/store';
import { screens } from '../theme';
import { BlendMode, ClipOp } from '@shopify/react-native-skia';

const T = screens.squishy;
const PAL: Record<string, [string, string, string]> = {
  peach: ['#FFC2AC', '#F48A66', '#C94A26'], mint: ['#C2F2DF', '#5CCFA6', '#25866A'], lilac: ['#DDD4FF', '#A893F5', '#5B3FC8'], sky: ['#C8E4FF', '#5FA8F0', '#2A66B4'], lemon: ['#FFF1B0', '#FFD24A', '#C99212'],
  bread: ['#FBE3B4', '#E6A95E', '#A8662A'], cat: ['#FFE2C0', '#F5A65B', '#B8661E'], fruit: ['#FFD8C2', '#FF9E85', '#E2605A']
};
const CHARS = [{ id: 'blob', name: 'Blob', pal: 'peach' }, { id: 'bread', name: 'Bread', pal: 'bread' }, { id: 'peach', name: 'Peach', pal: 'fruit' }, { id: 'cat', name: 'Cat', pal: 'cat' }];
type Mat = 'bouncy' | 'clay' | 'slime';
type Tex = 'gloss' | 'glitter' | 'matte';
type St = { char: string; mat: Mat; tex: Tex; pal: string | null; count: number };
type Ptr = { x: number; y: number; m: 'grab' | 'press' | 'push' | 'none'; t0: number; s: number; att: { j: number; w: number; ox: number; oy: number }[] | null; sx?: number; sy?: number };
const N = 64;
const wrapA = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export default function Squishy() {
  const st = useRef(get<St>('squishy', { char: 'blob', mat: 'bouncy', tex: 'gloss', pal: null, count: 0 })).current;
  const [, force] = useState(0);
  const save = () => set('squishy', st);
  const ui2 = () => { save(); force(n => n + 1); };
  const [hud, setHud] = useState({ n: st.count, mood: 'Give me a squeeze' });

  const b = useRef({
    px: new Float32Array(N), py: new Float32Array(N), vx: new Float32Array(N), vy: new Float32Array(N),
    rx: new Float32Array(N), ry: new Float32Array(N), fx: new Float32Array(N), fy: new Float32Array(N),
    W: 0, H: 0, hx: 0, hy: 0, R0: 120, A0: 1, inited: false, reform: 0, clock: 0, stretched: false, pressSum: 0,
    ptrs: new Map<number, Ptr>(), drops: [] as { x: number; y: number; vx: number; vy: number; t: number }[],
    glitter: Array.from({ length: 70 }, () => ({ u: Math.random() * 2 - 1, v: Math.random() * 2 - 1, p: Math.random() * 6.28, s: 1 + Math.random() * 2 })),
    mood: ''
  }).current;
  const pal = () => PAL[st.pal ?? (CHARS.find(c => c.id === st.char) ?? CHARS[0]).pal] ?? PAL.peach;

  useEffect(() => { preload(['squish', 'boing_soft', 'boing', 'boing_big', 'creak', 'plop']); return () => { b.ptrs.clear(); save(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const polyArea = (X: Float32Array, Y: Float32Array) => { let s = 0; for (let i = 0; i < N; i++) { const j = (i + 1) % N; s += X[i] * Y[j] - X[j] * Y[i]; } return s / 2; };
  function shapeRest() {
    for (let i = 0; i < N; i++) {
      const th = i / N * Math.PI * 2, c = Math.cos(th), s = Math.sin(th);
      let x: number, y: number;
      if (st.char === 'bread') { const n = 3.2; x = Math.sign(c) * Math.pow(Math.abs(c), 2 / n) * 1.2; y = Math.sign(s) * Math.pow(Math.abs(s), 2 / n) * 0.78; if (s < 0) y *= 1.12; }
      else if (st.char === 'peach') { const r = 1 - 0.14 * Math.exp(-((wrapA(th + Math.PI / 2) / 0.24) ** 2)); x = r * c * 1.02; y = r * s * 0.98 + (s > 0 ? 0.06 * s ** 6 : 0); }
      else if (st.char === 'cat') { const e = (a: number) => Math.exp(-((wrapA(th - a) / 0.16) ** 2)); const r = 1 + 0.55 * e(-Math.PI / 2 - 0.72) + 0.55 * e(-Math.PI / 2 + 0.72); x = r * c * 1.08; y = r * s * 0.9; }
      else { x = c * 1.12; y = s * 0.88; }
      b.rx[i] = x * b.R0; b.ry[i] = y * b.R0;
    }
    b.A0 = polyArea(b.rx, b.ry);
  }
  function resize(w: number, h: number) {
    if (!w || !h) return;
    const ox = b.hx, oy = b.hy;
    b.W = w; b.H = h; b.hx = w / 2; b.hy = h * 0.56;
    if (!b.inited) {
      b.R0 = Math.max(60, Math.min(w * 0.3, h * 0.25, 140)); shapeRest();
      for (let i = 0; i < N; i++) { b.px[i] = b.hx + b.rx[i]; b.py[i] = b.hy + b.ry[i]; }
      b.inited = true;
    } else for (let i = 0; i < N; i++) { b.px[i] += b.hx - ox; b.py[i] += b.hy - oy; }
  }
  function inside(x: number, y: number) { const { px, py } = b; let c = false; for (let i = 0, j = N - 1; i < N; j = i++) if ((py[i] > y) !== (py[j] > y) && x < (px[j] - px[i]) * (y - py[i]) / (py[j] - py[i]) + px[i]) c = !c; return c; }
  function nearest(x: number, y: number) { let bi = 0, bd = 1e9; for (let i = 0; i < N; i++) { const d = Math.hypot(b.px[i] - x, b.py[i] - y); if (d < bd) { bd = d; bi = i; } } return { i: bi, d: bd }; }
  const plop = () => play('plop');

  function onDown(ts: Touch[]) {
    for (const t of ts) {
      const nr = nearest(t.x, t.y), ins = inside(t.x, t.y);
      const m: Ptr['m'] = nr.d < 46 ? 'grab' : ins ? 'press' : 'push';
      const P: Ptr = { x: t.x, y: t.y, m, t0: performance.now(), s: 0, att: null };
      if (m === 'grab') {
        const w = [0.1, 0.3, 0.6, 0.9, 1, 0.9, 0.6, 0.3, 0.1];
        P.att = w.map((wt, k) => { const j = (nr.i + k - 4 + N) % N; return { j, w: wt, ox: b.px[j] - t.x, oy: b.py[j] - t.y }; });
      }
      b.ptrs.set(t.id, P);
      if (m !== 'push') { st.count++; if (st.count % 10 === 0) save(); }
      if (m === 'press') { play('squish', Math.min(1, 0.5 + 0.2 * b.ptrs.size)); haptic(b.ptrs.size > 1); }
      else if (m === 'grab') { play('squish', 0.25); haptic(); } else haptic();
    }
  }
  function onMove(all: Touch[]) { for (const t of all) { const P = b.ptrs.get(t.id); if (P) { P.x = t.x; P.y = t.y; } } }
  function onUp(ts: Touch[]) {
    for (const t of ts) {
      const P = b.ptrs.get(t.id); if (!P) continue; b.ptrs.delete(t.id);
      const held = performance.now() - P.t0, { px, py, vx, vy } = b;
      if (P.m === 'press') {
        if (held < 200) {
          for (let i = 0; i < N; i++) { const dx = px[i] - P.x, dy = py[i] - P.y, d = Math.hypot(dx, dy) || 1, inf = Math.max(0, 1 - d / (b.R0 * 1.9)); vx[i] += dx / d * 1100 * inf; vy[i] += dy / d * 1100 * inf; }
          play('squish', 1); play('boing_big', 0.8); haptic(true);
        } else { play(P.s > 0.8 ? 'boing_big' : P.s > 0.4 ? 'boing' : 'boing_soft'); haptic(); }
      } else if (P.m === 'grab') { if (st.mat === 'slime') plop(); else play(b.stretched ? 'boing_big' : 'boing_soft'); haptic(b.stretched); }
    }
  }

  function spring(i: number, j: number, k: number, c: number) {
    const { px, py, vx, vy, rx, ry, fx, fy } = b;
    const dx = px[j] - px[i], dy = py[j] - py[i], d = Math.hypot(dx, dy) || 0.001, L = Math.hypot(rx[j] - rx[i], ry[j] - ry[i]);
    const ux = dx / d, uy = dy / d, rv = (vx[j] - vx[i]) * ux + (vy[j] - vy[i]) * uy, f = k * (d - L) + c * rv;
    fx[i] += f * ux; fy[i] += f * uy; fx[j] -= f * ux; fy[j] -= f * uy;
  }
  function step(dt: number) {
    const { px, py, vx, vy, rx, ry, fx, fy, W, H, hx, hy, R0 } = b;
    let cx = 0, cy = 0, mvx = 0, mvy = 0;
    for (let i = 0; i < N; i++) { cx += px[i]; cy += py[i]; mvx += vx[i]; mvy += vy[i]; }
    cx /= N; cy /= N; mvx /= N; mvy /= N;
    b.pressSum = 0;
    for (const P of b.ptrs.values()) if (P.m === 'press') { P.s = Math.min(1.5, P.s + dt * (P.s < 1 ? 4 : 0.35)); b.pressSum += P.s; }
    const mat = b.reform > 0 ? 'bouncy' : st.mat, slime = mat === 'slime', clay = mat === 'clay';
    const kS = (clay ? 5 : slime ? 9 : 58) / (1 + b.pressSum * 1.4);
    const A0e = b.A0 * (1 + Math.min(1.1, 0.34 * b.pressSum)), A = polyArea(px, py);
    const pr = (A0e - A) / A0e * (slime ? 5000 : 7500);
    fx.fill(0); fy.fill(0);
    for (let i = 0; i < N; i++) { fx[i] += kS * (cx + rx[i] - px[i]); fy[i] += kS * (cy + ry[i] - py[i]); }
    const kN = slime ? 900 : 1500;
    for (let i = 0; i < N; i++) { spring(i, (i + 1) % N, kN, 14); spring(i, (i + 2) % N, slime ? 120 : 320, 4); }
    for (let i = 0; i < N; i++) { const a = (i - 1 + N) % N, c = (i + 1) % N, tx = px[c] - px[a], ty = py[c] - py[a], l = Math.hypot(tx, ty) || 1; fx[i] += ty / l * pr; fy[i] += -tx / l * pr; }
    const kH = b.ptrs.size ? 3 : 9;
    for (let i = 0; i < N; i++) { fx[i] += kH * (hx - cx) - 2.5 * mvx; fy[i] += kH * (hy - cy) - 2.5 * mvy; }
    for (const P of b.ptrs.values()) {
      if (P.m === 'grab' && P.att) {
        const kG = slime ? 260 : 1200;
        let ax = 0, ay = 0, wsum = 0;
        for (const t of P.att) { const j = t.j; fx[j] += t.w * (kG * (P.x + t.ox - px[j]) - 30 * vx[j]); fy[j] += t.w * (kG * (P.y + t.oy - py[j]) - 30 * vy[j]); ax += px[j] * t.w; ay += py[j] * t.w; wsum += t.w; }
        if (slime) {
          P.sx = ax / wsum; P.sy = ay / wsum; const gap = Math.hypot(P.x - P.sx, P.y - P.sy);
          if (gap > R0 * 1.25) { for (let k = 0; k < 10; k++) b.drops.push({ x: P.sx + (P.x - P.sx) * Math.random(), y: P.sy + (P.y - P.sy) * Math.random(), vx: (Math.random() - 0.5) * 120, vy: Math.random() * -80, t: 0 }); P.m = 'none'; plop(); haptic(true); }
        }
      } else if (P.m === 'press') {
        for (let i = 0; i < N; i++) { const dx = px[i] - P.x, dy = py[i] - P.y, d = Math.hypot(dx, dy) || 1, inf = Math.max(0, 1 - d / (R0 * 1.7)); fx[i] += dx / d * 2800 * P.s * inf; fy[i] += dy / d * 2800 * P.s * inf; }
      }
    }
    const damp = Math.exp(-(clay ? 7 : slime ? 3.5 : 2.4) * dt);
    for (let i = 0; i < N; i++) { vx[i] = (vx[i] + fx[i] * dt) * damp; vy[i] = (vy[i] + fy[i] * dt) * damp; px[i] += vx[i] * dt; py[i] += vy[i] * dt; }
    for (const P of b.ptrs.values()) {
      if (P.m !== 'push') continue;
      for (let i = 0; i < N; i++) { const dx = px[i] - P.x, dy = py[i] - P.y, d = Math.hypot(dx, dy); if (d < 34) { const nx = d ? dx / d : 1, ny = d ? dy / d : 0; px[i] = P.x + nx * 34; py[i] = P.y + ny * 34; const vn = vx[i] * nx + vy[i] * ny; if (vn < 0) { vx[i] -= vn * nx; vy[i] -= vn * ny; } } }
    }
    for (let i = 0; i < N; i++) {
      if (px[i] < 6) { px[i] = 6; vx[i] *= -0.3; } else if (px[i] > W - 6) { px[i] = W - 6; vx[i] *= -0.3; }
      if (py[i] < 6) { py[i] = 6; vy[i] *= -0.3; } else if (py[i] > H - 6) { py[i] = H - 6; vy[i] *= -0.3; }
    }
    if (clay || slime) { const r = 1 - Math.exp(-(clay ? 2.2 : 0.8) * dt); for (let i = 0; i < N; i++) { rx[i] += (px[i] - cx - rx[i]) * r; ry[i] += (py[i] - cy - ry[i]) * r; } }
    if (b.reform > 0) b.reform -= dt;
    for (const d of b.drops) { d.t += dt; d.vy += 600 * dt; d.x += d.vx * dt; d.y += d.vy * dt; }
    b.drops = b.drops.filter(d => d.t <= 0.9);
  }

  function blobPath() {
    const { px, py } = b, p = path();
    p.moveTo((px[N - 1] + px[0]) / 2, (py[N - 1] + py[0]) / 2);
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; p.quadTo(px[i], py[i], (px[i] + px[j]) / 2, (py[i] + py[j]) / 2); }
    p.close();
    return p.build();
  }

  function draw(c: SkCanvas, w: number, h: number, dt: number) {
    if (w !== b.W || h !== b.H) resize(w, h);
    if (!b.W) return;
    b.clock += dt;
    const n = Math.max(1, Math.ceil(dt / (1 / 240))), hstep = dt / n;
    for (let k = 0; k < n; k++) step(hstep);
    const { px, py } = b, P3 = pal();
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, cx = 0, cy = 0;
    for (let i = 0; i < N; i++) { cx += px[i]; cy += py[i]; minX = Math.min(minX, px[i]); maxX = Math.max(maxX, px[i]); minY = Math.min(minY, py[i]); maxY = Math.max(maxY, py[i]); }
    cx /= N; cy /= N;
    const bw = maxX - minX, bh = maxY - minY, slime = st.mat === 'slime';
    let maxD = 0; for (let i = 0; i < N; i++) maxD = Math.max(maxD, Math.hypot(px[i] - cx, py[i] - cy));
    const stretch = maxD / (b.R0 * (st.char === 'cat' ? 1.35 : 1));
    ellipse(c, cx, maxY + 8, bw * 0.46, bw * 0.46 * 0.11, fill('#1E2233', 0.12));
    // slime strands
    if (slime) for (const P of b.ptrs.values()) {
      if (P.m !== 'grab' || P.sx === undefined || P.sy === undefined) continue;
      const gap = Math.hypot(P.x - P.sx, P.y - P.sy); if (gap < 12) continue;
      const wd = Math.max(3, 22 * (1 - gap / (b.R0 * 1.3))), nx = -(P.y - P.sy) / gap, ny = (P.x - P.sx) / gap, mx = (P.x + P.sx) / 2, my = (P.y + P.sy) / 2 + gap * 0.12;
      const sp = path();
      sp.moveTo(P.sx + nx * wd * 1.6, P.sy + ny * wd * 1.6); sp.quadTo(mx + nx * wd * 0.4, my + ny * wd * 0.4, P.x + nx * wd * 0.6, P.y + ny * wd * 0.6);
      sp.lineTo(P.x - nx * wd * 0.6, P.y - ny * wd * 0.6); sp.quadTo(mx - nx * wd * 0.4, my - ny * wd * 0.4, P.sx - nx * wd * 1.6, P.sy - ny * wd * 1.6); sp.close();
      c.drawPath(sp.build(), fill(P3[1], 0.85)); c.drawCircle(P.x, P.y, wd * 0.9, fill(P3[1], 0.85));
    }
    const body = blobPath();
    const g = st.tex === 'matte' ? radial(cx - bw * 0.2, minY + bh * 0.28, Math.max(bw, bh) * 0.75, [P3[1], P3[2]]) : radial(cx - bw * 0.2, minY + bh * 0.28, Math.max(bw, bh) * 0.75, [P3[0], P3[1], P3[2]], [0, 0.5, 1]);
    c.drawPath(body, shaded(g, slime ? 0.84 : 1));
    c.save(); c.clipPath(body, ClipOp.Intersect, true);
    if (st.char === 'bread') {
      c.drawPath(body, stroke(P3[2], Math.max(8, b.R0 * 0.12), 0.55));
      for (let k = -1; k <= 1; k++) { const p = path(); p.moveTo(cx + k * bw * 0.22 - bw * 0.06, minY + bh * 0.14); p.quadTo(cx + k * bw * 0.22, minY + bh * 0.1, cx + k * bw * 0.22 + bw * 0.06, minY + bh * 0.2); c.drawPath(p.build(), stroke('#FFF3D6', 4, 0.45)); }
    }
    if (st.tex !== 'matte') { const hr = Math.min(bw, bh) * 0.28, hx2 = cx - bw * 0.2, hy2 = minY + bh * 0.24; c.drawCircle(hx2, hy2, hr, shaded(radial(hx2, hy2, hr, ['#FFFFFF', '#FFFFFF00']), slime ? 0.7 : 0.45)); }
    if (slime) for (let k = 0; k < 6; k++) { const a = k * 1.7 + 0.5, r = 0.2 + (k % 3) * 0.12; c.drawCircle(cx + Math.cos(a) * bw * r, cy + Math.sin(a) * bh * r, 3 + (k % 3) * 2, fill('#FFFFFF', 0.35)); }
    if (st.tex === 'glitter') for (const s of b.glitter) {
      const a = 0.4 + 0.6 * Math.abs(Math.sin(b.clock * 3 + s.p)), x = cx + s.u * bw * 0.45, y = cy + s.v * bh * 0.45, p = path();
      p.moveTo(x, y - s.s * 2); p.lineTo(x + s.s * 0.6, y); p.lineTo(x, y + s.s * 2); p.lineTo(x - s.s * 0.6, y); p.close();
      c.drawPath(p.build(), fill('#FFFFFF', a));
    }
    for (const P of b.ptrs.values()) {
      if (P.m === 'push' || P.m === 'none') continue;
      const s = P.m === 'press' ? Math.min(1, P.s) : 0.5, r = P.m === 'press' ? 40 + 26 * s : 22;
      c.drawCircle(P.x, P.y, r * 1.5, shaded(radial(P.x, P.y, r * 1.5, ['#280A00', '#280A0000']), 0.22 * s, BlendMode.Multiply));
    }
    c.restore();
    // character details
    const fcx = cx, fcy = cy - bh * (st.char === 'bread' ? 0 : 0.04);
    const ex = Math.max(14, Math.min(44, bw * (st.char === 'cat' ? 0.15 : 0.17))), es = Math.max(4, Math.min(11, Math.min(bw, bh) * 0.055));
    if (st.char === 'peach') {
      const k = Math.round(N * 0.75), top = { x: px[k], y: py[k] }, p = path();
      p.moveTo(top.x, top.y + 4); p.quadTo(top.x - bw * 0.08, top.y + bh * 0.2, top.x - bw * 0.02, top.y + bh * 0.32);
      c.drawPath(p.build(), stroke(P3[2], 3, 0.45));
      ellipseR(c, top.x + 16, top.y - 6, 18, 8, -0.5, fill('#5DAA5A'));
      c.drawLine(top.x, top.y + 2, top.x + 2, top.y - 10, stroke('#7A5230', 3));
    }
    if (st.char === 'cat') {
      for (const a of [-Math.PI / 2 - 0.72, -Math.PI / 2 + 0.72]) {
        const i = Math.round(((a + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2) * N) % N, tx = px[i], ty = py[i], p = path();
        p.moveTo(tx + (cx - tx) * 0.12, ty + (cy - ty) * 0.12); p.lineTo(tx + (cx - tx) * 0.32 - 10, ty + (cy - ty) * 0.32); p.lineTo(tx + (cx - tx) * 0.32 + 10, ty + (cy - ty) * 0.32); p.close();
        c.drawPath(p.build(), fill('#FFB3C1'));
      }
      for (const s of [-1, 1]) for (const k of [-1, 0, 1]) c.drawLine(fcx + s * ex * 1.2, fcy + es * 3 + k * 6, fcx + s * ex * 2.4, fcy + es * 2.6 + k * 10, stroke('#1E2233', 2, 0.55));
    }
    const squash = (bw / Math.max(1, bh)) / 1.27 - 1, closed = b.pressSum > 0.25 || squash > 0.45 || stretch > 1.55;
    const lw = Math.max(2.5, es * 0.55);
    for (const s of [-1, 1]) {
      const x = fcx + s * ex, y = fcy;
      if (closed) { const p = path(); p.moveTo(x - es * 1.2, y - es * 0.3); p.quadTo(x, y + es * 1.1, x + es * 1.2, y - es * 0.3); c.drawPath(p.build(), stroke('#1E2233', lw)); }
      else { ellipse(c, x, y, es * 0.8, es, fill('#1E2233')); c.drawCircle(x - es * 0.25, y - es * 0.35, es * 0.28, fill('#FFFFFF')); }
      ellipse(c, fcx + s * ex * 1.55, fcy + es * 1.9, es * 1.3, es * 0.6, fill('#FF7896', 0.5));
    }
    const my = fcy + es * 2.6;
    if (st.char === 'cat') { const p = path(); p.moveTo(fcx - es * 0.6, my - es * 0.9); p.lineTo(fcx + es * 0.6, my - es * 0.9); p.lineTo(fcx, my - es * 0.2); p.close(); c.drawPath(p.build(), fill('#F08AA0')); }
    const mp = path();
    if (stretch > 1.45) ellipse(c, fcx, my + es * 0.4, es * 0.9, es * 1.3, fill('#1E2233'));
    else {
      if (b.pressSum > 0.25) { const ww = es * 2.4; mp.moveTo(fcx - ww, my); mp.quadTo(fcx - ww / 2, my - es, fcx, my); mp.quadTo(fcx + ww / 2, my + es, fcx + ww, my); }
      else if (st.char === 'cat') { const ww = es * 1.1; mp.moveTo(fcx - ww * 1.6, my); mp.quadTo(fcx - ww * 0.8, my + es, fcx, my); mp.quadTo(fcx + ww * 0.8, my + es, fcx + ww * 1.6, my); }
      else { const ww = es * 2; mp.moveTo(fcx - ww, my - es * 0.3); mp.quadTo(fcx, my + es * 1.6, fcx + ww, my - es * 0.3); }
      c.drawPath(mp.build(), stroke('#1E2233', lw));
    }
    for (const d of b.drops) c.drawCircle(d.x, d.y, 4, fill(P3[1], Math.max(0, 1 - d.t / 0.9)));
    if (stretch > 1.6 && !b.stretched) { b.stretched = true; play('creak'); haptic(); } else if (stretch < 1.35) b.stretched = false;
    const md = b.ptrs.size >= 3 ? 'Ahh, all the fingers' : stretch > 1.5 ? (slime ? 'Ooze!' : 'Stretchy!') : b.pressSum > 1 ? 'Squeeeeeze' : b.pressSum > 0.2 ? 'Mmm, squish' : st.count === 0 ? 'Give me a squeeze' : st.mat === 'slime' ? 'Pull me into strands' : st.mat === 'clay' ? 'Mold me' : 'Boing!';
    if (md !== b.mood || hud.n !== st.count) { b.mood = md; setHud({ n: st.count, mood: md }); }
  }

  return (
    <Screen bg={T.bg}>
      <TopBar title="Squishy" right="refresh" rightLabel="Reshape" onRight={() => { shapeRest(); b.reform = 1.2; play('boing'); haptic(true); }} />
      <Chips>
        {CHARS.map(ch => <Chip key={ch.id} label={ch.name} on={ch.id === st.char} onPress={() => { st.char = ch.id; st.pal = null; shapeRest(); b.reform = 0.8; play('squish', 0.3); ui2(); }} />)}
      </Chips>
      <Stage draw={draw} onDown={onDown} onMove={onMove} onUp={onUp} testID="squishy-stage">
        <View pointerEvents="none" style={s.hud}>
          <Text style={[ui.big, { fontSize: 34, lineHeight: 40 }]}>{hud.n}</Text>
          <Text style={[ui.sub, { color: T.note }]}>{hud.mood}</Text>
        </View>
      </Stage>
      <View style={[ui.foot, { gap: 10 }]}>
        <View style={s.bar}>
          <Seg<Mat> items={[['bouncy', 'Bouncy'], ['clay', 'Clay'], ['slime', 'Slime']]} value={st.mat} onChange={v => { st.mat = v; if (v === 'bouncy') { shapeRest(); b.reform = 0.6; } ui2(); }} />
          <Seg<Tex> items={[['gloss', 'Gloss'], ['glitter', 'Glitter'], ['matte', 'Matte']]} value={st.tex} onChange={v => { st.tex = v; ui2(); }} />
        </View>
        <View style={[s.bar, { justifyContent: 'center', gap: 12 }]}>
          {['peach', 'mint', 'lilac', 'sky', 'lemon'].map(k => (
            <Pressable key={k} accessibilityRole="button" accessibilityLabel={k} accessibilityState={{ selected: st.pal === k }}
              onPress={() => { st.pal = k; play('squish', 0.2); haptic(); ui2(); }}
              style={[s.dot, { backgroundColor: PAL[k][1] }, st.pal === k && s.dotOn]} />
          ))}
        </View>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  hud: { position: 'absolute', top: 8, left: 0, right: 0, alignItems: 'center' },
  bar: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  dot: { width: 34, height: 34, borderRadius: 17, borderWidth: 3, borderColor: '#fff' },
  dotOn: { borderColor: '#1E2233' }
});
