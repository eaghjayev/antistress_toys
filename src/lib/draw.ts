// Thin helpers over Skia's imperative canvas so the toys read like plain 2D canvas code.
// Paints are shared and reused: Skia copies a paint when a draw call is recorded.
import {
  BlendMode, BlurStyle, ClipOp, FilterMode, MipmapMode, PaintStyle, Skia, StrokeCap, StrokeJoin, TileMode,
  type SkCanvas, type SkColor, type SkFont, type SkImage, type SkPaint, type SkPathBuilder, type SkShader
} from '@shopify/react-native-skia';

export { BlendMode, ClipOp };
export type { SkCanvas, SkFont, SkImage };

const colors = new Map<string, SkColor>();
export function col(c: string): SkColor {
  // On iOS, Skia throws "Value is undefined, expected an object" for a missing colour,
  // which would crash the whole screen. Fall back to magenta so a slip shows up visibly instead.
  if (typeof c !== 'string' || !c) { if (__DEV__) console.warn('draw.col: missing colour'); c = '#FF00FF'; }
  let v = colors.get(c);
  if (!v) { v = Skia.Color(c); colors.set(c, v); }
  return v;
}

let _fill: SkPaint | null = null, _stroke: SkPaint | null = null;
function base(stroke: boolean): SkPaint {
  if (stroke) {
    if (!_stroke) { _stroke = Skia.Paint(); _stroke.setAntiAlias(true); _stroke.setStyle(PaintStyle.Stroke); _stroke.setStrokeJoin(StrokeJoin.Round); }
    return _stroke;
  }
  if (!_fill) { _fill = Skia.Paint(); _fill.setAntiAlias(true); _fill.setStyle(PaintStyle.Fill); }
  return _fill;
}

/** A fill paint of colour c with alpha a (0..1). */
export function fill(c: string, a = 1, blend: BlendMode = BlendMode.SrcOver): SkPaint {
  const p = base(false);
  p.setShader(null); p.setMaskFilter(null); p.setBlendMode(blend);
  p.setColor(col(c)); p.setAlphaf(Math.max(0, Math.min(1, a)));
  return p;
}

/** A stroke paint. Round caps by default. */
export function stroke(c: string, w: number, a = 1, cap: StrokeCap = StrokeCap.Round, blend: BlendMode = BlendMode.SrcOver): SkPaint {
  const p = base(true);
  p.setShader(null); p.setMaskFilter(null); p.setBlendMode(blend);
  p.setColor(col(c)); p.setAlphaf(Math.max(0, Math.min(1, a)));
  p.setStrokeWidth(w); p.setStrokeCap(cap);
  return p;
}

/** A fill paint that uses a shader (gradient). */
export function shaded(s: SkShader, a = 1, blend: BlendMode = BlendMode.SrcOver): SkPaint {
  const p = fill('#000', 1, blend);
  p.setShader(s); p.setAlphaf(Math.max(0, Math.min(1, a)));
  return p;
}

/** Add a soft blur to the paint (for glows and shadows). */
export function blurred(p: SkPaint, sigma: number): SkPaint {
  p.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, sigma, true));
  return p;
}

export const radial = (x: number, y: number, r: number, cs: string[], pos: number[] | null = null) =>
  Skia.Shader.MakeRadialGradient({ x, y }, Math.max(0.01, r), cs.map(col), pos, TileMode.Clamp);
export const linear = (x0: number, y0: number, x1: number, y1: number, cs: string[], pos: number[] | null = null) =>
  Skia.Shader.MakeLinearGradient({ x: x0, y: y0 }, { x: x1, y: y1 }, cs.map(col), pos, TileMode.Clamp);

export const rect = (x: number, y: number, w: number, h: number) => Skia.XYWHRect(x, y, w, h);
export const rrect = (x: number, y: number, w: number, h: number, r: number) => Skia.RRectXY(Skia.XYWHRect(x, y, w, h), r, r);
export const path = (): SkPathBuilder => Skia.PathBuilder.Make();

export function ellipse(c: SkCanvas, cx: number, cy: number, rx: number, ry: number, p: SkPaint) {
  c.drawOval(Skia.XYWHRect(cx - rx, cy - ry, rx * 2, ry * 2), p);
}
/** Ellipse rotated by angle (radians). */
export function ellipseR(c: SkCanvas, cx: number, cy: number, rx: number, ry: number, rot: number, p: SkPaint) {
  if (!rot) { ellipse(c, cx, cy, rx, ry, p); return; }
  c.save(); c.translate(cx, cy); c.rotate(rot * 180 / Math.PI, 0, 0);
  c.drawOval(Skia.XYWHRect(-rx, -ry, rx * 2, ry * 2), p);
  c.restore();
}
export function roundRect(c: SkCanvas, x: number, y: number, w: number, h: number, r: number, p: SkPaint) {
  c.drawRRect(Skia.RRectXY(Skia.XYWHRect(x, y, w, h), r, r), p);
}
export const rotate = (c: SkCanvas, rad: number) => c.rotate(rad * 180 / Math.PI, 0, 0);

/** Text with alignment ('left' | 'center' | 'right'). */
export function text(c: SkCanvas, s: string, x: number, y: number, font: SkFont, p: SkPaint, align: 'left' | 'center' | 'right' = 'left') {
  const w = align === 'left' ? 0 : font.getTextWidth(s);
  c.drawText(s, align === 'center' ? x - w / 2 : align === 'right' ? x - w : x, y, p, font);
}

/** Smoothly scaled image drawing (src rect to dst rect). */
export function image(c: SkCanvas, img: SkImage, sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, dw: number, dh: number, p?: SkPaint) {
  c.drawImageRectOptions(img, Skia.XYWHRect(sx, sy, sw, sh), Skia.XYWHRect(dx, dy, dw, dh), FilterMode.Linear, MipmapMode.None, p ?? null);
}

/** Word-wrap text into lines that fit maxW. */
export function wrapText(font: SkFont, s: string, maxW: number): string[] {
  const out: string[] = [];
  s.split('\n').forEach(par => {
    let ln = '';
    par.split(' ').forEach(w => {
      const t = ln ? ln + ' ' + w : w;
      if (font.getTextWidth(t) > maxW && ln) { out.push(ln); ln = w; } else ln = t;
    });
    out.push(ln);
  });
  return out;
}

export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
export const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x));
export const outCubic = (x: number) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
