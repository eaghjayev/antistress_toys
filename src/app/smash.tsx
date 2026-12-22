// Smash room: throw plates, glasses, mugs, vases, bottles, a smartphone, a TV and an old office
// printer at a brick wall. Tap the wall to throw at that spot, or flick to aim; several fingers
// throw several things. Each thing breaks the way its material does: glass into glinting slivers,
// ceramic into thick chunks, electronics into screen glass, boards and sparks. Drinks splash and
// run down the wall. Shards bounce, rattle and pile up on the floor until you sweep.
import { Skia, useFont, type SkPath, type SkPicture } from '@shopify/react-native-skia';
import * as Speech from 'expo-speech';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Svg, { Ellipse, Path, Rect } from 'react-native-svg';
import { Stage, type Touch } from '../components/Stage';
import { Note, Screen, TopBar, styles as ui } from '../components/ui';
import { clamp, ellipse, fill, linear, path, radial, rotate, roundRect, shaded, stroke, text, wrapText, type SkCanvas } from '../lib/draw';
import { haptic } from '../lib/haptics';
import { pick, play, preload, type SoundName } from '../lib/sound';
import { get, prefs, set } from '../lib/store';
import { font, ink, muted, shadow } from '../theme';
import { Icon } from '../components/icons';
import { BOSSES } from '../boss/art';
import { Person } from '../smash/person';

const NUNITO = require('../../assets/fonts/Nunito_900Black.ttf');
const NUNITO_B = require('../../assets/fonts/Nunito_800ExtraBold.ttf');
const OUCH = ['Ow!', 'Hey!', 'Per my last email…', 'Let’s take this offline!', 'Not the suit!', 'I’ll circle back!', 'Who approved this?!', 'Noted!', 'That’s going in your review!', 'OK, OK, leave early!'];
const IDLE = ['Got a minute?', 'Quick sync?', 'Can you stay late?', 'Missed a spot.', 'Is that a printer?', 'Let’s circle back on that.'];
const UP = ['I’m fine. Totally fine.', 'Where was I?', 'That was… unexpected.', 'Let’s regroup.'];
const DOWN = ['TIMBER!', 'K.O.!', 'DOWN!'];
const BG = '#EFE7DD';
const BRICKS = ['#C46A4E', '#B85F45', '#CC7558', '#B05A40', '#C2684B'];

type Mat = 'glass' | 'ceramic' | 'plastic' | 'metal' | 'none';
type Shape = 'sliver' | 'chunk' | 'sheet' | 'board' | 'battery';
type Group = { n: number; shape: Shape; mat: Mat; colors: string[]; size: [number, number]; alpha?: number; glow?: boolean };
type Kind = 'plate' | 'glass' | 'mug' | 'vase' | 'bottle' | 'phone' | 'tv' | 'printer';
type Item = {
  id: Kind; name: string; groups: Group[]; sounds: SoundName[]; word: string[];
  scale: number; dur: number; shake: number; ext: [number, number]; liquid?: string; scuff: string; sparks?: number; smoke?: boolean; mass?: number;
};

const CER = ['smash_ceramic0', 'smash_ceramic1', 'smash_ceramic2', 'smash_ceramic3'] as SoundName[];
const GLS = ['smash_glass0', 'smash_glass1', 'smash_glass2', 'smash_glass3'] as SoundName[];
const ITEMS: Item[] = [
  { id: 'plate', name: 'Plate', groups: [{ n: 26, shape: 'chunk', mat: 'ceramic', colors: ['#FFFFFF', '#F4F1EA', '#F4F1EA'], size: [7, 17] }, { n: 6, shape: 'chunk', mat: 'ceramic', colors: ['#2E5E9E'], size: [5, 10] }], sounds: CER, word: ['SMASH!', 'CRASH!'], scale: 1, dur: 0.32, shake: 10, ext: [26, 26], scuff: '#F4F1EA' },
  { id: 'glass', name: 'Glass', mass: 0.8, groups: [{ n: 44, shape: 'sliver', mat: 'glass', colors: ['#D8F0FF', '#BFE3FA', '#E9F7FF'], size: [6, 16], alpha: 0.55 }], sounds: GLS, word: ['SHATTER!', 'TINKLE!'], scale: 1, dur: 0.3, shake: 8, ext: [16, 26], liquid: '#8EC5F5', scuff: '#FFFFFF' },
  { id: 'mug', name: 'Mug', mass: 1.1, groups: [{ n: 22, shape: 'chunk', mat: 'ceramic', colors: ['#E0503C', '#C93D2A'], size: [7, 16] }, { n: 8, shape: 'chunk', mat: 'ceramic', colors: ['#FFF4E8'], size: [5, 10] }], sounds: CER, word: ['CRACK!', 'SMASH!'], scale: 1, dur: 0.32, shake: 10, ext: [20, 24], liquid: '#6B3A20', scuff: '#F4F1EA' },
  { id: 'vase', name: 'Vase', mass: 1.3, groups: [{ n: 30, shape: 'chunk', mat: 'ceramic', colors: ['#2FA39A', '#228078', '#45BDB2'], size: [6, 16] }, { n: 6, shape: 'chunk', mat: 'ceramic', colors: ['#E8B21C'], size: [4, 8] }], sounds: CER, word: ['KER-SMASH!', 'CRASH!'], scale: 1, dur: 0.34, shake: 11, ext: [22, 28], scuff: '#F4F1EA' },
  { id: 'bottle', name: 'Bottle', mass: 1.2, groups: [{ n: 38, shape: 'sliver', mat: 'glass', colors: ['#3E9E4F', '#2E7E3D', '#5DBB6C'], size: [6, 16], alpha: 0.75 }, { n: 4, shape: 'sheet', mat: 'none', colors: ['#F6E7C8'], size: [10, 10] }], sounds: GLS, word: ['SHATTER!', 'CRASH!'], scale: 1, dur: 0.32, shake: 9, ext: [14, 30], liquid: '#D99A2B', scuff: '#FFFFFF' },
  {
    id: 'phone', name: 'Phone', mass: 0.9, scale: 0.9, dur: 0.3, shake: 9, ext: [16, 30], scuff: '#2A2A30', sparks: 10,
    groups: [
      { n: 26, shape: 'sliver', mat: 'glass', colors: ['#15171C', '#22252D'], size: [5, 13], alpha: 0.95 },
      { n: 8, shape: 'sliver', mat: 'glass', colors: ['#4F7BFF', '#8A6CFF'], size: [5, 11], glow: true },
      { n: 7, shape: 'chunk', mat: 'metal', colors: ['#C0C4CC', '#9EA3AD'], size: [4, 9] },
      { n: 1, shape: 'board', mat: 'plastic', colors: ['#2E7D4F'], size: [14, 14] },
      { n: 1, shape: 'battery', mat: 'plastic', colors: ['#3A3F4E'], size: [14, 14] }
    ],
    sounds: ['smash_phone0', 'smash_phone1', 'smash_phone2'], word: ['CRACKED SCREEN!', 'NO SERVICE!', 'SMASH!']
  },
  {
    id: 'tv', name: 'TV', mass: 3, scale: 1.1, dur: 0.46, shake: 22, ext: [44, 26], scuff: '#1E1E24', sparks: 34, smoke: true,
    groups: [
      { n: 46, shape: 'sliver', mat: 'glass', colors: ['#101218', '#1C2029'], size: [7, 20], alpha: 0.95 },
      { n: 14, shape: 'sliver', mat: 'glass', colors: ['#2A4E8A', '#5B8FD8', '#E74C3C', '#F1C40F', '#2ECC71'], size: [6, 14], glow: true },
      { n: 20, shape: 'chunk', mat: 'plastic', colors: ['#202228', '#2C2F36'], size: [8, 18] },
      { n: 3, shape: 'sheet', mat: 'none', colors: ['#E8F0FF'], size: [14, 14], alpha: 0.75 },
      { n: 2, shape: 'board', mat: 'plastic', colors: ['#2E7D4F'], size: [18, 18] }
    ],
    sounds: ['smash_tv0', 'smash_tv1', 'smash_tv2'], word: ['NO SIGNAL!', 'KABOOM!', 'CHANNEL OFF!']
  },
  {
    id: 'printer', name: 'Printer', mass: 3, scale: 1, dur: 0.42, shake: 18, ext: [32, 20], scuff: '#2A2A30', sparks: 22,
    groups: [{ n: 24, shape: 'chunk', mat: 'plastic', colors: ['#C9CDD6', '#9AA1AE', '#B4BAC5'], size: [8, 20] }, { n: 6, shape: 'chunk', mat: 'metal', colors: ['#3A3F4E', '#7A808C'], size: [4, 8] }, { n: 4, shape: 'sheet', mat: 'none', colors: ['#FFFFFF'], size: [14, 14] }, { n: 1, shape: 'board', mat: 'plastic', colors: ['#2E7D4F'], size: [16, 16] }],
    sounds: ['smash_printer0', 'smash_printer1'], word: ['CRUNCH!', 'PC LOAD LETTER?!', 'PAPER JAM!']
  }
];
const COMBO = ['', '', 'Double!', 'Triple!', 'Rampage!', 'Unstoppable!'];
const CLINK: Record<Exclude<Mat, 'none'>, SoundName[]> = {
  glass: ['clink_glass0', 'clink_glass1', 'clink_glass2'], ceramic: ['clink_ceramic0', 'clink_ceramic1', 'clink_ceramic2'],
  plastic: ['clink_plastic0', 'clink_plastic1', 'clink_plastic2'], metal: ['clink_metal0', 'clink_metal1', 'clink_metal2']
};

type Shard = { shape: Shape; path: SkPath | null; col: string; edge: string; a: number; mat: Mat; glow: boolean; x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; vr: number; rest: boolean; w: number; h: number };
type Fly = { item: Item; t: number; dur: number; x0: number; y0: number; tx: number; ty: number; spin: number; hold: number; atPerson: boolean; checked: boolean; hitPerson: null | { x: number; y: number }; k0: number; ax: number; ay: number };
type Seg = [number, number, number, number, number];
type Drip = { x: number; w: number; len: number; max: number; v: number };
type Decal = { x: number; y: number; s: number; scuff: string; segs: Seg[]; born: number; liquid?: { col: string; blobs: [number, number, number][]; drips: Drip[] }; baked: boolean };
type Puddle = { x: number; y: number; r: number; col: string };

function darker(hex: string, k = 0.35) {
  const n = parseInt(hex.slice(1), 16), f = (v: number) => Math.round(v * (1 - k)).toString(16).padStart(2, '0');
  return '#' + f((n >> 16) & 255) + f((n >> 8) & 255) + f(n & 255);
}
function chunkPath(r: number) {
  const n = 4 + Math.floor(Math.random() * 3), angs = Array.from({ length: n }, () => Math.random() * Math.PI * 2).sort((a, b) => a - b), p = path();
  angs.forEach((a, i) => { const rr = r * (0.55 + Math.random() * 0.45); if (i) p.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else p.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); });
  p.close();
  return p.build();
}
function sliverPath(r: number) {
  const L = r * (1.6 + Math.random() * 1.6), w = r * (0.35 + Math.random() * 0.4), p = path();
  p.moveTo(0, -L / 2); p.lineTo(w / 2, L * (0.2 + Math.random() * 0.3)); p.lineTo(-w * (0.2 + Math.random() * 0.4), L / 2); p.close();
  return p.build();
}
function cracks(s: number): Seg[] {
  const segs: Seg[] = [];
  const n = 6 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) {
    let a = (i / n) * Math.PI * 2 + Math.random() * 0.5, x = 0, y = 0;
    const L = (22 + Math.random() * 46) * s, steps = 5;
    for (let k = 0; k < steps; k++) {
      a += (Math.random() - 0.5) * 0.8;
      const nx = x + Math.cos(a) * L / steps, ny = y + Math.sin(a) * L / steps;
      segs.push([x, y, nx, ny, 2.6 - k * 0.4]);
      if (k >= 1 && Math.random() < 0.45) { const b = a + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 0.6), bl = L * (0.2 + Math.random() * 0.25); segs.push([nx, ny, nx + Math.cos(b) * bl, ny + Math.sin(b) * bl, 1.2]); }
      x = nx; y = ny;
    }
  }
  return segs.sort((p, q) => Math.hypot(p[0], p[1]) - Math.hypot(q[0], q[1]));
}

/* ---------- the things you throw, drawn centred on 0,0 at about 100 px ---------- */
function drawItem(c: SkCanvas, k: Kind) {
  const ol = stroke('#1E2233', 3, 0.18);
  if (k === 'plate') {
    c.drawCircle(0, 0, 50, fill('#FFFFFF')); c.drawCircle(0, 0, 50, ol);
    c.drawCircle(0, 0, 41, stroke('#2E5E9E', 5)); c.drawCircle(0, 0, 30, fill('#F4F1EA')); ellipse(c, -16, -20, 14, 7, fill('#FFFFFF', 0.9));
  } else if (k === 'glass') {
    const p = path(); p.moveTo(-30, -48); p.lineTo(30, -48); p.lineTo(22, 48); p.lineTo(-22, 48); p.close(); const g = p.build();
    c.drawPath(g, fill('#CFEAFF', 0.55)); c.drawPath(g, stroke('#8FC3E8', 3, 0.9));
    c.drawRect(Skia.XYWHRect(-22, 10, 44, 36), fill('#9AD0FF', 0.45)); c.drawLine(-18, -38, -12, 36, stroke('#FFFFFF', 5, 0.8));
  } else if (k === 'mug') {
    c.drawCircle(38, -2, 20, stroke('#C93D2A', 10)); roundRect(c, -36, -42, 72, 88, 14, fill('#E0503C')); roundRect(c, -36, -42, 72, 88, 14, ol);
    ellipse(c, 0, -40, 36, 9, fill('#FFF4E8')); ellipse(c, 0, -39, 30, 6, fill('#6B3A20')); c.drawRect(Skia.XYWHRect(-26, -20, 8, 50), fill('#FFFFFF', 0.25));
  } else if (k === 'vase') {
    const p = path(); p.moveTo(-14, -52); p.lineTo(14, -52); p.cubicTo(14, -34, 40, -22, 40, 10); p.cubicTo(40, 38, 22, 52, 0, 52); p.cubicTo(-22, 52, -40, 38, -40, 10); p.cubicTo(-40, -22, -14, -34, -14, -52); p.close();
    const v = p.build(); c.drawPath(v, shaded(linear(-40, 0, 40, 0, ['#45BDB2', '#2FA39A', '#1E7A72']))); c.drawPath(v, ol);
    c.drawRect(Skia.XYWHRect(-40, 2, 80, 9), fill('#E8B21C')); ellipse(c, -18, -6, 6, 18, fill('#FFFFFF', 0.25));
  } else if (k === 'bottle') {
    const p = path(); p.moveTo(-9, -56); p.lineTo(9, -56); p.lineTo(9, -30); p.cubicTo(24, -22, 24, -14, 24, -2); p.lineTo(24, 50); p.lineTo(-24, 50); p.lineTo(-24, -2); p.cubicTo(-24, -14, -24, -22, -9, -30); p.close();
    const b = p.build(); c.drawPath(b, fill('#3E9E4F', 0.85)); c.drawPath(b, stroke('#2E7E3D', 3));
    c.drawRect(Skia.XYWHRect(-24, 6, 48, 26), fill('#F6E7C8')); c.drawLine(-14, -12, -14, 44, stroke('#FFFFFF', 4, 0.5));
  } else if (k === 'phone') {
    roundRect(c, -32, -60, 64, 120, 13, fill('#C0C4CC')); roundRect(c, -30, -58, 60, 116, 12, fill('#15171C'));
    roundRect(c, -27, -55, 54, 110, 9, shaded(linear(-27, -55, 27, 55, ['#4F7BFF', '#8A6CFF', '#E86CB0'])));
    roundRect(c, -14, -40, 28, 9, 4, fill('#FFFFFF', 0.85)); for (let i = 0; i < 3; i++) roundRect(c, -20 + i * 14, 20, 11, 11, 3, fill('#FFFFFF', 0.4));
    roundRect(c, -9, -52, 18, 5, 2.5, fill('#000000'));
  } else if (k === 'tv') {
    roundRect(c, -80, -50, 160, 96, 6, fill('#1B1D22'));
    const bars = ['#ECECEC', '#F1C40F', '#2ECC71', '#1ABC9C', '#E74C3C', '#9B59B6', '#3498DB'];
    bars.forEach((col, i) => c.drawRect(Skia.XYWHRect(-74 + i * (148 / 7), -44, 148 / 7 + 0.5, 66), fill(col)));
    c.drawRect(Skia.XYWHRect(-74, 22, 148, 18), fill('#20242C'));
    c.drawRect(Skia.XYWHRect(-74, -44, 148, 84), shaded(linear(-74, -44, 74, 40, ['#FFFFFF33', '#FFFFFF00'])));
    const st = path(); st.moveTo(-10, 46); st.lineTo(10, 46); st.lineTo(26, 62); st.lineTo(-26, 62); st.close(); c.drawPath(st.build(), fill('#2C2F36'));
  } else {
    roundRect(c, -56, -30, 112, 62, 10, fill('#C9CDD6')); roundRect(c, -56, -30, 112, 62, 10, ol);
    c.drawRect(Skia.XYWHRect(-40, -46, 80, 20), fill('#FFFFFF')); c.drawRect(Skia.XYWHRect(-40, -46, 80, 20), stroke('#B8BEC9', 2));
    roundRect(c, -44, 6, 88, 10, 4, fill('#3A3F4E')); c.drawCircle(42, -16, 4, fill('#4FE08A')); c.drawRect(Skia.XYWHRect(-48, -20, 30, 6), fill('#9AA1AE'));
  }
}

function ItemIcon({ k, on }: { k: Kind; on: boolean }) {
  const st = { stroke: on ? '#fff' : ink, strokeWidth: 1.5, strokeLinejoin: 'round' as const };
  return (
    <Svg width={30} height={30} viewBox="0 0 32 32">
      {k === 'plate' && <><Ellipse cx={16} cy={16} rx={12} ry={12} fill="#fff" {...st} /><Ellipse cx={16} cy={16} rx={8} ry={8} fill="none" stroke="#2E5E9E" strokeWidth={2} /></>}
      {k === 'glass' && <Path d="M8 5h16l-2 22H10z" fill="#CFEAFF" {...st} />}
      {k === 'mug' && <><Path d="M22 12a4 4 0 0 1 0 8" fill="none" stroke="#C93D2A" strokeWidth={3} /><Rect x={7} y={8} width={15} height={18} rx={3} fill="#E0503C" {...st} /></>}
      {k === 'vase' && <Path d="M13 4h6c0 4 6 6 6 13s-4 11-9 11-9-4-9-11 6-9 6-13z" fill="#2FA39A" {...st} />}
      {k === 'bottle' && <Path d="M14 3h4v6c4 2 5 3 5 6v14H9V15c0-3 1-4 5-6z" fill="#3E9E4F" {...st} />}
      {k === 'phone' && <><Rect x={10} y={3} width={12} height={26} rx={3} fill="#15171C" {...st} /><Rect x={11.5} y={5.5} width={9} height={21} rx={1.5} fill="#6B74FF" /></>}
      {k === 'tv' && <><Rect x={3} y={6} width={26} height={17} rx={2} fill="#1B1D22" {...st} /><Path d="M5 8h22v11H5z" fill="#5B8FD8" /><Path d="M13 23h6l2 4h-10z" fill="#2C2F36" /></>}
      {k === 'printer' && <><Rect x={9} y={5} width={14} height={7} fill="#fff" {...st} /><Rect x={4} y={11} width={24} height={13} rx={3} fill="#C9CDD6" {...st} /><Rect x={8} y={18} width={16} height={3} fill="#3A3F4E" /></>}
    </Svg>
  );
}

export default function Smash() {
  const big = useFont(NUNITO, 34);
  const [item, setItem] = useState<Kind>(get<Kind>('smash-item', 'plate'));
  const itemRef = useRef(item); itemRef.current = item;
  const stats = useRef(get('smash', { total: 0, bestCombo: 0 })).current;
  const [hud, setHud] = useState({ total: stats.total, combo: 0 });
  const g = useRef({
    W: 0, H: 0, base: 0, flies: [] as Fly[], moving: [] as Shard[], resting: [] as Shard[], decals: [] as Decal[], puddles: [] as Puddle[],
    parts: [] as any[], texts: [] as any[], shake: 0, comboN: 0, lastHit: -9, clock: 0,
    staticPic: null as SkPicture | null, dirty: true, dirtyAt: 0, sweep: -1, ptr: new Map<number, { x: number; y: number }>(), clinkAt: 0,
    person: null as Person | null, speech: null as null | { text: string; t: number; dur: number }, syl: 0, idleT: 6, lastPersonHit: -9
  }).current;
  const say = useFont(NUNITO_B, 15);
  const [target, setTarget] = useState<string>(get('smash-target', 'deadline'));
  const targetBoss = BOSSES.find(b => b.id === target) ?? null;
  // swap the person when the target changes
  if ((g.person?.boss.id ?? 'none') !== (targetBoss?.id ?? 'none')) { g.person = targetBoss ? new Person(targetBoss) : null; g.speech = null; }
  useEffect(() => () => { Speech.stop().catch(() => {}); }, []);

  function speak(textStr: string) {
    const P = g.person; if (!P) return;
    g.speech = { text: textStr, t: 0, dur: Math.max(1.5, textStr.length * 0.075) };
    if (prefs().sound) { Speech.stop().catch(() => {}); Speech.speak(textStr, { pitch: P.boss.voice, rate: 1.05, volume: 0.9 }); }
  }
  function cycleTarget() {
    const ids = [...BOSSES.map(b => b.id), 'none'], next = ids[(ids.indexOf(target) + 1) % ids.length];
    setTarget(next); set('smash-target', next); play('click', 0.6); haptic(); Speech.stop().catch(() => {});
  }

  useEffect(() => {
    preload([...CER, ...GLS, 'smash_phone0', 'smash_phone1', 'smash_phone2', 'smash_tv0', 'smash_tv1', 'smash_tv2', 'smash_printer0', 'smash_printer1', 'swish'], 3);
    preload(Object.values(CLINK).flat(), 3);
    preload(['sweep', 'arp_fast', 'drink0', 'drink1', 'oof', 'bonk', 'thud']);
    return () => set('smash', stats);
  }, [stats]);

  const floorY = (z: number) => g.base + z * (g.H - g.base - 8);

  function drawDecal(c: SkCanvas, d: Decal) {
    const grow = clamp((g.clock - d.born) / 0.16, 0, 1);
    c.drawCircle(d.x, d.y, 28 * d.s, shaded(radial(d.x, d.y, 28 * d.s, [d.scuff, d.scuff + '00']), d.scuff === '#FFFFFF' ? 0.25 : 0.45));
    c.drawCircle(d.x, d.y, 9 * d.s, fill('#3A2418', 0.35));
    const n = d.baked ? d.segs.length : Math.ceil(d.segs.length * grow);
    for (let i = 0; i < n; i++) { const [x1, y1, x2, y2, w] = d.segs[i]; c.drawLine(d.x + x1, d.y + y1, d.x + x2, d.y + y2, stroke('#2E1C12', w * d.s * 0.9, 0.9)); }
    for (let i = 0; i < n; i++) { const [x1, y1, x2, y2] = d.segs[i]; c.drawLine(d.x + x1 + 0.8, d.y + y1 + 0.8, d.x + x2 + 0.8, d.y + y2 + 0.8, stroke('#F2D6C8', 0.7, 0.3)); }
    if (d.liquid) {
      const L = d.liquid;
      for (const [bx, by, br] of L.blobs) c.drawCircle(d.x + bx, d.y + by, br, fill(L.col, 0.42));
      for (const dr of L.drips) { roundRect(c, d.x + dr.x - dr.w / 2, d.y, dr.w, Math.max(dr.w, dr.len), dr.w / 2, fill(L.col, 0.4)); c.drawCircle(d.x + dr.x, d.y + dr.len, dr.w * 0.62, fill(L.col, 0.45)); }
    }
  }

  function drawRoom(c: SkCanvas) {
    const { W, H, base } = g;
    c.drawRect(Skia.XYWHRect(0, 0, W, base), fill('#B9A79A'));
    const bh = 26, bw = 62;
    for (let r = 0; r * bh < base; r++) {
      const off = r % 2 ? bw / 2 : 0;
      for (let x = -bw + off; x < W + bw; x += bw) {
        const k = (((r * 7 + Math.round(x / bw) * 13) % 5) + 5) % 5; // never negative, even for bricks left of the screen
        roundRect(c, x + 2, r * bh + 2, bw - 4, bh - 4, 3, fill(BRICKS[k]));
        c.drawRect(Skia.XYWHRect(x + 4, r * bh + 3, bw - 8, 3), fill('#FFFFFF', 0.06));
      }
    }
    c.drawRect(Skia.XYWHRect(0, 0, W, base), shaded(linear(0, 0, 0, base, ['#00000000', '#00000033'])));
    const p = path(); p.moveTo(0, base); p.lineTo(W, base); p.lineTo(W, H); p.lineTo(0, H); p.close();
    c.drawPath(p.build(), shaded(linear(0, base, 0, H, ['#8B6B4E', '#B48C66'])));
    for (let i = -6; i <= 6; i++) c.drawLine(W / 2 + i * W * 0.09, base, W / 2 + i * W * 0.32, H, stroke('#6E5238', 1.5, 0.45));
    c.drawRect(Skia.XYWHRect(0, base - 6, W, 8), fill('#5E4632'));
    for (const d of g.decals) if (d.baked) drawDecal(c, d);
    for (const pd of g.puddles) ellipse(c, pd.x, pd.y, pd.r, pd.r * 0.38, fill(pd.col, 0.4));
    for (const s of g.resting) drawShard(c, s);
  }

  function drawShard(c: SkCanvas, s: Shard, flicker = 1) {
    const sc = 0.55 + 0.55 * s.z;
    c.save(); c.translate(s.x, s.y); rotate(c, s.r); c.scale(sc, sc);
    if (s.shape === 'sheet') {
      c.drawRect(Skia.XYWHRect(-14, -18, 28, 36), fill(s.col, s.a)); c.drawRect(Skia.XYWHRect(-14, -18, 28, 36), stroke('#C9CDD6', 1));
      if (s.col === '#FFFFFF' || s.col === '#F6E7C8') for (let k = 0; k < 4; k++) c.drawLine(-9, -10 + k * 7, 9, -10 + k * 7, stroke('#9AA1AE', 1.4));
    } else if (s.shape === 'board') {
      c.drawRect(Skia.XYWHRect(-s.w / 2, -s.h / 2, s.w, s.h), fill(s.col)); for (let k = 0; k < 3; k++) c.drawLine(-s.w / 2 + 3, -s.h / 2 + 4 + k * 5, s.w / 2 - 3, -s.h / 2 + 2 + k * 6, stroke('#E8C35A', 1, 0.8));
      c.drawRect(Skia.XYWHRect(-4, -3, 8, 6), fill('#14161C'));
    } else if (s.shape === 'battery') {
      roundRect(c, -s.w / 2, -s.h * 0.3, s.w, s.h * 0.6, 2, fill(s.col)); c.drawRect(Skia.XYWHRect(-s.w / 2, -2, s.w, 4), fill('#9AA1AE'));
    } else if (s.path) {
      if (s.shape === 'chunk') { c.save(); c.translate(1.4, 2); c.drawPath(s.path, fill(s.edge, 1)); c.restore(); }
      else if (s.rest) { c.save(); c.translate(1, 1.5); c.drawPath(s.path, fill('#2A1A10', 0.18)); c.restore(); }
      c.drawPath(s.path, fill(s.col, s.a * flicker));
      if (s.shape === 'sliver') c.drawPath(s.path, stroke('#FFFFFF', 0.9, s.glow ? 0.4 : 0.75));
      else if (s.mat === 'metal') c.drawPath(s.path, stroke('#FFFFFF', 1, 0.5));
    }
    c.restore();
  }

  function shatter(f: Fly) {
    const it = f.item, x = f.tx, y = f.ty, sc = 0.55 * it.scale, heavy = it.shake > 15;
    play(pick(it.sounds), 1); haptic(true); if (heavy) setTimeout(() => haptic(true), 90);
    g.shake = it.shake;
    for (const gr of it.groups) for (let i = 0; i < gr.n; i++) {
      const a = Math.random() * Math.PI * 2, sp = 90 + Math.random() * (heavy ? 280 : 380);
      const r = gr.size[0] + Math.random() * (gr.size[1] - gr.size[0]), col = pick(gr.colors);
      const sx = x + (Math.random() - 0.5) * it.ext[0] * 2 * sc, sy = y + (Math.random() - 0.5) * it.ext[1] * 2 * sc;
      const sheet = gr.shape === 'sheet';
      g.moving.push({
        shape: gr.shape, path: gr.shape === 'sliver' ? sliverPath(r) : gr.shape === 'chunk' ? chunkPath(r) : null, col, edge: darker(col), a: gr.alpha ?? 1, mat: gr.mat, glow: !!gr.glow,
        x: sx, y: sy, z: 0, vx: Math.cos(a) * sp * (sheet ? 0.5 : 1), vy: Math.sin(a) * sp - (sheet ? 220 : 160), vz: 0.35 + Math.random() * 1.1,
        r: Math.random() * 6.28, vr: (Math.random() - 0.5) * (sheet ? 4 : 18), rest: false, w: r * 1.6, h: r * 1.1
      });
    }
    // brick chips knocked off the wall
    for (let i = 0; i < 7; i++) { const a = Math.random() * Math.PI * 2; g.moving.push({ shape: 'chunk', path: chunkPath(2 + Math.random() * 4), col: pick(BRICKS), edge: '#7A3A28', a: 1, mat: 'none', glow: false, x, y, z: 0, vx: Math.cos(a) * 120, vy: Math.sin(a) * 120 - 60, vz: 0.2 + Math.random() * 0.6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 12, rest: false, w: 0, h: 0 }); }
    for (let i = 0; i < 12; i++) { const a = Math.random() * 6.28; g.parts.push({ x, y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70 - 20, t: 0, life: 0.8 + Math.random() * 0.5, r: 10 + Math.random() * 16, kind: 'dust', col: it.scuff === '#F4F1EA' ? '#F1EBE2' : '#D9CFC4' }); }
    const sparks = it.sparks ?? (it.groups[0].mat === 'glass' ? 12 : 0);
    for (let i = 0; i < sparks; i++) { const a = Math.random() * 6.28, sp = 200 + Math.random() * 340; g.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.3 + Math.random() * 0.35, r: 2, kind: it.sparks ? 'spark' : 'glint' }); }
    if (it.smoke) for (let i = 0; i < 10; i++) g.parts.push({ x: x + (Math.random() - 0.5) * 40, y, vx: (Math.random() - 0.5) * 20, vy: -25 - Math.random() * 25, t: -Math.random() * 0.6, life: 2.4, r: 14 + Math.random() * 10, kind: 'smoke' });
    g.parts.push({ x, y, t: 0, life: 0.14, r: 70 * it.scale, kind: 'flash' });
    const ds = it.scale * (heavy ? 1.4 : 1);
    const d: Decal = { x, y, s: ds, scuff: it.scuff, segs: cracks(ds), born: g.clock, baked: false };
    if (it.liquid) {
      play(pick(['drink0', 'drink1'] as const), 0.8);
      d.liquid = {
        col: it.liquid,
        blobs: Array.from({ length: 9 }, () => [(Math.random() - 0.5) * 50, (Math.random() - 0.5) * 34, 6 + Math.random() * 14] as [number, number, number]),
        drips: Array.from({ length: 4 + Math.floor(Math.random() * 4) }, () => ({ x: (Math.random() - 0.5) * 50, w: 3 + Math.random() * 4, len: 0, max: Math.max(10, Math.min(g.base - y - 10, 30 + Math.random() * 110)), v: 20 + Math.random() * 35 }))
      };
      for (let i = 0; i < 46; i++) { const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 300; g.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, z: 0, vz: 0.3 + Math.random() * 0.9, t: 0, life: 3, r: 1.5 + Math.random() * 3, kind: 'drop', col: it.liquid }); }
    }
    g.decals.push(d); if (g.decals.length > 12) { g.decals.shift(); g.dirty = true; }
    g.comboN = g.clock - g.lastHit < 1.2 ? g.comboN + 1 : 1; g.lastHit = g.clock;
    const word = g.comboN >= 2 ? COMBO[Math.min(g.comboN, COMBO.length - 1)] : pick(it.word);
    const half = big ? big.getTextWidth(word) * 0.62 + 16 : 90; // keep long words on screen
    g.texts.push({ s: word, x: half * 2 > g.W ? g.W / 2 : clamp(x, half, g.W - half), y: y - 44, t: 0, col: g.comboN >= 2 ? '#FFD23F' : '#FFFFFF', rot: (Math.random() - 0.5) * 0.3 });
    if (g.comboN >= 3) play('arp_fast', 0.5);
    stats.total++; if (g.comboN > stats.bestCombo) stats.bestCombo = g.comboN;
    setHud({ total: stats.total, combo: g.comboN });
    if (stats.total % 5 === 0) set('smash', stats);
  }

  function shatterOnPerson(f: Fly, x: number, y: number) {
    const it = f.item, P = g.person!, mass = it.mass ?? 1;
    const dx = x - f.x0, dir = Math.abs(dx) > 20 ? Math.sign(dx) : (Math.random() < 0.5 ? -1 : 1);
    const res = P.hit(x, y, mass, dir);
    play(pick(it.sounds), 0.75); play(res.part === 'head' ? 'bonk' : 'oof', 0.9);
    haptic(true); if (mass >= 2.5) setTimeout(() => haptic(true), 90);
    g.shake = Math.max(g.shake, it.shake * 0.6);
    for (const gr of it.groups) for (let i = 0; i < Math.ceil(gr.n * 0.7); i++) {
      const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 240, r = gr.size[0] + Math.random() * (gr.size[1] - gr.size[0]), col = pick(gr.colors), sheet = gr.shape === 'sheet';
      g.moving.push({
        shape: gr.shape, path: gr.shape === 'sliver' ? sliverPath(r) : gr.shape === 'chunk' ? chunkPath(r) : null, col, edge: darker(col), a: gr.alpha ?? 1, mat: gr.mat, glow: !!gr.glow,
        x: x + (Math.random() - 0.5) * 20, y: y + (Math.random() - 0.5) * 20, z: P.z, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - (sheet ? 200 : 120), vz: 0.1 + Math.random() * 0.5,
        r: Math.random() * 6.28, vr: (Math.random() - 0.5) * (sheet ? 4 : 18), rest: false, w: r * 1.6, h: r * 1.1
      });
    }
    if (it.liquid) { play(pick(['drink0', 'drink1'] as const), 0.7); for (let i = 0; i < 30; i++) { const a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 220; g.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, z: P.z, vz: 0.1 + Math.random() * 0.4, t: 0, life: 3, r: 1.5 + Math.random() * 3, kind: 'drop', col: it.liquid }); } }
    const sparks = it.sparks ?? 0;
    for (let i = 0; i < sparks; i++) { const a = Math.random() * 6.28, sp = 200 + Math.random() * 300; g.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0, life: 0.3 + Math.random() * 0.35, r: 2, kind: 'spark' }); }
    g.parts.push({ x, y, t: 0, life: 0.12, r: 50, kind: 'flash' });
    g.comboN = g.clock - g.lastHit < 1.2 ? g.comboN + 1 : 1; g.lastHit = g.clock; g.lastPersonHit = g.clock;
    const word = g.comboN >= 2 ? COMBO[Math.min(g.comboN, COMBO.length - 1)] : res.part === 'head' ? pick(['BONK!', 'HEADSHOT!', 'BOINK!']) : pick(['OOF!', 'WHAM!', 'POW!']);
    const half = big ? big.getTextWidth(word) * 0.62 + 16 : 90;
    g.texts.push({ s: word, x: half * 2 > g.W ? g.W / 2 : clamp(x, half, g.W - half), y: y - 50, t: 0, col: g.comboN >= 2 ? '#FFD23F' : '#FFFFFF', rot: (Math.random() - 0.5) * 0.3 });
    if (!res.knockedDown && Math.random() < 0.6 && (!g.speech || g.speech.t > 0.8)) speak(pick(OUCH));
    if (g.comboN >= 3) play('arp_fast', 0.5);
    stats.total++; if (g.comboN > stats.bestCombo) stats.bestCombo = g.comboN;
    setHud({ total: stats.total, combo: g.comboN });
    if (stats.total % 5 === 0) set('smash', stats);
  }

  const PERSON_K = 0.8; // how far along the throw the person stands (he is in front of the wall)
  const ARC = 70;
  function throwAt(x0: number, tx: number, ty: number) {
    const it = ITEMS.find(i => i.id === itemRef.current)!, y0 = g.H + 70;
    const spin = (Math.random() < 0.5 ? -1 : 1) * (it.shake > 15 ? 0.25 + Math.random() * 0.3 : 7 + Math.random() * 5); // heavy things barely turn
    const onHim = !!g.person && !!g.person.hitTest(tx, ty);
    if (onHim) {
      // aim so the throw passes through the tapped point at the person's depth
      const ex = x0 + (tx - x0) / PERSON_K, ey = y0 + (ty + Math.sin(PERSON_K * Math.PI) * ARC - y0) / PERSON_K;
      g.flies.push({ item: it, t: 0, dur: it.dur, x0, y0, tx: ex, ty: ey, spin, hold: 0, atPerson: true, checked: false, hitPerson: null, k0: 0, ax: tx, ay: ty });
    } else {
      g.flies.push({ item: it, t: 0, dur: it.dur, x0, y0, tx: clamp(tx, 40, g.W - 40), ty: clamp(ty, g.H * 0.1, g.base - 40), spin, hold: 0, atPerson: false, checked: false, hitPerson: null, k0: 0, ax: tx, ay: ty });
    }
    play('swish', 0.6); haptic();
  }

  function onDown(ts: Touch[]) { for (const t of ts) { g.ptr.set(t.id, { x: t.x, y: t.y }); g.person?.lookAt(t.x, t.y); } }
  function onUp(ts: Touch[]) {
    for (const t of ts) {
      const P = g.ptr.get(t.id); if (!P) continue; g.ptr.delete(t.id);
      const dx = t.x - P.x, dy = t.y - P.y;
      if (Math.hypot(dx, dy) < 14) throwAt(clamp(t.x + (Math.random() - 0.5) * 60, 40, g.W - 40), t.x, t.y);
      else if (dy < -20) throwAt(P.x, t.x + dx * 0.6, Math.min(t.y + dy * 0.6, g.base * 0.6)); // flick: carry on in the swipe's direction
      else throwAt(clamp(t.x, 40, g.W - 40), t.x, Math.min(t.y, g.base * 0.5));
    }
  }

  function clean() {
    if (g.sweep >= 0) return;
    g.sweep = 0; play('sweep', 0.9); haptic();
    g.moving.push(...g.resting.map(s => ({ ...s, rest: false }))); g.resting = []; g.dirty = true;
  }

  function draw(c: SkCanvas, W: number, H: number, dt: number) {
    if (W !== g.W || H !== g.H) { g.W = W; g.H = H; g.base = Math.round(H * 0.62); g.dirty = true; }
    g.clock += dt;
    // fresh wall marks join the static layer once they stop changing
    for (const d of g.decals) {
      if (d.baked) continue;
      let busy = g.clock - d.born < 0.2;
      if (d.liquid) for (const dr of d.liquid.drips) if (dr.len < dr.max) { dr.len = Math.min(dr.max, dr.len + dr.v * dt); dr.v *= Math.exp(-0.25 * dt); if (dr.v > 3) busy = true; }
      if (!busy) { d.baked = true; g.dirty = true; }
    }
    if (g.dirty && g.clock - g.dirtyAt > 0.15) {
      const r = Skia.PictureRecorder(), pc = r.beginRecording(Skia.XYWHRect(0, 0, W, H));
      drawRoom(pc); g.staticPic = r.finishRecordingAsPicture(); g.dirty = false; g.dirtyAt = g.clock;
    }
    g.shake *= Math.exp(-dt * 12);
    c.save();
    if (g.shake > 0.3) c.translate((Math.random() - 0.5) * g.shake, (Math.random() - 0.5) * g.shake);
    if (g.staticPic) c.drawPicture(g.staticPic);
    const P = g.person;
    if (P) {
      P.layout(W, floorY(P.z), Math.min((floorY(P.z) - H * 0.06) * 0.92, W * 0.75));
      P.step(dt);
      for (const ev of P.events.splice(0)) {
        if (ev === 'down') { const w = pick(DOWN); g.texts.push({ s: w, x: clamp(P.x[3], 90, W - 90), y: P.y[0] - 40, t: 0, col: '#FFD23F', rot: (Math.random() - 0.5) * 0.3 }); setTimeout(() => speak(pick(['Whoa!', 'Ugh…', 'My back!'])), 300); }
        if (ev === 'thud') { play('thud', 1); g.shake = Math.max(g.shake, 9); haptic(true); for (let i = 0; i < 10; i++) { const a = Math.PI + Math.random() * Math.PI; g.parts.push({ x: P.x[2] + (Math.random() - 0.5) * 60, y: P.floor, vx: Math.cos(a) * 80, vy: Math.sin(a) * 40, t: 0, life: 0.9, r: 10 + Math.random() * 12, kind: 'dust', col: '#D9CFC4' }); } }
        if (ev === 'getup') setTimeout(() => speak(pick(UP)), 1500);
      }
      if (g.speech) { g.speech.t += dt; if (g.speech.t > g.speech.dur) g.speech = null; }
      g.syl = Math.max(0, g.syl - dt * 6); if (g.speech && Math.random() < dt * 9) g.syl = Math.max(g.syl, 0.6 + Math.random() * 0.4);
      g.idleT -= dt;
      if (g.idleT < 0) { g.idleT = 9 + Math.random() * 6; if (P.standing && g.clock - g.lastPersonHit > 5 && !g.speech) speak(pick(IDLE)); }
      P.draw(c, g.speech ? 0.12 + 0.6 * g.syl : 0);
    }
    for (const d of g.decals) if (!d.baked) drawDecal(c, d);
    // glass glinting on the floor
    if (g.resting.length) for (let k = 0; k < 3; k++) {
      const s = g.resting[Math.floor(Math.random() * g.resting.length)];
      if (s.mat !== 'glass') continue;
      const q = 0.5 + 0.5 * Math.sin(g.clock * 9 + s.x), R = 3 + q * 3;
      c.drawLine(s.x - R, s.y, s.x + R, s.y, stroke('#FFFFFF', 1.2, q)); c.drawLine(s.x, s.y - R, s.x, s.y + R, stroke('#FFFFFF', 1.2, q));
    }
    if (g.sweep >= 0) {
      g.sweep += dt / 0.9;
      const bx = -60 + g.sweep * (W + 160);
      for (const s of g.moving) if (s.x < bx + 30 && s.y > g.base - 10) { s.vx = Math.max(s.vx, 700 + Math.random() * 300); s.vy = Math.min(s.vy, -40 - Math.random() * 60); }
      c.save(); c.translate(bx, H - 30); rotate(c, -0.3);
      roundRect(c, -6, -150, 12, 140, 6, fill('#8A6540')); roundRect(c, -40, -18, 80, 30, 8, fill('#E8B21C')); for (let k = -4; k <= 4; k++) c.drawLine(k * 9, 10, k * 10, 34, stroke('#C9921A', 4));
      c.restore();
      if (g.sweep >= 1) { g.sweep = -1; g.moving = g.moving.filter(s => s.x < W + 40); g.decals = []; g.puddles = []; g.dirty = true; }
    }
    // moving shards
    const keep: Shard[] = [];
    for (const s of g.moving) {
      const sheet = s.shape === 'sheet';
      s.z = Math.min(1, s.z + s.vz * dt); s.vz *= Math.exp(-1.4 * dt);
      s.vy += (sheet ? 300 : 1400) * dt; if (sheet) { s.vx *= Math.exp(-3.5 * dt); s.vy = Math.min(s.vy, 90); s.vx += Math.sin(g.clock * 4 + s.r) * 120 * dt; }
      s.x += s.vx * dt; s.y += s.vy * dt; s.r += s.vr * dt;
      if (s.x < 4) { s.x = 4; s.vx = Math.abs(s.vx) * 0.4; }
      const fy = floorY(s.z);
      if (s.y >= fy) {
        s.y = fy;
        if (s.vy > 160 && !sheet) {
          if (g.clock - g.clinkAt > 0.06 && g.sweep < 0 && s.mat !== 'none') { g.clinkAt = g.clock; play(pick(CLINK[s.mat]), Math.min(0.45, s.vy / 2200)); if (Math.random() < 0.25) haptic(); }
          s.vy = -s.vy * (s.mat === 'glass' ? 0.32 : s.mat === 'metal' ? 0.38 : 0.24); s.vx *= 0.6; s.vz *= 0.5; s.vr *= 0.5;
        } else {
          s.vy = 0; s.vx *= Math.exp(-9 * dt); s.vr *= Math.exp(-9 * dt);
          if (Math.abs(s.vx) < 6 && g.sweep < 0) { s.rest = true; g.resting.push(s); g.dirty = true; continue; }
        }
      }
      if (s.x > W + 40) continue;
      keep.push(s); drawShard(c, s, s.glow ? 0.55 + 0.45 * Math.random() : 1);
    }
    g.moving = keep;
    if (g.resting.length > 500) { g.resting.splice(0, g.resting.length - 500); g.dirty = true; }
    // things in flight, with a split-second squash against the wall before they burst
    for (const f of g.flies) {
      f.t += dt; const k = Math.min(1, f.k0 + (1 - f.k0) * f.t / f.dur), sc = (1.25 - 0.7 * k) * f.item.scale, u = (k - f.k0) / (1 - f.k0);
      const P = g.person;
      if (f.hitPerson) {
        // squash against him for a split second, then burst
        f.hold += dt;
        c.save(); c.translate(f.hitPerson.x, f.hitPerson.y); rotate(c, f.spin); c.scale(sc * 1.16, sc * 0.84); drawItem(c, f.item.id); c.restore();
        if (f.hold >= 0.04) { shatterOnPerson(f, f.hitPerson.x, f.hitPerson.y); f.hold = 1; }
        continue;
      }
      if (k < 1) {
        const x = f.x0 + (f.tx - f.x0) * u, y = f.y0 + (f.ty - f.y0) * u - (f.k0 ? 0 : Math.sin(k * Math.PI) * ARC);
        if (P && f.atPerson && k > 0.3) P.incoming(x, y);
        if (P && !f.checked && k >= PERSON_K) {
          f.checked = true;
          if (P.hitTest(x, y)) { f.hitPerson = { x, y }; continue; }
          if (f.atPerson) { // he moved or blocked: it flies on and hits the wall behind him
            Object.assign(f, { atPerson: false, k0: k, x0: x, y0: y, tx: clamp(f.ax, 40, g.W - 40), ty: clamp(f.ay, g.H * 0.1, g.base - 40), t: 0, dur: f.item.dur * 0.25 });
          }
        }
        c.save(); c.translate(x, y); rotate(c, f.spin * k); c.scale(sc, sc); drawItem(c, f.item.id); c.restore();
      } else {
        f.hold += dt;
        c.save(); c.translate(f.tx, f.ty); rotate(c, f.spin); c.scale(sc * 1.16, sc * 0.84); drawItem(c, f.item.id);
        for (let i = 0; i < 6; i++) { const a = i * 1.05 + f.spin; c.drawLine(0, 0, Math.cos(a) * 60, Math.sin(a) * 60, stroke('#FFFFFF', 3, 0.85)); }
        c.restore();
        if (f.hold >= 0.05) shatter(f);
      }
    }
    g.flies = g.flies.filter(f => f.hold < 0.05);
    // dust, sparks, smoke, drink drops, flash
    for (const p of g.parts) {
      p.t += dt; if (p.t < 0) continue; const q = p.t / p.life; if (q >= 1) continue;
      if (p.kind === 'flash') { c.drawCircle(p.x, p.y, p.r * (0.6 + q), shaded(radial(p.x, p.y, p.r * (0.6 + q), ['#FFFFFF', '#FFFFFF00']), 0.8 * (1 - q))); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'dust') { p.vx *= Math.exp(-2 * dt); p.vy = p.vy * Math.exp(-2 * dt) - 10 * dt; c.drawCircle(p.x, p.y, p.r * (1 + q * 1.5), shaded(radial(p.x, p.y, p.r * (1 + q * 1.5), [p.col, p.col + '00']), 0.55 * (1 - q))); }
      else if (p.kind === 'smoke') { p.vx += Math.sin(p.t * 2 + p.r) * 8 * dt; c.drawCircle(p.x, p.y, p.r * (1 + q * 2), shaded(radial(p.x, p.y, p.r * (1 + q * 2), ['#4A4A52', '#4A4A5200']), 0.35 * (1 - q) * Math.min(1, q * 4))); }
      else if (p.kind === 'drop') {
        p.vy += 1300 * dt; p.z = Math.min(1, p.z + p.vz * dt);
        const fy = floorY(p.z);
        if (p.y >= fy) { g.puddles.push({ x: p.x, y: fy, r: 4 + Math.random() * 9, col: p.col }); if (g.puddles.length > 120) g.puddles.shift(); g.dirty = true; p.t = p.life; continue; }
        ellipse(c, p.x, p.y, p.r, p.r * 1.4, fill(p.col, 0.75));
      } else { p.vy += 600 * dt; c.drawCircle(p.x, p.y, p.r, fill(p.kind === 'spark' ? (Math.random() < 0.5 ? '#FFC24A' : '#FFF3B0') : '#FFFFFF', 1 - q)); }
    }
    g.parts = g.parts.filter(p => p.t < p.life);
    if (big) for (const tx of g.texts) {
      tx.t += dt; const k = tx.t / 0.9; if (k >= 1) continue;
      c.save(); c.translate(tx.x, tx.y - k * 34); rotate(c, tx.rot); const sc = Math.min(0.6 + Math.min(1, k * 6) * 0.45, (g.W - 16) / Math.max(1, big.getTextWidth(tx.s))); c.scale(sc, sc);
      text(c, tx.s, 0, 0, big, stroke('#1E2233', 8, 1 - k * k), 'center'); text(c, tx.s, 0, 0, big, fill(tx.col, 1 - k * k), 'center');
      c.restore();
    }
    g.texts = g.texts.filter(tx => tx.t < 0.9);
    if (P && g.speech && say) {
      const lines = wrapText(say, g.speech.text, 170), bw = Math.max(...lines.map(l => say.getTextWidth(l))) + 28, bh = lines.length * 20 + 18;
      const a = clamp(Math.min(g.speech.t * 6, (g.speech.dur - g.speech.t) * 4), 0, 1), hx = P.x[0], hy = P.y[0] - P.Hp * 0.14;
      const right = hx + bw + 20 < W, bx = clamp(right ? hx + 18 : hx - bw - 18, 8, W - bw - 8), by = Math.max(8, hy - bh);
      roundRect(c, bx, by, bw, bh, 16, fill('#FFFFFF', a * 0.96));
      const tl = path(); const tx0 = right ? bx + 14 : bx + bw - 14; tl.moveTo(tx0 - 8, by + bh - 2); tl.lineTo(right ? hx + 4 : hx - 4, hy + 6); tl.lineTo(tx0 + 8, by + bh - 2); tl.close(); c.drawPath(tl.build(), fill('#FFFFFF', a * 0.96));
      lines.forEach((l, i) => text(c, l, bx + 14, by + 24 + i * 20, say, fill('#1E2233', a)));
    }
    c.restore();
  }

  return (
    <Screen bg={BG}>
      <TopBar title="Smash room" right="broom" rightLabel="Clean up" onRight={clean} />
      <View style={s.hud}>
        <Text style={[ui.big, { fontSize: 34, lineHeight: 40 }]}>{hud.total}</Text>
        <Text style={[ui.sub, { color: '#7A5A44' }]}>smashed · best combo ×{Math.max(1, stats.bestCombo)}</Text>
      </View>
      <View style={{ flex: 1, marginTop: 8 }}>
        <Stage draw={draw} onDown={onDown} onUp={onUp} testID="smash-stage" />
        <Pressable accessibilityRole="button" accessibilityLabel="Change target" onPress={cycleTarget} style={[s.target, shadow]}>
          <Icon name="people" size={15} color={ink} />
          <Text style={s.targetT}>{targetBoss ? targetBoss.name : 'Wall only'}</Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.bar}>
        {ITEMS.map(it => (
          <Pressable key={it.id} accessibilityRole="button" accessibilityLabel={it.name} accessibilityState={{ selected: it.id === item }}
            onPress={() => { setItem(it.id); set('smash-item', it.id); play('click', 0.6); haptic(); }}
            style={[s.btn, shadow, it.id === item && { backgroundColor: ink }]}>
            <ItemIcon k={it.id} on={it.id === item} />
            <Text style={[s.btnT, it.id === item && { color: '#fff' }]}>{it.name}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Note style={{ paddingHorizontal: 16, paddingTop: 8 }} color="#7A5A44">Tap him or the wall to throw · flick up to aim · use several fingers</Note>
    </Screen>
  );
}

const s = StyleSheet.create({
  hud: { alignItems: 'center', paddingTop: 4 },
  target: { position: 'absolute', left: 10, top: 8, flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,.92)' },
  targetT: { fontFamily: font.heavy, fontSize: 13, color: ink },
  bar: { flexDirection: 'row', gap: 6, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4 },
  btn: { width: 64, height: 66, borderRadius: 18, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 3 },
  btnT: { fontFamily: font.heavy, fontSize: 11, color: muted }
});
