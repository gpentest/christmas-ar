import * as THREE from 'three';
import { mats } from '../three/Materials.js';
import { StrandField } from '../three/Strands.js';
import { Spring, rng, fbm, noise2, smoothstep, clamp } from '../util/math.js';

// Lignes centrales du bonnet : forme normale et forme « grincheuse » (cassée, retombante).
const NORMAL = [[0, 0, 0], [0, .24, -.01], [.02, .47, -.03], [.12, .70, -.05], [.33, .83, -.05], [.55, .74, 0], [.68, .52, .06]];
const GRUMPY = [[0, 0, 0], [-.03, .20, 0], [-.07, .40, -.03], [.06, .57, -.10], [.34, .50, -.06], [.55, .22, .10], [.63, -.12, .20]];
const RADIUS = [[0, 1], [.12, .985], [.3, .86], [.5, .62], [.68, .40], [.85, .21], [1, .07]];
const RX = .555, RZ = .635, RINGS = 60, SEG = 84;
const radiusAt = t => { for (let i = 1; i < RADIUS.length; i++) if (t <= RADIUS[i][0]) { const [a, ra] = RADIUS[i - 1], [b, rb] = RADIUS[i]; return ra + (rb - ra) * (t - a) / (b - a); } return .07; };

/** Surface de révolution le long d'une courbe, avec plis et fronces. sx/sz = balancement de la pointe. */
function surface(line, fold, sx = 0, sz = 0) {
  const pts = line.map(([x, y, z]) => { const k = smoothstep(.25, 1, y / .8 + x * .6); return new THREE.Vector3(x + sx * k, y - Math.abs(sx) * .12 * k, z + sz * k); });
  const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), pos = new Float32Array((RINGS + 1) * (SEG + 1) * 3);
  const X = new THREE.Vector3(1, 0, 0), T = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), T2 = new THREE.Vector3(), Z = new THREE.Vector3(), q = new THREE.Quaternion();
  let tip = null;
  for (let i = 0, v = 0; i <= RINGS; i++) {
    const t = i / RINGS; c.getPointAt(t, P); c.getTangentAt(t, T2); q.setFromUnitVectors(T, T2); X.applyQuaternion(q).normalize(); T.copy(T2); Z.crossVectors(X, T).normalize();
    const r = radiusAt(t), gather = Math.exp(-t * 9) * .012;
    for (let j = 0; j <= SEG; j++, v++) {
      const a = j / SEG * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), jn = (j % SEG) / SEG;
      const wr = (fbm(3 + ca * 1.6 + t * 5, 7 + sa * 1.6 + t * 2.4, 3) - .45) * fold * smoothstep(0, .2, t) * (1 - t * .5)
        + Math.sin(t * 34 + ca * 2.2 + noise2(ca * 2 + 5, sa * 2 + 5) * 4) * .013 * smoothstep(.28, .5, t) * smoothstep(1, .75, t) * (fold / .1)
        + Math.sin(jn * Math.PI * 2 * 22) * gather;
      const rx = (r * (RX + (RX * .95 - RX) * t) + wr), rz = (r * (RZ + (RX * .9 - RZ) * smoothstep(0, .6, t)) + wr);
      pos[v * 3] = P.x + X.x * ca * rx + Z.x * sa * rz; pos[v * 3 + 1] = P.y + X.y * ca * rx + Z.y * sa * rz; pos[v * 3 + 2] = P.z + X.z * ca * rx + Z.z * sa * rz;
    }
    if (i === RINGS) tip = { p: P.clone(), t: T.clone() };
  }
  return { pos, tip };
}
function normalsOf(pos, index) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals(); const n = g.attributes.normal.array; for (let i = 0; i <= RINGS; i++) { const a = i * (SEG + 1) * 3, b = a + SEG * 3; for (let k = 0; k < 3; k++) n[a + k] = n[b + k] = (n[a + k] + n[b + k]) / 2; } return n; }

/** Bonnet de Noël original, modélisé en code : feutre PBR, fourrure en mèches, pompon, pointe animée. */
export class Hat extends THREE.Group {
  constructor(fade, { color = 0x9c0b16, holly = false } = {}) {
    super(); this.fade = fade;
    this.position.set(0, .435, -.30); this.rotation.x = -.15; this.base = this.position.clone();
    const index = []; for (let i = 0; i < RINGS; i++) for (let j = 0; j < SEG; j++) { const a = i * (SEG + 1) + j, b = a + SEG + 1; index.push(a, a + 1, b, b, a + 1, b + 1); }
    const base = surface(NORMAL, .1), shapes = [surface(GRUMPY, .17), surface(NORMAL, .1, .25, 0), surface(NORMAL, .1, 0, .25)];
    const g = new THREE.BufferGeometry(), uv = new Float32Array((RINGS + 1) * (SEG + 1) * 2); for (let i = 0, v = 0; i <= RINGS; i++) for (let j = 0; j <= SEG; j++, v++) { uv[v * 2] = j / SEG; uv[v * 2 + 1] = i / RINGS; }
    g.setIndex(index); g.setAttribute('position', new THREE.BufferAttribute(base.pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    const n0 = normalsOf(base.pos, index); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n0), 3));
    g.morphTargetsRelative = true;
    g.morphAttributes.position = shapes.map(s => new THREE.BufferAttribute(s.pos.map((v, i) => v - base.pos[i]), 3));
    g.morphAttributes.normal = shapes.map(s => new THREE.BufferAttribute(normalsOf(s.pos, index).map((v, i) => v - n0[i]), 3));
    this.cloth = new THREE.Mesh(g, mats.cloth(color, fade)); this.cloth.castShadow = true; this.cloth.receiveShadow = true; this.cloth.frustumCulled = false;
    this.tips = [base.tip.p, ...shapes.map(s => s.tip.p.clone().sub(base.tip.p))];
    this.body = new THREE.Group(); this.body.add(this.cloth); this.add(this.body);

    // Bord en fourrure : âme pleine + mèches
    const R = rng(11), TUBE = .074, core = new THREE.TorusGeometry(1, 1, 14, 64), cp = core.attributes.position;
    const ring = (a, b) => { const w = 1 + .07 * Math.sin(a * 5) + .05 * Math.sin(a * 11 + 1), r = TUBE * w; return [Math.cos(a) * (RX + .012 + Math.cos(b) * r), .015 + Math.sin(b) * r * 1.22, Math.sin(a) * (RZ + .012 + Math.cos(b) * r)]; };
    for (let i = 0, v = 0; i <= 14; i++) for (let j = 0; j <= 64; j++, v++) cp.setXYZ(v, ...ring(j / 64 * Math.PI * 2, i / 14 * Math.PI * 2)); core.computeVertexNormals();
    this.brim = new THREE.Mesh(core, mats.matte(0xcdc7be, fade)); this.brim.castShadow = true; this.brim.material.side = THREE.DoubleSide;
    const fur = [];
    for (let i = 0; i < 9500; i++) {
      const a = R() * Math.PI * 2, b = R() * Math.PI * 2; if (Math.cos(b) < -.55) continue;
      const p = ring(a, b), n = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)], cl = noise2(a * 9, b * 3) * 6.28;
      fur.push(tuft(p, n, .058 + R() * .05, [Math.cos(cl) * .75 + (R() - .5) * .9, -.42 + Math.sin(cl) * .6, (R() - .5) * .7], .0052 + R() * .0035, R()));
    }
    this.brimFur = new StrandField(fur, { root: 0xd0cac0, ao: .55, spec: .05, alt: 0xb7bda0, alt2: 0x9aa08c });
    // Pompon
    this.pom = new THREE.Group(); const pc = new THREE.Mesh(new THREE.SphereGeometry(.1, 24, 16), mats.matte(0xcdc7be, fade)); pc.castShadow = true;
    const pf = []; for (let i = 0; i < 4200; i++) { const z = R() * 2 - 1, a = R() * 6.283, s = Math.sqrt(1 - z * z), n = [s * Math.cos(a), z, s * Math.sin(a)]; pf.push(tuft(n.map(v => v * .085), n, .062 + R() * .035, [(R() - .5) * .5, -.12 + (R() - .5) * .5, (R() - .5) * .5], .005 + R() * .0035, R())); }
    this.pomFur = new StrandField(pf, { root: 0xc8c2b8, ao: .5, spec: .05, alt: 0xb7bda0, alt2: 0x9aa08c }); this.pom.add(pc, this.pomFur);
    this.body.add(this.brim, this.brimFur, this.pom);
    this.holly = new Holly(fade); this.holly.position.set(-.33, .075, .735); this.holly.rotation.set(-.15, -.42, .15); this.holly.visible = holly; this.body.add(this.holly);
    this.sx = new Spring(52, 5, 1.4); this.sz = new Spring(52, 5, 1.2); this.fields = [this.brimFur, this.pomFur];
  }
  update(dt, pose, g) {
    const v = pose.angular, l = pose.linear, e = pose.euler;
    const sx = this.sx.step(v.z * 11 - v.y * 5 - l.x * 12 - Math.sin(e.z) * 14, dt), sz = this.sz.step(-v.x * 9 + l.y * 3, dt), m = this.cloth.morphTargetInfluences, h = 1 - g * .75;
    m[0] = g; m[1] = sx * h; m[2] = sz * h;
    const [b, t0, t1, t2] = this.tips, p = this.pom.position; p.copy(b).addScaledVector(t0, m[0]).addScaledVector(t1, m[1]).addScaledVector(t2, m[2]); p.y -= .05; p.x += .02;
    this.body.scale.setScalar(1 + .05 * g); this.body.rotation.z = -.10 * g; this.body.rotation.x = .07 * g; this.body.position.y = -.035 * g;
    for (const f of this.fields) { f.u.uFade.value = this.fade.value; f.u.uMess.value = g * .28; f.u.uGrinch.value = g * .45; }
    this.pomFur.u.uSway.value.set(-sx * .25, 0, -sz * .25);
  }
  setDensity(d) { for (const f of this.fields) f.setDensity(d); }
}

/** Petite mèche courbe. */
export function tuft(p, n, len, bend, width, tint, m = 5) {
  const pts = []; let [x, y, z] = p, d = [...n]; const s = len / (m - 1);
  for (let k = 0; k < m; k++) { pts.push(x, y, z); const t = (k + 1) / m; const e = n.map((v, i) => v + bend[i] * (.55 + t * 1.7)), l = Math.hypot(...e) || 1; d = e.map(v => v / l); x += d[0] * s; y += d[1] * s; z += d[2] * s; }
  return { pts, n, width, len, tint };
}

/** Branche de houx : feuilles piquantes bombées et baies vernies. */
export class Holly extends THREE.Group {
  constructor(fade, s = 1) {
    super(); const sh = new THREE.Shape(), L = .21, pts = []; sh.moveTo(0, 0);
    const N = 4; for (let i = 0; i < N; i++) { const y0 = i / N, y1 = (i + 1) / N, w = t => Math.sin(Math.PI * Math.min(1, t * .95 + .05)) * .062; pts.push([w(y0 + .5 / N) * .62, (y0 + .45 / N) * L], [w(y1 - .05) * 1.18 + .006, (y1 - .02) * L]); }
    let py = 0, px = 0; for (const [x, y] of pts) { sh.quadraticCurveTo((px + x) / 2 - .012, (py + y) / 2, x, y); px = x; py = y; } sh.lineTo(0, L * 1.1);
    for (const [x, y] of [...pts].reverse()) { sh.quadraticCurveTo(-((px + x) / 2 - .012), (py + y) / 2, -x, y); px = x; py = y; } sh.lineTo(0, 0);
    const g = new THREE.ExtrudeGeometry(sh, { depth: .004, bevelEnabled: true, bevelSize: .003, bevelThickness: .003, bevelSegments: 2, curveSegments: 8 }), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, p.getZ(i) + Math.abs(x) * .42 + Math.sin(y / L * 3) * .028 - Math.exp(-(x * x) / .00001) * .003); } g.computeVertexNormals();
    const leaf = mats.gloss(0x0c5a2a, fade, .34), leaf2 = mats.gloss(0x15713a, fade, .34), berry = mats.gloss(0xc8102e, fade, .12);
    [[1.15, 0, 0, leaf], [-1.35, 0, .01, leaf2], [-.15, -.02, -.012, leaf]].forEach(([r, x, z, m], i) => { const l = new THREE.Mesh(g, m); l.rotation.set(-.1, i ? .25 : -.25, r); l.position.set(x, 0, z); l.scale.setScalar(i === 2 ? .85 : 1); l.castShadow = true; this.add(l); });
    const b = new THREE.SphereGeometry(.031, 20, 14); for (const [x, y, z] of [[0, .012, .035], [.042, -.018, .03], [-.03, -.032, .034]]) { const m = new THREE.Mesh(b, berry); m.position.set(x, y, z); this.add(m); }
    this.scale.setScalar(s);
  }
}
