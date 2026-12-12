import * as THREE from 'three';
import { StrandField, curve } from '../three/Strands.js';
import { mats } from '../three/Materials.js';
import { rng, smoothstep, lerp, Spring } from '../util/math.js';

export const HAIR_COLORS = {
  argent: ['Argent', 0x9a938c, 0xfdf8f0], blond: ['Blond', 0x8a5f2a, 0xf0cf8e], roux: ['Roux', 0x5e1f0c, 0xd0642a], brun: ['Brun', 0x1e100a, 0x6a4128],
};

/** Boucles anglaises : chaque boucle est une hélice qui se resserre, remplie de mèches fines. */
export function makeHair() {
  const R = rng(33), list = [], M = 34;
  const lock = (path, rad, turns, n, width, dirSign) => {
    const c = curve(path), ph0 = R() * 6.28, L = path.reduce((s, p, i) => i ? s + Math.hypot(...p.map((v, k) => v - path[i - 1][k])) : 0, 0), tint = R();
    for (let i = 0; i < n; i++) {
      const core = i < 3, ox = (R() - .5) * 2, oy = (R() - .5) * 2, w = core ? .030 : width * (.7 + R() * .6), pts = [], cut = .9 + R() * .12, da = (R() - .5) * .95;
      for (let k = 0; k < M; k++) {
        const t = k / (M - 1) * cut, p = c(t), e = smoothstep(.12, .5, t), a = ph0 + dirSign * t * turns * 6.283 + da, r = core ? rad * .35 * e : rad * e * (1 - .35 * smoothstep(.8, 1, t)) * (1 + oy * .12);
        pts.push(p[0] + Math.cos(a) * r + ox * .022 * (1 - e * .45), p[1] + oy * .02 * (1 - e * .3) + Math.sin(a * 2) * .004, p[2] + Math.sin(a) * r + oy * .018);
      }
      const q = path[1], l = Math.hypot(q[0], q[2] + .3) || 1;
      list.push({ pts, n: [q[0] / l, .1, (q[2] + .3) / l], width: w, len: L, tint: core ? 0 : tint * .55 + R() * .45 });
    }
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i < 19; i++) { // côtés, de la tempe vers la nuque, sur deux épaisseurs
      const u = i / 18, layer = i % 2, a = lerp(.30, 2.55, u), cx = Math.sin(a), cz = Math.cos(a), out = .05 + layer * .055 + R() * .03, len = (u < .1 ? .78 : 1.0) + R() * .28;
      const rx = .50 + out, rz = .56 + out, bx = s * cx * rx, bz = -.34 + cz * rz * .78, sx = Math.max(.47 + out, Math.abs(bx));
      const y0 = .47 - u * .12;
      lock([[s * cx * .47, y0, -.34 + cz * .55], [s * sx, y0 - .22, bz], [s * (sx + .055), y0 - len * .45, bz + .03], [s * (sx + .02), y0 - len * .75, bz + .05], [s * (sx - .05), y0 - len, bz + .07]], .050 + R() * .016, 3.2 + R() * 1.2, 46, .0062, s);
    }
    for (let i = 0; i < 7; i++) { // mèches de front ramenées sur le côté
      const u = i / 6, x0 = s * (.02 + u * .22);
      lock([[x0, .56, .27 - u * .04], [s * (.20 + u * .13), .475 - u * .035, .292 - u * .05], [s * (.39 + u * .05), .34 - u * .05, .16 - u * .03], [s * .515, .13 - u * .06, -.02], [s * (.545 + u * .02), -.12 - u * .12, -.03], [s * .535, -.30 - u * .2, .0]], .026 + u * .01, 2.1, 40, .0056, s);
    }
  }
  const f = new StrandField(list, { root: 0x9a938c, tip: 0xfdf8f0, ao: .55, spec: .30, alt: 0x567f28, alt2: 0x777d6b });
  f.sx = new Spring(38, 5, .35); f.sz = new Spring(38, 5, .3); return f;
}
/** Cils longs, attachés aux paupières suivies (ils clignent avec l'utilisateur). */
export function makeLashes(face, pose) {
  const R = rng(3), list = [], lids = [[[33, 246, 161, 160, 159, 158, 157, 173], -1], [[263, 466, 388, 387, 386, 385, 384, 398], 1]];
  for (const [ids, s] of lids) for (let i = 0; i < 46; i++) {
    const u = (i + R() * .6) / 46 * (ids.length - 1.01), k = Math.floor(u), f = u - k, A = face.point(ids[k]), B = face.point(ids[k + 1]), p = A.map((v, c) => lerp(v, B[c], f)), o = 1 - u / 7, len = lerp(.042, .085, o) * (.8 + R() * .3);
    const pts = []; for (let j = 0; j < 6; j++) { const t = j / 5; pts.push(p[0] + s * (o - .35) * len * t * 1.05, p[1] + len * (t * t * .95 - t * .08), p[2] + .012 + len * .75 * Math.sin(t * 1.9)); }
    list.push({ pts, n: [0, .3, 1], bind: [ids[k], ids[k + 1], ids[k], 1 - f, f, 0], len, width: .0048, tint: .5 });
  }
  return new StrandField(list, { delta: pose.delta, root: 0x060403, tip: 0x140c0a, ao: 1, spec: .05, alt: 0x0a0d05, alt2: 0x0a0d05 });
}
/** Boucles d'oreilles : boule de Noël suspendue, animée par un ressort. */
export class Earrings extends THREE.Group {
  constructor(fade) {
    super(); const gold = mats.gold(fade), red = mats.gloss(0xb30d22, fade, .1); red.metalness = .35; this.p = [];
    for (const s of [-1, 1]) {
      const g = new THREE.Group(); g.position.set(s * .535, -.10, -.14);
      const hook = new THREE.Mesh(new THREE.TorusGeometry(.022, .0045, 8, 24), gold); hook.position.y = -.015; hook.rotation.y = .5;
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.017, .02, .022, 16), gold); cap.position.y = -.048;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(.052, 28, 20), red); ball.position.y = -.105; const band = new THREE.Mesh(new THREE.TorusGeometry(.0525, .0045, 8, 36), gold); band.rotation.x = Math.PI / 2; band.position.y = -.105;
      ball.castShadow = true; g.add(hook, cap, ball, band); this.add(g); this.p.push(g);
    }
    this.sp = new Spring(85, 3.2, .9);
  }
  update(dt, pose) { const a = this.sp.step(pose.angular.z * -16 + pose.linear.x * -16, dt) - pose.euler.z; for (const g of this.p) { g.rotation.z = a; g.rotation.x = -pose.euler.x * .8; } }
}
