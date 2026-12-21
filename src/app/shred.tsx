// Worry shredder: write a worry, then shred it, burn it, or crumple it and toss it in the bin.
// The text stays in memory only for the animation; only the count of worries is kept.
import { AlphaType, BlendMode, ClipOp, ColorType, Skia, useFont, type SkImage } from '@shopify/react-native-skia';
import { useEffect, useRef, useState } from 'react';
import { Animated, Keyboard, PixelRatio, StyleSheet, Text, TextInput, View } from 'react-native';
import { Stage } from '../components/Stage';
import { Chip, Chips, Cta, Note, Screen, TopBar } from '../components/ui';
import { blurred, clamp, ease, fill, image, outCubic, path, radial, rotate, roundRect, shaded, stroke, text, wrapText, type SkCanvas, type SkFont } from '../lib/draw';
import { haptic, success } from '../lib/haptics';
import { loop, pick, play, preload, type Loop } from '../lib/sound';
import { get, set } from '../lib/store';
import { font, ink, muted, screens, shadow } from '../theme';

const CAVEAT = require('../../assets/fonts/Caveat_700Bold.ttf');
const NUNITO = require('../../assets/fonts/Nunito_900Black.ttf');

const T = screens.shred;
type Way = 'shred' | 'burn' | 'crumple';
const LABEL: Record<Way, string> = { shred: 'Shred it', burn: 'Burn it', crumple: 'Crumple it' };
const BUSY: Record<Way, string> = { shred: 'Shredding…', burn: 'Burning…', crumple: 'Crumpling…' };
const MSG = ['Breathe out. You don’t have to carry that right now.', 'Out of your head, into the bin.', 'One less thing to hold tonight.', 'Let it go. You can deal with the rest later.', 'Done. Your mind has a little more room now.'];
const IDEAS = ['Deadline', 'Tomorrow’s meeting', 'My inbox', 'Money stuff', 'That email', 'Too much to do'];
const CRISIS = /(kill myself|killing myself|suicid|end my life|hurt myself|self.?harm|want to die|don'?t want to live|intihar|özümü öldür|ölmək istəyirəm|yaşamaq istəmirəm|самоуб|убить себя|покончить с собой|не хочу жить)/i;
const PAPER_W = 320, PAPER_H = 224;

type Anim = { way: Way; t: number; img: SkImage; k: number; pw: number; ph: number; cx: number; cy: number; crisis: boolean; parts: any[]; [key: string]: any };

function paperImage(textStr: string, pw: number, ph: number, f: SkFont, dpr: number): SkImage {
  const surf = Skia.Surface.Make(Math.round(pw * dpr), Math.round(ph * dpr))!;
  const c = surf.getCanvas();
  c.scale(dpr, dpr);
  c.drawRect(Skia.XYWHRect(0, 0, pw, ph), fill('#FFFDF6'));
  for (let y = 45; y < ph; y += 32) c.drawRect(Skia.XYWHRect(0, y, pw, 1), fill('#D7E3F4'));
  c.drawRect(Skia.XYWHRect(32, 0, 2, ph), fill('#F2A7A7'));
  wrapText(f, textStr, pw - 62).slice(0, 6).forEach((l, i) => text(c, l, 44, 40 + i * 32, f, fill('#2B3A67')));
  surf.flush();
  return surf.makeImageSnapshot();
}

export default function Shred() {
  const caveat = useFont(CAVEAT, 26);
  const big = useFont(NUNITO, 30);
  const small = useFont(NUNITO, 12);
  const [way, setWay] = useState<Way>(get<Way>('shred-way', 'shred'));
  const [count, setCount] = useState<number>(get('shred-n', 0));
  const [value, setValue] = useState('');
  const [phase, setPhase] = useState<'write' | 'anim' | 'done'>('write');
  const [doneInfo, setDoneInfo] = useState({ crisis: false, msg: MSG[0] });
  const [shake] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(0));
  const box = useRef({ x: 0, y: 0, w: PAPER_W, h: PAPER_H }).current;
  const st = useRef({ anim: null as Anim | null, W: 0, H: 0, motor: null as Loop | null }).current;

  useEffect(() => {
    preload(['grab', 'stall', 'crunch0', 'crunch1', 'rustle', 'clunk', 'strike', 'ignite', 'crinkle0', 'crinkle1', 'crinkle2', 'crumple', 'unfold', 'whoosh', 'tink', 'thud', 'gone']);
    return () => { st.motor?.stop(); st.anim = null; };
  }, [st]);

  const startMotor = (kind: 'motor' | 'fire') => { st.motor?.stop(); st.motor = loop(kind); st.motor.set(kind === 'fire' ? 0.25 : 0.55, 1); };
  const stopMotor = (slow = true) => { if (!st.motor) return; const m = st.motor; st.motor = null; if (slow) { m.fade(900); setTimeout(() => m.stop(), 1100); } else m.stop(); };

  function reset() {
    st.anim = null; stopMotor(false); setPhase('write'); setValue(''); fade.setValue(0);
  }
  function finish() {
    const a = st.anim; st.anim = null; stopMotor(true);
    const n = count + 1; setCount(n); set('shred-n', n);
    setDoneInfo({ crisis: !!a?.crisis, msg: pick(MSG) });
    setPhase('done');
    Animated.timing(fade, { toValue: 1, duration: 1200, useNativeDriver: true }).start();
    if (!a?.crisis) play('gone', 0.9, 1, 250);
    success();
  }

  function go() {
    if (phase === 'done') { reset(); return; }
    if (phase === 'anim' || !caveat) return;
    const t = value.trim();
    if (!t) {
      Animated.sequence([0, 1, 2, 3].map(i => Animated.timing(shake, { toValue: i % 2 ? -8 : 8, duration: 70, useNativeDriver: true })).concat(Animated.timing(shake, { toValue: 0, duration: 70, useNativeDriver: true }))).start();
      haptic(); return;
    }
    Keyboard.dismiss();
    const dpr = Math.min(3, PixelRatio.get());
    const pw = box.w, ph = box.h;
    const a: Anim = { way, t: 0, img: paperImage(t, pw, ph, caveat, dpr), k: dpr, pw, ph, cx: box.x + pw / 2, cy: box.y + ph / 2, crisis: CRISIS.test(t), parts: [] };
    st.anim = a;
    setPhase('anim');
    if (way === 'shred') setupShred(a); else if (way === 'burn') setupBurn(a); else setupCrumple(a);
  }

  /* ---------- shred: paper settles into the slot, the machine chews it unevenly, strips tear off and pile up ---------- */
  function setupShred(a: Anim) {
    const { H } = st;
    a.n = 18; a.mw = a.pw + 44; a.mh = 58;
    a.slot = Math.round(Math.min(a.cy + a.ph / 2 + 12, H - 170));
    const top = a.slot - 14 + a.mh;
    a.bin = { x0: a.cx - a.mw / 2 + 10, x1: a.cx + a.mw / 2 - 10, top, bot: H - 6 };
    a.cols = new Float32Array(Math.ceil((a.bin.x1 - a.bin.x0) / 4) + 2);
    a.fed = 0; a.feedStart = 1.4; a.stall = 0; a.load = -1; a.pieces = [];
    a.strips = Array.from({ length: a.n }, (_, i) => ({ i, cut: 0, next: 38 + Math.random() * 46, drop: 0, sway: Math.random() * 6 }));
  }
  function drawMachine(c: SkCanvas, a: Anim, jitter: number) {
    const x0 = a.cx - a.mw / 2 + jitter, y0 = a.slot - 14;
    roundRect(c, x0 + 4, y0 + 8, a.mw - 8, a.mh, 12, blurred(fill('#141824', 0.18), 4));
    roundRect(c, x0, y0, a.mw, a.mh, 12, fill('#2A2F3E'));
    roundRect(c, x0, y0, a.mw, 22, 12, fill('#3A4154')); c.drawRect(Skia.XYWHRect(x0, y0 + 12, a.mw, 10), fill('#3A4154'));
    c.drawRect(Skia.XYWHRect(x0 + 16, a.slot - 3, a.mw - 32, 6), fill('#0B0D12'));
    const on = a.motorOn && !a.off;
    c.drawCircle(x0 + a.mw - 22, y0 + a.mh - 18, 5, fill(!on ? '#4A5366' : a.stall > 0 ? (Math.floor(a.t * 10) % 2 ? '#FF7A59' : '#C9452A') : '#4FE08A'));
    if (small) text(c, 'SHRED', x0 + 18, y0 + a.mh - 13, small, fill('#9AA3B8'));
  }
  function tickShred(c: SkCanvas, a: Anim, dt: number) {
    const { W } = st;
    const { pw, ph, img, bin } = a, k = a.k, sw = pw / a.n, bottom = bin.top, left = a.cx - pw / 2, t = a.t;
    const stripX = (i: number) => left - pw * 0.03 + i * sw * 1.06;
    const startY = a.cy - ph / 2, readyY = a.slot - ph + 6;
    if (!a.motorOn && t > 0.6) { a.motorOn = true; startMotor('motor'); }
    if (!a.grab && t > a.feedStart - 0.12) { a.grab = true; play('grab'); haptic(true); }
    let py: number, jit = 0;
    if (t < a.feedStart) {
      const e = Math.min(1, t / 1.0);
      py = startY + (readyY - startY) * (outCubic(e) + Math.sin(e * Math.PI) * 0.05);
    } else {
      if (a.fed < ph) {
        if (a.stall > 0) a.stall -= dt;
        else if (a.fed > ph * 0.15 && a.fed < ph * 0.85 && Math.random() < dt * 0.32) { a.stall = 0.35 + Math.random() * 0.4; haptic(true); play('stall'); }
        const L = a.stall > 0 ? 1 : 0;
        if (L !== a.load) { a.load = L; st.motor?.set(L ? 0.8 : 0.55, L ? 0.82 : 1); }
        const rate = ph / 6.4 * (0.8 + 0.25 * Math.sin(t * 1.7) + 0.12 * Math.sin(t * 4.1)) * (a.stall > 0 ? 0.08 : 1);
        a.fed = Math.min(ph, a.fed + rate * dt);
        jit = (Math.random() - 0.5) * (a.stall > 0 ? 3.2 : 1.2);
        if (Math.random() < dt * 16) play(pick(['crunch0', 'crunch1', 'crunch2'] as const), 0.5);
        if (Math.random() < dt * (a.stall > 0 ? 14 : 5)) haptic();
        if (a.fed >= ph) { a.fdT = t; a.strips.forEach((s: any) => { s.drop = t + 0.15 + Math.random() * 0.9; }); st.motor?.set(0.45, 1.05); }
      }
      py = readyY + a.fed;
    }
    if (a.fdT && !a.off && t > a.fdT + 1.1) { a.off = true; stopMotor(true); play('clunk'); }
    a.strips.forEach((s: any) => {
      const hang = a.fed - s.cut, mustDrop = a.fdT && t >= s.drop && hang > 0.5;
      if (hang > s.next || mustDrop) {
        const len = mustDrop ? hang : s.next;
        a.pieces.push({ sx: s.i * sw, sy: ph - s.cut - len, len, x: stripX(s.i) + sw / 2, y: bottom + a.fed - s.cut - len / 2, vy: 15, r: Math.sin(t * 2.2 + s.sway) * 0.03, vr: (Math.random() - 0.5) * 3, ph: Math.random() * 6, term: 150 + Math.random() * 90 });
        s.cut += len; s.next = 38 + Math.random() * 46;
      }
    });
    for (const p of a.pieces) {
      if (p.landed) continue;
      p.vy = Math.min(p.vy + 520 * dt, p.term); p.y += p.vy * dt;
      p.x += Math.sin(t * 3.1 + p.ph) * 30 * dt; p.x = clamp(p.x, bin.x0 + 4, bin.x1 - 4);
      p.r += p.vr * dt;
      const ey = Math.abs(Math.cos(p.r)) * p.len / 2 + Math.abs(Math.sin(p.r)) * sw / 2;
      const ex = Math.abs(Math.sin(p.r)) * p.len / 2 + Math.abs(Math.cos(p.r)) * sw / 2;
      const ci = Math.round((p.x - bin.x0) / 4), floor = bin.bot - a.cols[clamp(ci, 0, a.cols.length - 1)];
      if (p.y + ey >= floor) {
        p.landed = true; p.y = floor - ey * 0.75;
        const span = Math.max(1, Math.round(ex / 4));
        for (let j = ci - span; j <= ci + span; j++) if (j >= 0 && j < a.cols.length) a.cols[j] += 3.2 * (1 - Math.abs(j - ci) / (span + 1));
        if (Math.random() < 0.35) play('rustle', 0.4);
      }
    }
    const drawPiece = (p: any) => { c.save(); c.translate(p.x, p.y); rotate(c, p.r); image(c, img, p.sx * k, p.sy * k, (sw - 1.6) * k, p.len * k, -sw / 2 + 0.8, -p.len / 2, sw - 1.6, p.len); c.restore(); };
    const bw = bin.x1 - bin.x0, binR = Skia.RRectXY(Skia.XYWHRect(bin.x0 - 6, bin.top, bw + 12, bin.bot - bin.top), 14, 14);
    c.drawRRect(binR, fill('#6E7A9B', 0.16));
    c.save(); c.clipRect(Skia.XYWHRect(bin.x0 - 6, bin.top, bw + 12, bin.bot - bin.top), ClipOp.Intersect, true);
    a.pieces.forEach((p: any) => p.landed && drawPiece(p));
    a.pieces.forEach((p: any) => !p.landed && drawPiece(p));
    a.strips.forEach((s: any) => {
      const hang = a.fed - s.cut; if (hang <= 0.5) return;
      const r = Math.sin(t * 2.2 + s.sway) * 0.03 * Math.min(1, hang / 60) + (a.stall > 0 ? (Math.random() - 0.5) * 0.02 : 0);
      c.save(); c.translate(stripX(s.i) + sw / 2 + jit, bottom); rotate(c, r);
      image(c, img, s.i * sw * k, (ph - a.fed) * k, (sw - 1.6) * k, hang * k, -sw / 2 + 0.8, 0, sw - 1.6, hang);
      c.restore();
    });
    c.restore();
    c.drawRRect(binR, fill('#FFFFFF', 0.16)); c.drawRRect(binR, stroke('#6E7A9B', 2, 0.5));
    c.drawRect(Skia.XYWHRect(bin.x0 + 6, bin.top + 8, 6, bin.bot - bin.top - 22), fill('#FFFFFF', 0.35));
    if (a.fed < ph) {
      c.save(); c.clipRect(Skia.XYWHRect(0, 0, W, a.slot), ClipOp.Intersect, true);
      c.drawRect(Skia.XYWHRect(left + jit + 2, py + 8, pw - 4, ph), blurred(fill('#1E2233', 0.14), 9));
      image(c, img, 0, 0, img.width(), img.height(), left + jit, py, pw, ph);
      c.restore();
    }
    drawMachine(c, a, jit);
    if (a.fdT && t > a.fdT + 2.6 && a.pieces.every((p: any) => p.landed)) finish();
    else if (a.fdT && t > a.fdT + 7) finish();
  }

  /* ---------- burn: strike a match, light one corner, the flame creeps up, smoke and ash ---------- */
  function setupBurn(a: Anim) {
    const gw = (a.gw = 110), gh = (a.gh = Math.max(12, Math.round(110 * a.ph / a.pw)));
    const s1 = Math.random() * 10, s2 = Math.random() * 10;
    a.igI = Math.round(gw * (0.12 + Math.random() * 0.14)); a.igJ = gh - 1;
    const raw = new Float32Array(gw * gh); let mx = 0;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const dx = (i - a.igI) / gw * a.pw, dy = (a.igJ - j) / gh * a.ph, d = Math.hypot(dx, dy > 0 ? dy * 0.62 : dy * 1.6);
      raw[j * gw + i] = d; if (d > mx) mx = d;
    }
    a.bt = new Float32Array(gw * gh); let end = 0;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
      const kk = j * gw + i, r = raw[kk] / mx;
      const nz = 0.25 * Math.sin(i * 0.19 + s1) * Math.cos(j * 0.21 + s2) + 0.25 * Math.sin((i + j) * 0.11 + s2 * 2);
      const v = Math.max(0.03, r * 6.8 + nz * 1.4 * Math.min(1, r * 4) + Math.random() * 0.03);
      a.bt[kk] = v; if (v > end) end = v;
    }
    a.end = end + 0.2; a.ign = 1.7;
    a.ix = a.cx - a.pw / 2 + (a.igI + 0.5) / gw * a.pw; a.iy = a.cy + a.ph / 2 - 3;
    a.md = new Uint8Array(gw * gh * 4); a.cd = new Uint8Array(gw * gh * 4);
  }
  function flame(c: SkCanvas, x: number, y: number, s: number, al: number) {
    const tear = (h: number, w: number, col: string, o: number) => {
      const p = path();
      p.moveTo(x, y - h); p.cubicTo(x + w, y - h * 0.45, x + w * 0.85, y + w * 0.6, x, y + w * 0.6); p.cubicTo(x - w * 0.85, y + w * 0.6, x - w, y - h * 0.45, x, y - h); p.close();
      c.drawPath(p.build(), fill(col, o * al, BlendMode.Plus));
    };
    tear(2.7 * s, s, '#FF8223', 0.7); tear(1.9 * s, 0.66 * s, '#FFDC82', 0.9); tear(0.7 * s, 0.4 * s, '#6E96FF', 0.55);
  }
  function drawMatch(c: SkCanvas, a: Anim, t: number) {
    const ix = a.ix, iy = a.iy, rx = ix - 74, ry = iy + 64;
    let x: number, y: number, al = 1;
    if (t < 0.6) { const e = outCubic(t / 0.6); x = rx - 18 - 120 * (1 - e); y = ry + 6 + 100 * (1 - e); }
    else if (t < 0.78) { const e = ease((t - 0.6) / 0.18); x = rx - 18 + 18 * e; y = ry + 6 - 6 * e; }
    else if (t < 1.25) { x = rx; y = ry; }
    else if (t < a.ign) { const e = ease((t - 1.25) / (a.ign - 1.25)); x = rx + (ix - 10 - rx) * e; y = ry + (iy + 8 - ry) * e; }
    else { const e = Math.min(1, (t - a.ign) / 1.1); x = ix - 10 - 100 * ease(e); y = iy + 8 + 80 * ease(e); al = 1 - e; }
    if (al <= 0) return;
    const lit = t > 0.72;
    if (!a.struck && lit) { a.struck = true; play('strike'); haptic(); }
    c.drawLine(x - 50, y + 50, x - 3, y + 3, stroke('#B98B4E', 6, al));
    c.drawLine(x - 50, y + 50, x - 3, y + 3, stroke('#E9C48A', 3.5, al));
    c.save(); c.translate(x, y); rotate(c, -0.78); c.drawOval(Skia.XYWHRect(-7, -5.5, 14, 11), fill(t > a.ign + 0.4 ? '#2B211C' : lit ? '#6E241B' : '#C8372D', al)); c.restore();
    if (lit) {
      const flare = t < 1.0 ? 1 + 0.9 * (1 - (t - 0.72) / 0.28) : 1, fl = flare * (1 + 0.1 * Math.sin(t * 31) + 0.07 * Math.sin(t * 17));
      c.drawCircle(x, y - 8, 70 * flare, shaded(radial(x, y - 8, 70 * flare, ['#FFAA3C', '#FFAA3C00']), 0.28 * al, BlendMode.Plus));
      flame(c, x + 1, y - 3, 7.5 * fl, al);
    }
  }
  function tickBurn(c: SkCanvas, a: Anim, dt: number) {
    const { gw, gh, pw, ph } = a, t = a.t, bt = t - a.ign, left = a.cx - pw / 2, top = a.cy - ph / 2;
    if (!a.caught && bt > 0) { a.caught = true; play('ignite'); startMotor('fire'); haptic(true); }
    const md: Uint8Array = a.md, cd: Uint8Array = a.cd, front: number[] = [];
    for (let kk = 0; kk < gw * gh; kk++) {
      const d = a.bt[kk] - bt, o = kk * 4;
      md[o] = md[o + 1] = md[o + 2] = 255; md[o + 3] = d > 0 ? 255 : 0;
      cd[o + 3] = 0;
      if (d <= 0 || d > 1.8 || bt < -0.3) continue;
      let r: number, g: number, b: number, al: number;
      if (d < 0.07) { r = 255; g = 175 + Math.random() * 60; b = 60; al = 255; }
      else if (d < 0.2) { r = 205; g = 60 + Math.random() * 25; b = 14; al = 245; }
      else if (d < 0.55) { r = 38; g = 24; b = 16; al = 238; }
      else { r = 125; g = 76; b = 30; al = Math.round(200 * Math.pow(1 - (d - 0.55) / 1.25, 1.6)); }
      cd[o] = r; cd[o + 1] = g; cd[o + 2] = b; cd[o + 3] = al;
      if (d < 0.1) front.push(kk);
    }
    const info = { width: gw, height: gh, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Unpremul };
    const mask = Skia.Image.MakeImage(info, Skia.Data.fromBytes(md), gw * 4);
    const char = Skia.Image.MakeImage(info, Skia.Data.fromBytes(cd), gw * 4);
    c.save(); c.translate(a.cx, a.cy); rotate(c, -0.02); c.translate(-a.cx, -a.cy);
    if (bt < 0.3) c.drawRect(Skia.XYWHRect(left + 2, top + 8, pw - 4, ph), blurred(fill('#1E2233', 0.15 * (1 - clamp(bt / 0.3, 0, 1))), 11));
    c.saveLayer();
    image(c, a.img, 0, 0, a.img.width(), a.img.height(), left, top, pw, ph);
    if (mask) image(c, mask, 0, 0, gw, gh, left, top, pw, ph, fill('#000', 1, BlendMode.DstIn));
    if (char) image(c, char, 0, 0, gw, gh, left, top, pw, ph, fill('#000', 1, BlendMode.SrcATop));
    c.restore();
    c.restore();
    const at = (kk: number) => [left + (kk % gw + Math.random()) / gw * pw, top + (Math.floor(kk / gw) + Math.random()) / gh * ph];
    if (front.length) {
      const heat = Math.min(1, front.length / (gw * 0.7));
      if (st.motor && Math.random() < dt * 4) st.motor.set(0.25 + 0.75 * heat, 1);
      for (let n = 0; n < Math.min(front.length, 26); n++) {
        const [px, py] = at(front[Math.floor(Math.random() * front.length)]), r = Math.random();
        if (r < 0.9) a.parts.push({ x: px, y: py, vx: (Math.random() - 0.5) * 24, vy: -45 - Math.random() * 65, t: 0, life: 0.55 + Math.random() * 0.5, s: 6 + Math.random() * 9, kind: 'fire' });
        else if (r < 0.94) a.parts.push({ x: px, y: py, vx: (Math.random() - 0.5) * 50, vy: -90 - Math.random() * 80, t: 0, life: 0.8 + Math.random() * 0.7, s: 1.6, kind: 'spark' });
        else if (r < 0.97) a.parts.push({ x: px, y: py, vx: (Math.random() - 0.5) * 24, vy: -30 - Math.random() * 20, t: 0, life: 3 + Math.random() * 1.6, s: 2 + Math.random() * 2.5, kind: 'ash', r: Math.random() * 6 });
      }
      if (Math.random() < dt * 14) { const [px, py] = at(front[Math.floor(Math.random() * front.length)]); a.parts.push({ x: px, y: py - 10, vx: (Math.random() - 0.5) * 14, vy: -20 - Math.random() * 18, t: 0, life: 2.4 + Math.random() * 0.9, s: 9 + Math.random() * 6, kind: 'smoke' }); }
      if (Math.random() < dt * 3) haptic();
    }
    for (const p of a.parts) {
      p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'ash') { p.vy += 28 * dt; p.vx += Math.sin(p.t * 3 + p.r) * 18 * dt; }
      if (p.kind === 'smoke') p.vx += Math.sin(p.t * 1.3 + p.s) * 6 * dt;
    }
    for (const p of a.parts) {
      if (p.kind !== 'smoke') continue; const q = p.t / p.life; if (q >= 1) continue;
      const R = p.s * (1 + q * 2.6), al = 0.13 * (1 - q) * Math.min(1, q * 5);
      c.drawCircle(p.x, p.y, R, shaded(radial(p.x, p.y, R, ['#696973', '#69697300']), al));
    }
    for (const p of a.parts) {
      const q = p.t / p.life; if (q >= 1) continue;
      if (p.kind === 'fire') {
        const [col, o] = q < 0.3 ? ['#FFEC96', 0.5] : q < 0.65 ? ['#FF8C1E', 0.45] : ['#DC3C14', 0.35];
        c.drawCircle(p.x, p.y, p.s * (1 - q * 0.6), fill(col as string, (o as number) * (1 - q), BlendMode.Plus));
      } else if (p.kind === 'spark') c.drawCircle(p.x, p.y, p.s, fill('#FFC85A', 1 - q, BlendMode.Plus));
    }
    for (const p of a.parts) {
      if (p.kind !== 'ash') continue; const q = p.t / p.life; if (q >= 1) continue;
      c.save(); c.translate(p.x, p.y); rotate(c, p.r + p.t * 2); c.drawOval(Skia.XYWHRect(-p.s, -p.s * 0.55, p.s * 2, p.s * 1.1), fill('#46464C', 0.65 * (1 - q))); c.restore();
      if (q < 0.25) c.drawCircle(p.x, p.y, p.s * 0.5, fill('#FF7828', 0.6 * (1 - q * 4)));
    }
    a.parts = a.parts.filter((p: any) => p.t < p.life);
    if (t < a.ign + 1.2) drawMatch(c, a, t);
    if (bt > a.end && !a.out) { a.out = true; stopMotor(true); }
    if (bt > a.end + 2.6) finish();
  }

  /* ---------- crumple and toss: three squeezes, a wind-up, a throw ---------- */
  function setupCrumple(a: Anim) {
    const { W, H } = st;
    const N = 44, P: any[] = [], per = 2 * (a.pw + a.ph);
    for (let i = 0; i < N; i++) {
      let d = i / N * per, x: number, y: number;
      if (d < a.pw) { x = d; y = 0; } else if ((d -= a.pw) < a.ph) { x = a.pw; y = d; } else if ((d -= a.ph) < a.pw) { x = a.pw - d; y = a.ph; } else { d -= a.pw; x = 0; y = a.ph - d; }
      x -= a.pw / 2; y -= a.ph / 2;
      P.push({ x, y, ang: Math.atan2(y, x), k: 0.85 + Math.random() * 0.3, j: (Math.random() - 0.5) * 2 });
    }
    a.poly = P; a.rb = Math.min(a.pw, a.ph) * 0.2;
    a.creases = Array.from({ length: 16 }, () => [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]);
    a.bin = { x: W * 0.76, y: H * 0.94, w: 96, h: 110, r: 0, vr: 0 };
    a.keys = [[0, 0], [0.35, 0], [1.25, 0.4], [1.6, 0.33], [2.55, 0.72], [2.9, 0.65], [3.8, 1]];
    a.windT = 4.2; a.tossT = 4.8; a.rim = Math.random() < 0.5; a.seg = -1;
  }
  function drawBin(c: SkCanvas, b: any, front: boolean) {
    c.save(); c.translate(b.x, b.y); rotate(c, b.r);
    const body = () => { const p = path(); p.moveTo(-b.w / 2, -b.h); p.lineTo(b.w / 2, -b.h); p.lineTo(b.w * 0.4, 0); p.lineTo(-b.w * 0.4, 0); p.close(); return p.build(); };
    if (!front) {
      c.drawOval(Skia.XYWHRect(-b.w * 0.5, -6, b.w, 16), fill('#1E2233', 0.12));
      c.drawPath(body(), fill('#6E7891'));
      c.drawOval(Skia.XYWHRect(-b.w / 2, -b.h - 12, b.w, 24), fill('#3E465A'));
    } else {
      c.drawPath(body(), fill('#8B95AE'));
      for (let k = -2; k <= 2; k++) c.drawLine(k * b.w * 0.15, -b.h + 10, k * b.w * 0.12, -8, stroke('#FFFFFF', 3, 0.25));
      const p = path(); p.addArc(Skia.XYWHRect(-b.w / 2, -b.h - 12, b.w, 24), 0, 180);
      c.drawPath(p.build(), stroke('#B7C0D6', 4));
    }
    c.restore();
  }
  function ballAt(c: SkCanvas, a: Anim, x: number, y: number, p: number, spin: number, sx = 1, sy = 1) {
    const s = 1 - 0.62 * p;
    c.save(); c.translate(x, y); rotate(c, spin); c.scale(sx, sy);
    const pb = path();
    a.poly.forEach((v: any, i: number) => {
      const cxp = Math.cos(v.ang) * a.rb * v.k, cyp = Math.sin(v.ang) * a.rb * v.k, wob = Math.sin(p * Math.PI) * 9 * v.j;
      const px = v.x + (cxp - v.x) * p + wob, py = v.y + (cyp - v.y) * p - wob;
      if (i) pb.lineTo(px, py); else pb.moveTo(px, py);
    });
    pb.close();
    const shape = pb.build();
    c.save(); c.clipPath(shape, ClipOp.Intersect, true);
    image(c, a.img, 0, 0, a.img.width(), a.img.height(), -a.pw / 2 * s, -a.ph / 2 * s, a.pw * s, a.ph * s);
    a.creases.forEach(([x1, y1, x2, y2]: number[], i: number) => {
      const R = Math.max(a.pw, a.ph) * (1 - 0.6 * p);
      c.drawLine(x1 * R, y1 * R, x2 * R, y2 * R, i % 2 ? stroke('#FFFFFF', 1.6, 0.8 * p) : stroke('#3C4664', 1.6, 0.35 * p));
    });
    const gr = Math.max(a.pw, a.ph) * (0.6 - 0.35 * p);
    c.drawRect(Skia.XYWHRect(-a.pw, -a.ph, a.pw * 2, a.ph * 2), shaded(radial(-a.rb * 0.3, -a.rb * 0.3, Math.max(1, gr), ['#28325000', '#283250']), 0.35 * p));
    c.restore(); c.restore();
  }
  function tickCrumple(c: SkCanvas, a: Anim, dt: number) {
    const { W } = st;
    const b = a.bin, t = a.t, G = 900; b.vr += (-120 * b.r - 6 * b.vr) * dt; b.r += b.vr * dt;
    drawBin(c, b, false);
    const restX = a.cx, restY = a.cy + 20, x0 = a.cx - 16, y0 = a.cy + 30;
    if (t < a.windT) {
      let i = 0; while (i < a.keys.length - 2 && t > a.keys[i + 1][0]) i++;
      const [t0, p0] = a.keys[i], [t1, p1] = a.keys[i + 1], u = clamp((t - t0) / (t1 - t0), 0, 1);
      const p = t > a.keys[a.keys.length - 1][0] ? 1 : p0 + (p1 - p0) * ease(u), squeezing = p1 > p0 && u < 1;
      if (i !== a.seg) { a.seg = i; if (p1 > p0) { haptic(true); play('crumple'); } else if (p1 < p0) play('unfold', 0.6); }
      if (squeezing && Math.random() < dt * 30) play(pick(['crinkle0', 'crinkle1', 'crinkle2'] as const), 0.7);
      if (squeezing && Math.random() < dt * 9) haptic();
      const sq = squeezing ? Math.sin(u * Math.PI) : 0;
      ballAt(c, a, restX, restY, p, (Math.random() - 0.5) * 0.05 * sq, 1 - 0.07 * sq, 1 + 0.04 * sq);
    } else if (t < a.tossT) {
      const e = ease((t - a.windT) / (a.tossT - a.windT));
      ballAt(c, a, restX + (x0 - restX) * e, restY + (y0 - restY) * e, 1, -0.3 * e);
    } else {
      if (!a.whoosh) { a.whoosh = true; play('whoosh'); haptic(); }
      let x = 0, y = 0;
      const tau = t - a.tossT;
      const T1 = a.rim ? 1.2 : 1.3, tx1 = a.rim ? b.x - b.w * 0.44 : b.x, ty1 = a.rim ? b.y - b.h - a.rb * 0.9 : b.y - b.h + 8;
      const arc = (sx: number, sy: number, ex: number, ey: number, TT: number, u: number) => { const vx = (ex - sx) / TT, vy = (ey - sy - 0.5 * G * TT * TT) / TT; return [sx + vx * u, sy + vy * u + 0.5 * G * u * u]; };
      if (tau < T1) [x, y] = arc(x0, y0, tx1, ty1, T1, tau);
      else if (a.rim && tau < T1 + 0.7) {
        if (!a.tink) { a.tink = true; play('tink'); b.vr = -0.9; haptic(true); }
        [x, y] = arc(tx1, ty1, b.x + 6, b.y - b.h + 8, 0.7, tau - T1);
      } else {
        const tIn = a.rim ? T1 + 0.7 : T1;
        x = a.rim ? b.x + 6 : b.x; y = (a.rim ? b.y - b.h + 8 : ty1) + 320 * (tau - tIn) + 400 * (tau - tIn) * (tau - tIn);
        if (!a.landed && y > b.y - 30) { a.landed = true; b.vr = a.rim ? 1.6 : 2.6; play('thud'); haptic(true); a.landT = t; a.parts.push({ text: a.rim ? 'Rim… in!' : 'Swish!', t: 0 }); }
      }
      if (!a.landed) ballAt(c, a, x, y, 1, -0.3 + tau * 6);
    }
    drawBin(c, b, true);
    if (big) for (const p of a.parts) if (p.text) {
      p.t += dt; const al = Math.max(0, 1 - p.t / 1.4), tx = Math.min(W - 80, b.x), ty = b.y - b.h - 30 - p.t * 24;
      const sp = stroke('#1E2233', 6, al); text(c, p.text, tx, ty, big, sp, 'center'); text(c, p.text, tx, ty, big, fill('#FFD23F', al), 'center');
    }
    if (a.landed && t - a.landT > 2.0) finish();
  }

  function draw(c: SkCanvas, w: number, h: number, dt: number) {
    st.W = w; st.H = h;
    const a = st.anim;
    if (!a) return;
    a.t += dt;
    if (a.way === 'shred') tickShred(c, a, dt); else if (a.way === 'burn') tickBurn(c, a, dt); else tickCrumple(c, a, dt);
  }

  const lines = Array.from({ length: 6 }, (_, i) => 45 + i * 32);
  return (
    <Screen bg={T.bg}>
      <TopBar title="Worry shredder" />
      <Chips>
        {(['shred', 'burn', 'crumple'] as Way[]).map(k => (
          <Chip key={k} label={{ shred: 'Shred', burn: 'Burn', crumple: 'Crumple & toss' }[k]} on={k === way}
            onPress={() => { if (phase === 'anim') return; setWay(k); set('shred-way', k); }} />
        ))}
      </Chips>
      <View style={{ flex: 1 }}>
        <Stage draw={draw} paused={phase !== 'anim'} blank={phase !== 'anim'} onSize={(w, h) => { st.W = w; st.H = h; }} testID="shred-stage" />
        {phase === 'write' ? (
          <>
            <Animated.View style={[s.paper, shadow, { transform: [{ translateX: shake }, { rotate: '-1.2deg' }] }]}
              onLayout={e => { const L = e.nativeEvent.layout; box.x = L.x; box.y = L.y; box.w = L.width; box.h = L.height; }}>
              {lines.map(y => <View key={y} style={[s.line, { top: y }]} />)}
              <View style={s.margin} />
              <TextInput value={value} onChangeText={setValue} multiline maxLength={180} placeholder="What’s bothering you? Write it down…" placeholderTextColor="#8A93AE"
                style={s.input} accessibilityLabel="Your worry" textAlignVertical="top" scrollEnabled={false} testID="worry-input" />
            </Animated.View>
            <View style={s.ideas}>
              <Chips>{IDEAS.map(t => <Chip key={t} label={t} onPress={() => setValue(v => t + (v ? ' — ' + v : '… '))} />)}</Chips>
            </View>
          </>
        ) : null}
        {phase === 'done' ? (
          <Animated.View style={[s.done, { opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]} accessibilityLiveRegion="polite">
            <Text style={s.doneH}>{doneInfo.crisis ? 'You’re not alone.' : 'Gone.'}</Text>
            <Text style={s.doneP}>{doneInfo.crisis ? 'That sounds really heavy, and it deserves more than a shredder.' : doneInfo.msg}</Text>
            {doneInfo.crisis ? (
              <Text style={s.help}>Please talk to someone you trust today. If you might act on these thoughts or are in danger, call <Text style={{ fontFamily: font.black }}>112</Text> (emergency number in Azerbaijan and Europe) or your local emergency number.</Text>
            ) : null}
            <Text style={[s.doneP, { fontSize: 14, color: muted }]}>{count} {count === 1 ? 'worry' : 'worries'} let go</Text>
          </Animated.View>
        ) : null}
      </View>
      <View style={{ paddingHorizontal: 20, gap: 10 }}>
        <Cta label={phase === 'done' ? 'Let go of another' : phase === 'anim' ? BUSY[st.anim?.way ?? way] : LABEL[way]} disabled={phase === 'anim'} onPress={go} />
        <Note color={T.note}>Nothing you write is saved or sent anywhere.</Note>
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  paper: { position: 'absolute', top: 18, alignSelf: 'center', width: '82%', maxWidth: PAPER_W, height: PAPER_H, backgroundColor: '#FFFDF6', borderRadius: 6, overflow: 'hidden' },
  line: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#D7E3F4' },
  margin: { position: 'absolute', left: 32, top: 0, bottom: 0, width: 2, backgroundColor: '#F2A7A7' },
  input: { position: 'absolute', left: 44, right: 18, top: 13, bottom: 8, fontFamily: 'Caveat_700Bold', fontSize: 26, lineHeight: 32, color: '#2B3A67', padding: 0, outlineWidth: 0 },
  ideas: { position: 'absolute', left: 0, right: 0, bottom: 8 },
  done: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  doneH: { fontFamily: font.black, fontSize: 44, color: ink, textAlign: 'center' },
  doneP: { fontFamily: font.bold, fontSize: 17, color: muted, textAlign: 'center', maxWidth: 300 },
  help: { backgroundColor: '#fff', borderRadius: 18, padding: 14, fontFamily: font.bold, fontSize: 15, color: ink, maxWidth: 320, overflow: 'hidden' }
});
