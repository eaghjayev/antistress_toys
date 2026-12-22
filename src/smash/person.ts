// A full-body cartoon boss for the Smash room, animated as an "active ragdoll":
// a jointed skeleton with real physics (gravity, joints, floor), whose "muscles" pull it toward
// natural poses. Standing, he breathes, shifts his weight, looks at your finger and raises his
// arms when something flies at him. A hit pushes the body and he sways on his planted feet;
// enough hits (or something heavy) and the muscles let go, he falls, lies there dazed, then
// pushes up onto hands and knees, kneels, stands and walks back to his spot.
import { Skia } from '@shopify/react-native-skia';
import { BOSSES, PIVOT, drawHead, star, type BossArt, type Face } from '../boss/art';
import { ClipOp, clamp, ellipse, fill, path, rotate, stroke, type SkCanvas } from '../lib/draw';

// joints
const HEAD = 0, NECK = 1, CHEST = 2, PELVIS = 3, LSH = 4, RSH = 5, LEL = 6, REL = 7, LHA = 8, RHA = 9, LHIP = 10, RHIP = 11, LKN = 12, RKN = 13, LFO = 14, RFO = 15;
const N = 16;
type Pose = [number, number][]; // per joint, in body heights; origin between the feet, y up is negative

const STAND: Pose = [
  [0, -0.905], [0, -0.80], [0, -0.66], [0, -0.50], [-0.115, -0.775], [0.115, -0.775], [-0.15, -0.625], [0.15, -0.625], [-0.16, -0.47], [0.16, -0.47],
  [-0.07, -0.50], [0.07, -0.50], [-0.075, -0.26], [0.075, -0.26], [-0.085, 0], [0.085, 0]
];
const GUARD: Pose = [
  [0, -0.885], [0, -0.79], [0, -0.65], [0, -0.48], [-0.115, -0.765], [0.115, -0.765], [-0.13, -0.70], [0.13, -0.70], [-0.045, -0.86], [0.045, -0.86],
  [-0.07, -0.48], [0.07, -0.48], [-0.09, -0.245], [0.09, -0.245], [-0.10, 0], [0.10, 0]
];
// getting up, drawn for a body whose head lies to the right (mirrored otherwise); origin at the pelvis' spot on the floor
const CRAWL: Pose = [
  [0.36, -0.34], [0.27, -0.30], [0.15, -0.29], [0, -0.25], [0.25, -0.33], [0.27, -0.29], [0.24, -0.16], [0.30, -0.15], [0.25, 0], [0.33, 0],
  [-0.01, -0.27], [0.01, -0.23], [-0.03, 0], [0.04, 0], [-0.26, 0], [-0.22, 0]
];
const KNEEL: Pose = [
  [0.03, -0.70], [0.02, -0.60], [0.01, -0.46], [0, -0.30], [-0.08, -0.57], [0.11, -0.57], [-0.08, -0.43], [0.15, -0.42], [-0.04, -0.33], [0.13, -0.27],
  [-0.05, -0.30], [0.06, -0.30], [-0.06, 0], [0.13, -0.24], [-0.27, 0], [0.13, 0]
];
// [a, b, kind]: 0 exact length, 1 at least this long (stops a limb folding through itself), 2 soft
const STICKS: [number, number, number][] = [
  [HEAD, NECK, 0], [HEAD, CHEST, 2], [NECK, CHEST, 0], [CHEST, PELVIS, 0], [NECK, LSH, 0], [NECK, RSH, 0], [LSH, RSH, 0], [LSH, CHEST, 0], [RSH, CHEST, 0],
  [LSH, LHIP, 0], [RSH, RHIP, 0], [LHIP, RHIP, 0], [LHIP, PELVIS, 0], [RHIP, PELVIS, 0], [CHEST, LHIP, 0], [CHEST, RHIP, 0], [LSH, RHIP, 0], [RSH, LHIP, 0], [NECK, PELVIS, 2],
  [LSH, LEL, 0], [LEL, LHA, 0], [RSH, REL, 0], [REL, RHA, 0], [LSH, LHA, 1], [RSH, RHA, 1],
  [LHIP, LKN, 0], [LKN, LFO, 0], [RHIP, RKN, 0], [RKN, RFO, 0], [LHIP, LFO, 1], [RHIP, RFO, 1], [LKN, RKN, 1]
];
const RADIUS = [0.09, 0.03, 0.06, 0.06, 0.04, 0.04, 0.03, 0.03, 0.03, 0.03, 0.04, 0.04, 0.035, 0.035, 0.03, 0.03];

export type HitResult = { part: 'head' | 'body' | 'legs'; knockedDown: boolean };
type State = 'stand' | 'down' | 'getup';

export class Person {
  boss: BossArt;
  x = new Float32Array(N); y = new Float32Array(N); px = new Float32Array(N); py = new Float32Array(N);
  rest: number[] = [];
  Hp = 300; floor = 400; homeX = 200; rootX = 200; W = 400; z = 0.38;
  state: State = 'stand'; stateT = 0; strength = 1; balance = 1; guard = 0; dir = 1;
  getStart: { x: number[]; y: number[]; gx: number; d: number } | null = null;
  walkPhase = 0; clock = 0; landed = false; slip = 0;
  face: Face = { blink: 0, squint: 0, lookX: 0, lookY: 0, brow: 0, talk: 0, pain: 0, happy: 0, dizzy: 0, yaw: 0, clock: 0 };
  pain = 0; dizzy = 0; blinkT = 2; look = { x: 0, y: 0, t: 0 };
  events: ('thud' | 'getup' | 'down')[] = [];

  constructor(boss: BossArt) { this.boss = boss; }

  /** Place him for a stage of width W, standing on the floor line floorY. */
  layout(W: number, floorY: number, Hp: number) {
    const first = this.rest.length === 0, dx = W / 2 - this.homeX, dy = floorY - this.floor, k = Hp / this.Hp;
    this.W = W; this.Hp = Hp; this.floor = floorY; this.homeX = W / 2;
    if (first) {
      this.rootX = this.homeX;
      for (let i = 0; i < N; i++) { this.x[i] = this.px[i] = this.homeX + STAND[i][0] * Hp; this.y[i] = this.py[i] = floorY + STAND[i][1] * Hp; }
    } else {
      for (let i = 0; i < N; i++) {
        this.x[i] = this.homeX + (this.x[i] + dx - this.homeX) * k; this.y[i] = floorY + (this.y[i] + dy - floorY) * k;
        this.px[i] = this.x[i]; this.py[i] = this.y[i];
      }
      this.rootX = this.homeX + (this.rootX + dx - this.homeX) * k;
    }
    this.rest = STICKS.map(([a, b]) => Math.hypot(STAND[a][0] - STAND[b][0], STAND[a][1] - STAND[b][1]) * Hp);
  }

  get standing() { return this.state === 'stand'; }

  /** Something is flying at (x, y) and will arrive soon: raise the arms. */
  incoming(x: number, y: number) {
    if (this.state !== 'stand') return;
    this.guard = Math.min(1, this.guard + 0.25);
    this.look = { x: clamp((x - this.x[HEAD]) / (this.Hp * 0.5), -1, 1), y: clamp((y - this.y[HEAD]) / (this.Hp * 0.5), -1, 1), t: 0.6 };
  }
  lookAt(x: number, y: number) { this.look = { x: clamp((x - this.x[HEAD]) / (this.Hp * 0.6), -1, 1), y: clamp((y - this.y[HEAD]) / (this.Hp * 0.6), -1, 1), t: 1.5 }; }

  /** Is the point on his body? */
  hitTest(x: number, y: number): 'head' | 'body' | 'legs' | null {
    const hr = this.Hp * 0.11;
    if (Math.hypot(x - this.x[HEAD], y - this.y[HEAD]) < hr) return 'head';
    const segs: [number, number, number, 'body' | 'legs'][] = [
      [NECK, PELVIS, 0.13, 'body'], [LSH, RSH, 0.05, 'body'], [LHIP, RHIP, 0.05, 'body'], [LSH, LEL, 0.04, 'body'], [LEL, LHA, 0.04, 'body'], [RSH, REL, 0.04, 'body'], [REL, RHA, 0.04, 'body'],
      [LHIP, LKN, 0.05, 'legs'], [LKN, LFO, 0.045, 'legs'], [RHIP, RKN, 0.05, 'legs'], [RKN, RFO, 0.045, 'legs']
    ];
    let best: 'body' | 'legs' | null = null, bd = 1e9;
    for (const [a, b, w, part] of segs) {
      const d = segDist(x, y, this.x[a], this.y[a], this.x[b], this.y[b]) - w * this.Hp;
      if (d < 0 && d < bd) { bd = d; best = part; }
    }
    return best;
  }

  /** A thrown thing hits at (x, y). mass: 1 for a plate, 3 for a TV. dir: -1 or 1, sideways push. */
  hit(x: number, y: number, mass: number, dir: number): HitResult {
    const part = this.hitTest(x, y) ?? 'body';
    this.pain = 1; this.guard = 0; this.dir = dir;
    if (part === 'head') this.dizzy = Math.max(this.dizzy, mass >= 1 ? 2.2 : 1.2);
    const R = this.Hp * (part === 'head' ? 0.22 : 0.3), push = 260 * mass * (part === 'head' ? 1.25 : 1);
    for (let i = 0; i < N; i++) {
      const d = Math.hypot(this.x[i] - x, this.y[i] - y), w = Math.max(0, 1 - d / R);
      if (w <= 0) continue;
      this.kick(i, dir * push * w, (part === 'legs' ? 40 : -60) * w * mass);
    }
    if (part === 'head') this.kick(HEAD, dir * push * 0.6, -push * 0.15);
    let down = false;
    if (this.state === 'stand') {
      this.balance -= mass * (part === 'head' ? 0.5 : part === 'legs' ? 0.45 : 0.35);
      this.strength = 0.35; // the hit knocks the wind out for a moment, so he sways
      if (this.balance < 0 || mass >= 2.5) { this.knockDown(dir, mass, part); down = true; }
    } else if (this.state === 'getup') {
      this.knockDown(dir, mass, part); down = true;
    }
    return { part, knockedDown: down };
  }

  private kick(i: number, vx: number, vy: number) {
    const dt = 1 / 120;
    this.px[i] -= vx * dt; this.py[i] -= vy * dt;
  }

  private knockDown(dir: number, mass: number, part: string) {
    this.state = 'down'; this.stateT = 0; this.strength = 0; this.landed = false; this.balance = 1;
    this.dizzy = Math.max(this.dizzy, 3);
    // topple: the top goes with the hit, the feet slide the other way a little
    // the higher a joint, the harder it goes with the hit; legs hits sweep the feet out instead
    const legs = part === 'legs';
    for (let i = 0; i < N; i++) {
      const h = clamp((this.floor - this.y[i]) / this.Hp, 0, 1);
      const vx = legs ? -dir * 260 * (1 - h) + dir * 140 * h : dir * (420 + 200 * mass) * Math.pow(h, 1.2);
      this.kick(i, vx, legs ? -260 * (1 - h) : -120 * h);
    }
    this.slip = legs ? 0.5 : 0; // legs hits sweep the feet; otherwise the feet grip and he tips over them
    this.events.push('down');
  }

  step(dt: number) {
    this.clock += dt; this.stateT += dt; this.slip = Math.max(0, this.slip - dt);
    this.pain = Math.max(0, this.pain - dt * 1.3); this.dizzy = Math.max(0, this.dizzy - dt); this.guard = Math.max(0, this.guard - dt * 1.6);
    if (this.look.t > 0) this.look.t -= dt;
    this.blinkT -= dt; if (this.blinkT < 0) this.blinkT = 2.5 + Math.random() * 3;
    if (this.state === 'stand') { this.balance = Math.min(1, this.balance + dt * 0.45); this.strength = Math.min(1, this.strength + dt * 1.6); }

    // state changes
    if (this.state === 'down') {
      let speed = 0; for (let i = 0; i < N; i++) speed += Math.abs(this.x[i] - this.px[i]) + Math.abs(this.y[i] - this.py[i]);
      if ((this.stateT > 1.6 && speed < this.Hp * 0.02) || this.stateT > 4) {
        const gx = clamp(this.x[PELVIS], this.Hp * 0.4, this.W - this.Hp * 0.4);
        let d = Math.sign(this.x[HEAD] - this.x[PELVIS]); if (!d) d = Math.random() < 0.5 ? -1 : 1;
        this.getStart = { x: Array.from(this.x), y: Array.from(this.y), gx, d };
        this.state = 'getup'; this.stateT = 0; this.events.push('getup');
      }
    } else if (this.state === 'getup' && this.stateT > 2.3) {
      this.state = 'stand'; this.stateT = 0; this.rootX = this.getStart!.gx; this.strength = 0.8;
    }

    // walk back to his spot after getting up
    let walking = false;
    if (this.state === 'stand') {
      const off = this.homeX - this.rootX;
      if (Math.abs(off) > this.Hp * 0.05) { walking = true; this.rootX += Math.sign(off) * Math.min(Math.abs(off), this.Hp * 0.55 * dt); this.walkPhase += dt * 7.5; }
      else this.walkPhase = 0;
    }

    // targets for the muscles
    const tx = new Float32Array(N), ty = new Float32Array(N);
    let k = 0, kFeet = 0;
    if (this.state === 'stand') {
      const g = this.guard, breathe = Math.sin(this.clock * 1.6) * 0.006, sway = Math.sin(this.clock * 0.7) * 0.012;
      for (let i = 0; i < N; i++) {
        let ox = STAND[i][0] * (1 - g) + GUARD[i][0] * g, oy = STAND[i][1] * (1 - g) + GUARD[i][1] * g;
        if (i <= RHA || i === LHIP || i === RHIP) { ox += sway * (-oy); oy += (i <= CHEST || i === LSH || i === RSH ? breathe : 0); }
        if (walking) {
          const s = Math.sin(this.walkPhase), side = i === LFO || i === LKN ? 1 : i === RFO || i === RKN ? -1 : 0;
          if (side) { ox += side * s * 0.05 * Math.sign(this.homeX - this.rootX); oy -= Math.max(0, side * Math.cos(this.walkPhase)) * (i === LFO || i === RFO ? 0.05 : 0.03); }
          if (i === LHA) ox -= s * 0.04; if (i === RHA) ox += s * 0.04;
          if (i <= RHA) oy += Math.abs(Math.cos(this.walkPhase)) * -0.01;
        }
        tx[i] = this.rootX + ox * this.Hp; ty[i] = this.floor + oy * this.Hp;
      }
      k = 26 * this.strength; kFeet = walking ? 40 : 90;
    } else if (this.state === 'getup' && this.getStart) {
      const G = this.getStart, t = this.stateT;
      const keys: [number, Pose | null][] = [[0, null], [0.75, CRAWL], [1.5, KNEEL], [2.3, STAND]];
      let j = 0; while (j < keys.length - 2 && t > keys[j + 1][0]) j++;
      const [t0, A] = keys[j], [t1, B] = keys[j + 1], u = smooth(clamp((t - t0) / (t1 - t0), 0, 1));
      const base = (P: Pose | null, i: number): [number, number] => {
        if (!P) return [G.x[i], G.y[i]];
        if (P === STAND) return [G.gx + P[i][0] * this.Hp, this.floor + P[i][1] * this.Hp];
        return [G.gx + G.d * P[i][0] * this.Hp, this.floor + P[i][1] * this.Hp];
      };
      for (let i = 0; i < N; i++) { const a = base(A, i), b = base(B, i); tx[i] = a[0] + (b[0] - a[0]) * u; ty[i] = a[1] + (b[1] - a[1]) * u; }
      this.strength = Math.min(1, t / 0.35);
      k = 22 * this.strength; kFeet = k;
    }

    // physics: a few substeps of Verlet integration with joint constraints
    const sub = 3, h = dt / sub, gpx = 2600 * (this.Hp / 300);
    for (let s = 0; s < sub; s++) {
      for (let i = 0; i < N; i++) {
        const vx = (this.x[i] - this.px[i]) * 0.995, vy = (this.y[i] - this.py[i]) * 0.995;
        this.px[i] = this.x[i]; this.py[i] = this.y[i];
        this.x[i] += vx; this.y[i] += vy + gpx * h * h;
      }
      if (k > 0) for (let i = 0; i < N; i++) {
        const kk = i === LFO || i === RFO ? kFeet : k, a = 1 - Math.exp(-kk * h);
        this.x[i] += (tx[i] - this.x[i]) * a; this.y[i] += (ty[i] - this.y[i]) * a;
        const damp = a * 0.6; this.px[i] += (this.x[i] - this.px[i]) * damp; this.py[i] += (this.y[i] - this.py[i]) * damp;
      }
      for (let it = 0; it < 6; it++) {
        STICKS.forEach(([a, b, kind], si) => {
          const dx = this.x[b] - this.x[a], dy = this.y[b] - this.y[a], d = Math.hypot(dx, dy) || 0.001, L = this.rest[si];
          if (kind === 1 && d >= L * 0.6) return;
          const target = kind === 1 ? L * 0.6 : L, stiff = kind === 2 ? 0.15 : 0.5, diff = (d - target) / d * stiff;
          this.x[a] += dx * diff; this.y[a] += dy * diff; this.x[b] -= dx * diff; this.y[b] -= dy * diff;
        });
        for (let i = 0; i < N; i++) {
          const r = RADIUS[i] * this.Hp;
          if (this.y[i] > this.floor - r * 0.4) {
            const vy = this.y[i] - this.py[i];
            if (this.state === 'down' && !this.landed && (i === CHEST || i === HEAD) && vy > this.Hp * 0.012) { this.landed = true; this.events.push('thud'); }
            this.y[i] = this.floor - r * 0.4; this.py[i] = this.y[i] + vy * 0.2; this.px[i] = this.x[i] - (this.x[i] - this.px[i]) * (this.slip > 0 ? 0.97 : this.state === 'down' && (i === LFO || i === RFO) ? 0.1 : 0.6);
          }
          if (this.x[i] < r) { this.x[i] = r; this.px[i] = r; } else if (this.x[i] > this.W - r) { this.x[i] = this.W - r; this.px[i] = this.x[i]; }
        }
      }
    }

    // the face
    const f = this.face, bl = this.blinkT < 0.14 ? Math.sin(this.blinkT / 0.14 * Math.PI) : 0;
    const lx = this.look.t > 0 ? this.look.x : Math.sin(this.clock * 0.5) * 0.3, ly = this.look.t > 0 ? this.look.y : Math.sin(this.clock * 0.37) * 0.15;
    f.lookX += (lx - f.lookX) * Math.min(1, dt * 10); f.lookY += (ly - f.lookY) * Math.min(1, dt * 10);
    f.blink = this.state === 'down' && this.stateT > 0.6 ? 0.85 : bl;
    f.pain = this.pain; f.dizzy = this.dizzy; f.squint = Math.max(this.guard * 0.7, this.pain * 0.5);
    f.brow = this.pain > 0.2 || this.guard > 0.3 ? -0.8 : 0; f.clock = this.clock; f.yaw = clamp(f.lookX * 0.35, -1, 1); f.happy = 0;
  }

  draw(c: SkCanvas, talk: number) {
    const { x, y, Hp } = this, b = this.boss, o = b.outfit;
    const trousers = o.hoodie ? '#3A4A6B' : '#2B2F3A', shoe = '#1E2233', jacket = o.jacket;
    // shadow
    const minX = Math.min(...Array.from(x)), maxX = Math.max(...Array.from(x));
    ellipse(c, (minX + maxX) / 2, this.floor + 2, (maxX - minX) / 2 + Hp * 0.05, Hp * 0.025, fill('#2A1A10', 0.22));
    const limb = (a: number, bb: number, w: number, col: string) => c.drawLine(x[a], y[a], x[bb], y[bb], stroke(col, w * Hp));
    // legs
    for (const [hip, kn, fo] of [[LHIP, LKN, LFO], [RHIP, RKN, RFO]]) {
      limb(hip, kn, 0.085, trousers); limb(kn, fo, 0.075, trousers);
      c.save(); c.translate(x[fo], y[fo]); rotate(c, Math.atan2(y[fo] - y[kn], x[fo] - x[kn]) - Math.PI / 2);
      ellipse(c, (fo === LFO ? -1 : 1) * Hp * 0.02, Hp * 0.01, Hp * 0.055, Hp * 0.028, fill(shoe)); c.restore();
    }
    // arms behind the torso when hands are low
    const sleeve = (sh: number, el: number, ha: number) => {
      limb(sh, el, 0.07, jacket);
      const wx = x[el] + (x[ha] - x[el]) * 0.8, wy = y[el] + (y[ha] - y[el]) * 0.8;
      c.drawLine(x[el], y[el], wx, wy, stroke(jacket, 0.062 * Hp));
      c.drawCircle(x[ha], y[ha], Hp * 0.032, fill(b.skin));
    };
    const handsUp = this.guard > 0.4;
    if (!handsUp) { sleeve(LSH, LEL, LHA); sleeve(RSH, REL, RHA); }
    // torso
    const tp = path();
    const e = Hp * 0.025, cx = (x[LHIP] + x[RHIP]) / 2, cy = (y[LHIP] + y[RHIP]) / 2;
    tp.moveTo(x[LSH] - e * 0.6, y[LSH]); tp.quadTo(x[NECK], y[NECK] - e * 0.5, x[RSH] + e * 0.6, y[RSH]);
    tp.quadTo(x[CHEST] + (x[RSH] - x[NECK]) * 1.05, y[CHEST], x[RHIP] + e * 0.8, y[RHIP] + e);
    tp.quadTo(cx, cy + e * 1.6, x[LHIP] - e * 0.8, y[LHIP] + e);
    tp.quadTo(x[CHEST] - (x[NECK] - x[LSH]) * 1.05, y[CHEST], x[LSH] - e * 0.6, y[LSH]); tp.close();
    c.drawPath(tp.build(), fill(jacket));
    // shirt, tie, pearls, bow, hoodie strings: drawn along the spine
    const ang = Math.atan2(y[PELVIS] - y[NECK], x[PELVIS] - x[NECK]) - Math.PI / 2, s = Hp / 300;
    c.save(); c.translate(x[NECK], y[NECK]); rotate(c, ang); c.scale(s, s);
    if (o.hoodie) {
      ellipse(c, 0, 4, 34, 12, fill('#00000033'));
      c.drawLine(-12, 6, -14, 58, stroke('#EDEDED', 3)); c.drawLine(12, 6, 14, 58, stroke('#EDEDED', 3));
    } else {
      const v = path(); v.moveTo(-20, 0); v.lineTo(20, 0); v.lineTo(0, 52); v.close(); c.drawPath(v.build(), fill(o.shirt ?? '#FFFFFF'));
      if (o.tie) { const t = path(); t.moveTo(-6, 2); t.lineTo(6, 2); t.lineTo(4, 10); t.lineTo(8, 52); t.lineTo(0, 60); t.lineTo(-8, 52); t.lineTo(-4, 10); t.close(); c.drawPath(t.build(), fill(o.tie)); }
      if (o.bow) { for (const k2 of [-1, 1]) { const bw = path(); bw.moveTo(0, 4); bw.lineTo(k2 * 14, -3); bw.lineTo(k2 * 14, 11); bw.close(); c.drawPath(bw.build(), fill(o.bow)); } }
      if (o.pearls) for (let k2 = -4; k2 <= 4; k2++) { const a = k2 / 4; c.drawCircle(a * 18, (1 - a * a) * 16, 3, fill('#FBF6EE')); }
    }
    c.restore();
    if (handsUp) { sleeve(LSH, LEL, LHA); sleeve(RSH, REL, RHA); }
    // head: the same cartoon face as Beat the boss
    const hs = (Hp * 0.2) / (b.face.rx * 2), ha = Math.atan2(y[HEAD] - y[NECK], x[HEAD] - x[NECK]) + Math.PI / 2;
    this.face.talk = talk;
    c.save(); c.translate(x[HEAD], y[HEAD]); rotate(c, ha); c.scale(hs, hs); c.translate(-PIVOT.x, -(b.face.y));
    // only the face and hair: skip the long neck of the portrait rig
    c.save(); c.clipRect(Skia.XYWHRect(-200, -200, 912, b.face.y + b.face.ry + 210), ClipOp.Intersect, true);
    drawHead(c, b, this.face);
    c.restore();
    c.restore();
    if (this.dizzy > 0) for (let k2 = 0; k2 < 3; k2++) {
      const a = this.clock * 3 + k2 * 2.09, R = Hp * 0.1;
      star(c, x[HEAD] + Math.cos(a) * R, y[HEAD] - Hp * 0.12 + Math.sin(a) * R * 0.3, Hp * 0.022, '#FFD23F', Math.min(1, this.dizzy));
    }
  }
}

function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1, t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
const smooth = (u: number) => u * u * (3 - 2 * u);

export const TARGETS = BOSSES;
