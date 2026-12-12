import * as THREE from 'three';
import { StrandField } from '../three/Strands.js';
import { mats } from '../three/Materials.js';
import { BROW_L, BROW_R } from '../three/CanonicalFace.js';
import { rng, smoothstep, noise2, lerp, clamp } from '../util/math.js';

const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };

/** Fait pousser une mèche : direction initiale → direction d'écoulement, avec ondulation. */
function grow(p, n, flow, len, m, { lift = .8, wave = .12, freq = 9, phase = 0, curl = null } = {}) {
  const pts = [], q = [...p], s = len / (m - 1), d0 = norm(n.map((v, i) => v * lift + flow(p, 0)[i] * .7)); let d = d0;
  for (let k = 0; k < m; k++) {
    pts.push(...q); const t = k / (m - 1), f = norm(flow(q, t)), b = smoothstep(0, .45, t), w = Math.sin(phase + t * freq) * wave * smoothstep(0, .3, t);
    d = norm([lerp(d0[0], f[0], b) + w, lerp(d0[1], f[1], b) + (curl ? curl * t * t : 0), lerp(d0[2], f[2], b) + Math.cos(phase * 1.3 + t * freq) * wave * .6]);
    for (let c = 0; c < 3; c++) q[c] += d[c] * s;
  }
  return pts;
}
/** Regroupe les poils autour de mèches-guides : c'est ce qui donne des boucles lisibles au lieu d'un nuage. */
function clump(strands, guides, power = .72, sides = false) {
  const m = strands[0].pts.length / 3;
  for (const s of strands) {
    let best = guides[0], bd = 1e9; const a = s.pts;
    for (const g of guides) { const d = (a[0] - g.pts[0]) ** 2 + (a[1] - g.pts[1]) ** 2 + (a[2] - g.pts[2]) ** 2 + (sides && a[0] * g.pts[0] < 0 ? 1 : 0); if (d < bd) { bd = d; best = g; } }
    const g = best.pts, off = [a[0] - g[0], a[1] - g[1], a[2] - g[2]];
    for (let k = 1; k < m; k++) { const t = k / (m - 1), w = power * smoothstep(0, .7, t), sp = 1 - .55 * t; for (let c = 0; c < 3; c++) a[k * 3 + c] = lerp(a[k * 3 + c], g[k * 3 + c] + off[c] * sp, w); }
    s.tint = clamp(s.tint * .5 + best.tint * .5);
  }
  return strands;
}

export function makeBeard(face, pose) {
  const R = rng(21), pick = face.sampler(R), M = 10;
  // Bord supérieur de la barbe en fonction de |x| (pattes, joues, sous la lèvre)
  const top = ax => ax > .44 ? lerp(-.02, .12, (ax - .44) / .06) : ax > .3 ? lerp(-.185, -.02, (ax - .3) / .14) : ax > .185 ? lerp(-.245, -.185, (ax - .185) / .115) : ax > .12 ? lerp(-.385, -.245, (ax - .12) / .065) : -.392;
  const length = p => lerp(.17, .60, smoothstep(.08, -.6, p[1])) * lerp(1, .74, smoothstep(0, .45, Math.abs(p[0])));
  const flow = (p, t) => [-p[0] * (.35 + t * .75), -1, .16 - t * .22];
  const one = (src, k, i) => {
    const { p, n, bind } = src, ph = noise2(p[0] * 7 + 20, p[1] * 7 + 20) * 9;
    const len = length(p) * (.72 + R() * .5) * k;
    return { pts: grow(p, n, flow, len, M, { phase: ph, wave: .34, freq: 8 + noise2(p[0] * 4, p[1] * 4) * 5, lift: 1.05 }), n, bind, len, width: .0040 + R() * .0036, tint: R() };
  };
  const surf = () => { for (;;) { const s = pick(), y = top(Math.abs(s.p[0])) + (noise2(s.p[0] * 30, s.p[1] * 30) - .5) * .03; if (s.p[1] < y) return s; } };
  const under = () => { // dessous du menton, absent du maillage MediaPipe : prolongé vers le cou
    const s = (() => { for (;;) { const q = pick(); if (q.p[1] < -.36 + Math.abs(q.p[0]) * .35 && q.p[1] < top(Math.abs(q.p[0]))) return q; } })();
    const k = R(); return { p: [s.p[0] * (1 - k * .2), s.p[1] - .02 + k * .05, lerp(s.p[2], -.16, k)], n: norm([s.n[0] * .5, -.8, .25]), bind: s.bind };
  };
  const guides = [], list = [];
  for (let i = 0; i < 360; i++) guides.push(one(i % 4 ? surf() : under(), 1.05));
  for (let i = 0; i < 9000; i++) list.push(one(i % 4 ? surf() : under(), 1));
  return new StrandField(clump(list, guides), { delta: pose.delta, root: 0xcfc8be, tip: 0xfffefb, ao: .50, spec: .10, alt: 0x7d9a45, alt2: 0x9a9f8c });
}
export function makeMoustache(face, pose) {
  const R = rng(5), pick = face.sampler(R), M = 10;
  const lip = ax => lerp(-.214, -.275, smoothstep(.02, .17, ax));
  const flow = (p, t) => { const s = Math.sign(p[0]) || 1; return [s * (1 - t * .45), -.50 - .75 * t + t * t * 1.55, .20 - t * .85]; };
  const surf = () => { for (;;) { const s = pick(), ax = Math.abs(s.p[0]); if (ax < .20 && ax > .010 && s.p[1] > lip(ax) + .004 && s.p[1] < -.142 - ax * .28 && s.p[2] > .25) return s; } };
  const one = k => { const s = surf(), ax = Math.abs(s.p[0]), len = lerp(.39, .17, ax / .2) * (.6 + R() * .55) * k; return { pts: grow(s.p, s.n, flow, len, M, { lift: 1.25, wave: .14, freq: 6, phase: noise2(s.p[0] * 12 + 9, s.p[1] * 12) * 7 }), n: s.n, bind: s.bind, len, width: .0048 + R() * .0035, tint: R() * .6 + .4 }; };
  const guides = Array.from({ length: 46 }, () => one(1.05)), list = Array.from({ length: 2000 }, () => one(1));
  return new StrandField(clump(list, guides, .6, true), { delta: pose.delta, root: 0xd2cbc1, tip: 0xffffff, ao: .52, spec: .12, alt: 0x86a24e, alt2: 0x9a9f8c });
}
export function makeBrows(face, pose) {
  const R = rng(9), list = [];
  for (const [brow, s] of [[BROW_R, -1], [BROW_L, 1]]) for (let i = 0; i < 520; i++) {
    const u = R() * 3.999, k = Math.floor(u), f = u - k, v = R(), at = j => { const A = face.point(brow[j][0]), B = face.point(brow[j][1]); return A.map((x, c) => lerp(x, B[c], v * .9 - .05)); };
    const a = at(k), b = at(k + 1), p = a.map((x, c) => lerp(x, b[c], f)), id = face.nearest(p), n = [...face.nrm.slice(id * 3, id * 3 + 3)], o = 1 - u / 4; // o = 1 côté extérieur
    const len = .085 + R() * .06, flow = (_, t) => [s * (.55 + o * .5), lerp(.45, -.15, o) - t * .35, .35 - t * .3];
    list.push({ pts: grow(p, n, flow, len, 6, { lift: .9, wave: .1, phase: R() * 6 }), n, bind: [id, id, id, 1, 0, 0], len, width: .0045 + R() * .003, tint: R() });
  }
  return new StrandField(list, { delta: pose.delta, frown: true, root: 0xa39c93, ao: .5, spec: .1, alt: 0x44631d, alt2: 0x59604a });
}

/** Lunettes rondes dorées (modèle original en code). */
export class Glasses extends THREE.Group {
  constructor(fade) {
    super(); const gold = mats.gold(fade), lens = mats.lens(fade), r = .148, X = .192, tube = (pts, rad, n = 32) => { const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), n, rad, 10), gold); this.add(m); };
    this.lenses = [];
    for (const s of [-1, 1]) {
      const eye = new THREE.Group(); eye.position.set(s * X, 0, 0); eye.rotation.y = s * .10;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(r, .0095, 14, 72), gold); rim.scale.y = .93;
      const g = new THREE.SphereGeometry(.42, 40, 10, 0, Math.PI * 2, 0, Math.asin(r / .42)); g.rotateX(Math.PI / 2); g.translate(0, 0, -.395); // verre légèrement bombé
      const l = new THREE.Mesh(g, lens); l.scale.y = .93; l.renderOrder = 5; eye.add(rim, l); this.add(eye);
      tube([[s * (X + r - .004), .035, -.012], [s * (X + r + .035), .042, -.025], [s * .425, .04, -.10], [s * .497, .03, -.34], [s * .515, .02, -.50], [s * .505, -.06, -.60]], .0075, 40);
      const hinge = new THREE.Mesh(new THREE.SphereGeometry(.0125, 12, 10), gold); hinge.position.set(s * (X + r + .03), .042, -.022); this.add(hinge);
      tube([[s * .055, .0, -.005], [s * .062, -.03, -.03], [s * .066, -.055, -.045]], .004, 12);
      const pad = new THREE.Mesh(new THREE.SphereGeometry(.014, 14, 10), mats.gloss(0xfff4e6, fade)); pad.scale.set(.5, 1.2, .8); pad.position.set(s * .066, -.055, -.045); this.add(pad);
    }
    tube([[-X + r - .004, .03, 0], [-.025, .058, .008], [.025, .058, .008], [X - r + .004, .03, 0]], .0085, 24);
    this.position.set(0, .142, .412);
  }
}
