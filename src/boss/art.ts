// The four cartoon bosses, drawn with Skia in a 512 x 640 "rig" space (head pivot at 256, 380).
// Static parts are ported from the web version's drawings; eyes, brows and mouth are animated.
import { ClipOp, Skia } from '@shopify/react-native-skia';
import { ellipse, ellipseR, fill, path, radial, roundRect, shaded, stroke, type SkCanvas } from '../lib/draw';

export const PIVOT = { x: 256, y: 380 };

export type Face = {
  blink: number;   // 0 open .. 1 closed
  squint: number;  // 0..1
  lookX: number; lookY: number; // -1..1
  brow: number;    // -1 angry .. +1 raised
  talk: number;    // 0..1 mouth open while talking
  pain: number;    // 0..1 grimace
  happy: number;   // 0..1 big smile
  dizzy: number;   // >0 spiral eyes
  yaw: number;     // -1..1 head turn (features shift)
  clock: number;
};

export type Outfit = { jacket: string; shirt?: string; tie?: string; pearls?: boolean; hoodie?: boolean; bow?: string };

export type BossArt = {
  id: string; name: string; line: string; voice: number; skin: string;
  face: { x: number; y: number; rx: number; ry: number };
  eyes: { y: number; dx: number; w: number; h: number; pr: number; iris: string; lashes?: boolean };
  brows: { y: number; dx: number; rot: number; draw: (c: SkCanvas) => void };
  mouthY: number;
  outfit: Outfit;
  back: (c: SkCanvas) => void;
  skinLayer: (c: SkCanvas) => void;
  features: (c: SkCanvas) => void;      // nose etc. (moves with the head turn)
  front: (c: SkCanvas) => void;         // hair over the face, glasses
  neutralMouth: (c: SkCanvas) => void;
  lips?: string;
};

const ell = (c: SkCanvas, x: number, y: number, rx: number, ry: number, col: string, a = 1, rot = 0) => ellipseR(c, x, y, rx, ry, rot, fill(col, a));
const neck = (c: SkCanvas, col: string) => c.drawRect(Skia.XYWHRect(206, 520, 100, 120), fill(col));
const faceGrad = (c: SkCanvas, cx: number, cy: number, rx: number, ry: number, gx: number, gy: number, r: number, c0: string, c1: string) =>
  ellipse(c, cx, cy, rx, ry, shaded(Skia.Shader.MakeTwoPointConicalGradient({ x: gx, y: gy }, 20, { x: cx, y: cy }, r, [Skia.Color(c0), Skia.Color(c1)], null, 0)));
const curve = (pts: number[]) => { const p = path(); p.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 4) p.quadTo(pts[i], pts[i + 1], pts[i + 2], pts[i + 3]); return p; };

export const BOSSES: BossArt[] = [
  {
    id: 'deadline', name: 'Mr. Deadline', line: 'Wants it by EOD', voice: 0.85, skin: '#E3AE8A',
    face: { x: 256, y: 360, rx: 190, ry: 250 },
    eyes: { y: 345, dx: 76, w: 30, h: 20, pr: 11, iris: '#2A2A33' },
    brows: { y: 300, dx: 76, rot: 0.18, draw: c => roundRect(c, -44, -9, 88, 18, 9, fill('#3B3B44')) },
    mouthY: 492,
    outfit: { jacket: '#2D3A5C', shirt: '#FFFFFF', tie: '#C8323C' },
    back: c => {
      neck(c, '#E3AE8A');
      ell(c, 88, 290, 52, 90, '#8E8E96'); ell(c, 424, 290, 52, 90, '#8E8E96');
      ell(c, 66, 370, 30, 50, '#E8B48F'); ell(c, 446, 370, 30, 50, '#E8B48F');
    },
    skinLayer: c => {
      faceGrad(c, 256, 360, 190, 250, 220, 280, 280, '#F8D6BA', '#E3AE8A');
      ell(c, 200, 170, 60, 30, '#FFFFFF', 0.35, -0.4);
    },
    features: c => ell(c, 256, 410, 26, 34, '#D99B78'),
    front: c => {
      for (const s of [-1, 1]) roundRect(c, 256 + s * 76 - 52, 309, 104, 72, 18, stroke('#2A2A33', 7));
      c.drawPath(curve([232, 340, 256, 328, 280, 340]).build(), stroke('#2A2A33', 7));
      ell(c, 226, 458, 42, 17, '#5A5560', 1, 0.15); ell(c, 286, 458, 42, 17, '#5A5560', 1, -0.15);
    },
    neutralMouth: c => c.drawPath(curve([222, 494, 256, 484, 290, 494]).build(), stroke('#8B3A3A', 6))
  },
  {
    id: 'urgent', name: 'Ms. Urgent', line: 'Everything is a priority', voice: 1.3, skin: '#EBBC98',
    face: { x: 256, y: 372, rx: 182, ry: 238 },
    eyes: { y: 345, dx: 72, w: 29, h: 19, pr: 12, iris: '#4A2E1E', lashes: true },
    brows: { y: 304, dx: 72, rot: 0, draw: c => c.drawPath(curve([-34, 6, 0, -12, 36, 2]).build(), stroke('#2B1A17', 7)) },
    mouthY: 470, lips: '#C8323C',
    outfit: { jacket: '#7A2E4A', shirt: '#F6E7EA', pearls: true },
    back: c => {
      neck(c, '#EBBC98');
      ell(c, 256, 330, 222, 280, '#3B2622'); ell(c, 256, 96, 74, 66, '#3B2622');
      ell(c, 72, 385, 26, 44, '#EBBC98'); ell(c, 440, 385, 26, 44, '#EBBC98');
      ell(c, 72, 430, 9, 9, '#E8B21C'); ell(c, 440, 430, 9, 9, '#E8B21C');
    },
    skinLayer: c => faceGrad(c, 256, 372, 182, 238, 225, 300, 270, '#FBDCC4', '#EBBC98'),
    features: c => {
      c.drawPath(curve([256, 380, 268, 420, 250, 428]).build(), stroke('#D99577', 5));
      ell(c, 180, 420, 30, 16, '#F06E82', 0.28); ell(c, 332, 420, 30, 16, '#F06E82', 0.28);
    },
    front: c => {
      const p = curve([70, 330, 90, 150, 256, 140, 420, 150, 442, 330, 400, 210, 300, 205, 200, 250, 110, 250, 80, 280, 70, 330]);
      p.close(); c.drawPath(p.build(), fill('#3B2622'));
    },
    neutralMouth: c => {
      const p = curve([212, 470, 234, 452, 256, 462, 278, 452, 300, 470, 256, 500, 212, 470]); p.close();
      c.drawPath(p.build(), fill('#C8323C'));
      c.drawPath(curve([214, 470, 256, 476, 298, 470]).build(), stroke('#8E1B24', 3));
    }
  },
  {
    id: 'steve', name: 'Startup Steve', line: 'Let’s pivot. Again.', voice: 1.05, skin: '#E2AF88',
    face: { x: 256, y: 368, rx: 182, ry: 242 },
    eyes: { y: 340, dx: 72, w: 27, h: 19, pr: 11, iris: '#3A5A2A' },
    brows: { y: 300, dx: 72, rot: 0, draw: c => roundRect(c, -46, -8, 92, 16, 8, fill('#5A3E26')) },
    mouthY: 482,
    outfit: { jacket: '#5B6475', hoodie: true },
    back: c => {
      neck(c, '#E2AF88');
      ell(c, 70, 375, 26, 46, '#E2AF88'); ell(c, 442, 375, 26, 46, '#E2AF88');
    },
    skinLayer: c => {
      faceGrad(c, 256, 368, 182, 242, 225, 300, 270, '#F5CFAE', '#E2AF88');
      c.save();
      c.clipPath(path().addOval(Skia.XYWHRect(256 - 182, 368 - 242, 364, 484)).build(), ClipOp.Intersect, true);
      ell(c, 256, 520, 200, 150, '#503728', 0.32);
      c.restore();
    },
    features: c => {
      c.drawPath(curve([252, 375, 272, 418, 248, 424]).build(), stroke('#C98E68', 5));
      ell(c, 256, 452, 56, 12, '#503728', 0.55);
    },
    front: c => { for (const [x, y, r] of [[150, 190, 70], [215, 150, 75], [290, 145, 78], [360, 185, 70], [256, 190, 110], [110, 250, 40], [402, 250, 40]]) c.drawCircle(x, y, r, fill('#6B4A2E')); },
    neutralMouth: c => c.drawPath(curve([222, 482, 262, 496, 296, 472]).build(), stroke('#7A3A30', 6))
  },
  {
    id: 'micro', name: 'The Micromanager', line: 'Quick question… every 5 min', voice: 0.72, skin: '#E5B796',
    face: { x: 256, y: 382, rx: 200, ry: 244 },
    eyes: { y: 352, dx: 70, w: 22, h: 14, pr: 8, iris: '#2A2A33' },
    brows: { y: 312, dx: 72, rot: -0.22, draw: c => roundRect(c, -52, -14, 104, 28, 14, fill('#8A8D96')) },
    mouthY: 508,
    outfit: { jacket: '#6B4E3A', shirt: '#EAF2FF', bow: '#2E5E9E' },
    back: c => {
      neck(c, '#E5B796');
      ell(c, 58, 380, 30, 52, '#E5B796'); ell(c, 454, 380, 30, 52, '#E5B796');
    },
    skinLayer: c => {
      faceGrad(c, 256, 382, 200, 244, 225, 300, 290, '#F7D3B8', '#E5B796');
      ell(c, 256, 560, 110, 46, '#E2B391');
    },
    features: c => {
      ell(c, 256, 422, 36, 44, '#DFA07E'); ell(c, 244, 440, 8, 6, '#783C28', 0.35); ell(c, 268, 440, 8, 6, '#783C28', 0.35);
      ell(c, 334, 474, 6, 6, '#7A4A33');
    },
    front: c => {
      const p = curve([62, 320, 70, 160, 230, 140, 410, 130, 452, 300, 420, 210, 330, 196, 240, 186, 200, 220, 110, 220, 62, 320]);
      p.close(); c.drawPath(p.build(), fill('#B9BCC4'));
    },
    neutralMouth: c => c.drawPath(curve([212, 512, 256, 490, 300, 512]).build(), stroke('#7A3A30', 6))
  }
];

function star(c: SkCanvas, x: number, y: number, r: number, col: string, a = 1) {
  const p = path();
  for (let i = 0; i < 10; i++) { const ang = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; if (i) p.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); else p.moveTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); }
  p.close(); c.drawPath(p.build(), fill(col, a));
}
export { star };

function eyes(c: SkCanvas, b: BossArt, f: Face, sx: number) {
  const E = b.eyes;
  for (const s of [-1, 1]) {
    const x = 256 + s * E.dx + sx, y = E.y;
    if (f.dizzy > 0) {
      for (let k = 0; k < 3; k++) c.drawCircle(x, y, (E.w * 0.95) * (1 - k * 0.3), stroke('#1E2233', 3.5));
      c.save(); c.translate(x, y); c.rotate(f.clock * 400 * s, 0, 0); c.drawLine(0, 0, E.w * 0.8, 0, stroke('#1E2233', 3.5)); c.restore();
      continue;
    }
    if (f.happy > 0.3) { c.drawPath(curve([x - E.w, y + 6, x, y - E.h * 1.4, x + E.w, y + 6]).build(), stroke('#1E2233', 6)); continue; }
    if (f.pain > 0.55) {
      const p = path(); p.moveTo(x - s * E.w * 0.9, y - E.h * 0.8); p.lineTo(x + s * E.w * 0.7, y); p.lineTo(x - s * E.w * 0.9, y + E.h * 0.8);
      c.drawPath(p.build(), stroke('#1E2233', 6)); continue;
    }
    const open = Math.max(0.05, (1 - f.blink) * (1 - 0.6 * f.squint));
    if (open < 0.12) { c.drawLine(x - E.w, y, x + E.w, y, stroke('#1E2233', 5)); continue; }
    ellipse(c, x, y, E.w, E.h * open, fill('#FFFFFF'));
    c.save(); c.clipPath(path().addOval(Skia.XYWHRect(x - E.w, y - E.h * open, E.w * 2, E.h * 2 * open)).build(), ClipOp.Intersect, true);
    const px = x - s * 3 + f.lookX * E.w * 0.45, py = y + 2 + f.lookY * E.h * 0.35;
    c.drawCircle(px, py, E.pr, fill(E.iris)); c.drawCircle(px, py, E.pr * 0.45, fill('#000000', 0.5));
    c.drawCircle(px - 3, py - 3, E.pr * 0.3, fill('#FFFFFF'));
    c.restore();
    if (E.lashes) for (let k = 0; k < 3; k++) c.drawLine(256 + s * (90 + k * 8) + sx, 330 - k * 2 - (1 - open) * 10, 256 + s * (96 + k * 10) + sx, 318 - k * 4 - (1 - open) * 10, stroke('#2B1A17', 4));
  }
}

function brows(c: SkCanvas, b: BossArt, f: Face, sx: number) {
  const B = b.brows;
  for (const s of [-1, 1]) {
    c.save();
    c.translate(256 + s * B.dx + sx, B.y - f.brow * 14 - f.happy * 6);
    c.scale(s, 1);
    c.rotate((B.rot + (f.brow < 0 ? f.brow * 0.35 : f.brow * 0.12)) * 180 / Math.PI, 0, 0);
    B.draw(c);
    c.restore();
  }
}

function mouth(c: SkCanvas, b: BossArt, f: Face, sx: number) {
  const y = b.mouthY, x = 256 + sx;
  if (f.happy > 0.2) {
    const p = curve([x - 58, y - 8, x, y + 50, x + 58, y - 8, x, y + 14, x - 58, y - 8]); p.close();
    c.drawPath(p.build(), fill('#5A1E1E'));
    c.save(); c.clipPath(p.build(), ClipOp.Intersect, true); c.drawRect(Skia.XYWHRect(x - 60, y - 10, 120, 18), fill('#FFFFFF')); ellipse(c, x, y + 34, 26, 14, fill('#E86A6A')); c.restore();
    if (b.lips) c.drawPath(p.build(), stroke(b.lips, 6));
    return;
  }
  if (f.pain > 0.35) {
    const w = 46 + f.pain * 10, h = 12 + f.pain * 10;
    roundRect(c, x - w, y - h, w * 2, h * 2, 12, fill('#5A1E1E'));
    c.drawRect(Skia.XYWHRect(x - w + 6, y - h + 3, w * 2 - 12, h * 0.7), fill('#FFFFFF'));
    c.drawRect(Skia.XYWHRect(x - w + 6, y + h * 0.3, w * 2 - 12, h * 0.6), fill('#FFFFFF'));
    for (let k = -2; k <= 2; k++) c.drawLine(x + k * w * 0.32, y - h + 3, x + k * w * 0.32, y + h - 3, stroke('#C9C2C2', 2));
    if (b.lips) roundRect(c, x - w, y - h, w * 2, h * 2, 12, stroke(b.lips, 6));
    return;
  }
  if (f.talk > 0.06) {
    const rx = 22 + 14 * f.talk, ry = 6 + 24 * f.talk;
    ellipse(c, x, y, rx, ry, fill('#5A1E1E'));
    c.save(); c.clipPath(path().addOval(Skia.XYWHRect(x - rx, y - ry, rx * 2, ry * 2)).build(), ClipOp.Intersect, true);
    c.drawRect(Skia.XYWHRect(x - rx, y - ry, rx * 2, ry * 0.45), fill('#FFFFFF'));
    ellipse(c, x, y + ry * 0.8, rx * 0.7, ry * 0.5, fill('#E86A6A'));
    c.restore();
    if (b.lips) ellipse(c, x, y, rx + 2, ry + 2, stroke(b.lips, 7));
    return;
  }
  c.save(); c.translate(sx, 0); b.neutralMouth(c); c.restore();
}

/** Draw the head in rig space. Marks/overlays are drawn by the caller between layers via hooks. */
export function drawHead(c: SkCanvas, b: BossArt, f: Face, overlay?: (c: SkCanvas) => void) {
  const sx = f.yaw * 26;
  b.back(c);
  c.save(); c.translate(256, 0); c.scale(1 - Math.abs(f.yaw) * 0.05, 1); c.translate(-256, 0);
  b.skinLayer(c);
  c.restore();
  c.save(); c.translate(sx * 0.6, 0);
  b.features(c);
  c.restore();
  eyes(c, b, f, sx);
  mouth(c, b, f, sx);
  brows(c, b, f, sx);
  c.save(); c.translate(sx * 0.35, 0);
  b.front(c);
  c.restore();
  if (overlay) overlay(c);
}

/** The body under the head, drawn in screen space. */
export function drawBody(c: SkCanvas, o: Outfit, cx: number, sy: number, bw: number, H: number, s: number) {
  const p = path();
  p.moveTo(cx - bw / 2, H + 10); p.lineTo(cx - bw / 2, sy + 60 * s); p.quadTo(cx - bw / 2, sy, cx - bw * 0.24, sy - 8 * s);
  p.lineTo(cx + bw * 0.24, sy - 8 * s); p.quadTo(cx + bw / 2, sy, cx + bw / 2, sy + 60 * s); p.lineTo(cx + bw / 2, H + 10); p.close();
  c.drawPath(p.build(), shaded(radial(cx, sy - 40 * s, bw * 0.9, [lighten(o.jacket), o.jacket])));
  if (o.hoodie) {
    ellipse(c, cx, sy, 92 * s, 30 * s, fill(darken(o.jacket)));
    c.drawLine(cx - 30 * s, sy + 10 * s, cx - 34 * s, sy + 110 * s, stroke('#EDEDED', 5 * s));
    c.drawLine(cx + 30 * s, sy + 10 * s, cx + 34 * s, sy + 110 * s, stroke('#EDEDED', 5 * s));
    roundRect(c, cx - 70 * s, sy + 130 * s, 140 * s, 60 * s, 18 * s, fill(darken(o.jacket), 0.6));
    return;
  }
  const v = path(); v.moveTo(cx - 58 * s, sy - 8 * s); v.lineTo(cx + 58 * s, sy - 8 * s); v.lineTo(cx, sy + 150 * s); v.close();
  c.drawPath(v.build(), fill(o.shirt ?? '#FFFFFF'));
  for (const k of [-1, 1]) { const l = path(); l.moveTo(cx + k * 58 * s, sy - 8 * s); l.lineTo(cx + k * 18 * s, sy + 150 * s); l.lineTo(cx + k * 84 * s, sy + 40 * s); l.close(); c.drawPath(l.build(), fill(darken(o.jacket))); }
  if (o.tie) {
    const t = path(); t.moveTo(cx - 16 * s, sy); t.lineTo(cx + 16 * s, sy); t.lineTo(cx + 9 * s, sy + 22 * s); t.lineTo(cx + 20 * s, sy + 140 * s); t.lineTo(cx, sy + 160 * s); t.lineTo(cx - 20 * s, sy + 140 * s); t.lineTo(cx - 9 * s, sy + 22 * s); t.close();
    c.drawPath(t.build(), fill(o.tie));
  }
  if (o.bow) {
    for (const k of [-1, 1]) { const b = path(); b.moveTo(cx, sy + 8 * s); b.lineTo(cx + k * 36 * s, sy - 10 * s); b.lineTo(cx + k * 36 * s, sy + 26 * s); b.close(); c.drawPath(b.build(), fill(o.bow)); }
    c.drawCircle(cx, sy + 8 * s, 9 * s, fill(darken(o.bow)));
  }
  if (o.pearls) for (let k = -5; k <= 5; k++) { const a = k / 5; c.drawCircle(cx + a * 56 * s, sy + (1 - a * a) * 46 * s - 4 * s, 8 * s, fill('#FBF6EE')); c.drawCircle(cx + a * 56 * s - 2 * s, sy + (1 - a * a) * 46 * s - 6 * s, 3 * s, fill('#FFFFFF')); }
}

function shade(hex: string, k: number) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}
export const lighten = (h: string) => shade(h, 0.18);
export const darken = (h: string) => shade(h, -0.25);

/** A still portrait for the gallery (whole head plus shoulders), fitted into w x h. */
export function drawPortrait(c: SkCanvas, b: BossArt, w: number, h: number) {
  const s = Math.min(w / 512, h / 700) * 1.08;
  c.save(); c.translate(w / 2, h * 0.02); c.scale(s, s); c.translate(-256, 0);
  drawBody(c, b.outfit, 256, 610, 430, 760, 1);
  drawHead(c, b, { blink: 0, squint: 0, lookX: 0, lookY: 0, brow: 0, talk: 0, pain: 0, happy: 0, dizzy: 0, yaw: 0, clock: 0 });
  c.restore();
}
