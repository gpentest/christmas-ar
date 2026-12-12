// Visage « canonique » de MediaPipe (468 points, licence Apache 2.0).
// Unité : 1 = largeur du visage (distance entre les points 234 et 454). +x = droite de l'image, +z = vers la caméra.
export class CanonicalFace {
  static async load(url) {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`Visage canonique introuvable (${r.status})`);
    return new CanonicalFace(await r.text());
  }
  constructor(obj) {
    const v = [], vt = [], f = [];
    for (const line of obj.split('\n')) {
      const p = line.trim().split(/\s+/);
      if (p[0] === 'v') v.push(p.slice(1, 4).map(Number));
      else if (p[0] === 'vt') vt.push(p.slice(1, 3).map(Number));
      else if (p[0] === 'f') f.push(p.slice(1, 4).map(s => s.split('/').map(n => n - 1)));
    }
    this.count = v.length;
    this.cmPerUnit = v[454][0] - v[234][0];
    this.pos = new Float32Array(v.flat().map(x => x / this.cmPerUnit));
    this.uv = new Float32Array(this.count * 2);
    this.index = new Uint16Array(f.length * 3);
    f.forEach((tri, i) => tri.forEach(([vi, ti], k) => {
      this.index[i * 3 + k] = vi;
      this.uv[vi * 2] = vt[ti][0]; this.uv[vi * 2 + 1] = vt[ti][1];
    }));
    this.nrm = CanonicalFace.normals(this.pos, this.index);
  }
  static normals(pos, index) {
    const n = new Float32Array(pos.length);
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
      const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
      const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; }
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1;
      n[i] /= l; n[i + 1] /= l; n[i + 2] /= l;
    }
    return n;
  }
  point(i) { return [this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]]; }
  /** Tire un point au hasard (uniforme en surface) : { p, n, bind:[i0,i1,i2,w0,w1,w2] } */
  sampler(rand) {
    const { pos, index, nrm } = this, cum = []; let total = 0;
    for (let i = 0; i < index.length; i += 3) {
      const A = this.point(index[i]), B = this.point(index[i + 1]), C = this.point(index[i + 2]);
      const u = B.map((x, k) => x - A[k]), w = C.map((x, k) => x - A[k]);
      total += Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]);
      cum.push(total);
    }
    return () => {
      const r = rand() * total; let lo = 0, hi = cum.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; cum[m] < r ? lo = m + 1 : hi = m; }
      let a = rand(), b = rand(); if (a + b > 1) { a = 1 - a; b = 1 - b; }
      const id = [index[lo * 3], index[lo * 3 + 1], index[lo * 3 + 2]], w = [1 - a - b, a, b], p = [0, 0, 0], n = [0, 0, 0];
      for (let k = 0; k < 3; k++) for (let c = 0; c < 3; c++) { p[c] += pos[id[k] * 3 + c] * w[k]; n[c] += nrm[id[k] * 3 + c] * w[k]; }
      return { p, n, bind: [...id, ...w] };
    };
  }
  /** Point le plus proche, pour attacher un élément à la peau. */
  nearest(p) {
    let best = 0, d = 1e9;
    for (let i = 0; i < this.count; i++) {
      const e = (this.pos[i * 3] - p[0]) ** 2 + (this.pos[i * 3 + 1] - p[1]) ** 2 + (this.pos[i * 3 + 2] - p[2]) ** 2;
      if (e < d) { d = e; best = i; }
    }
    return best;
  }
}
/** Contour du visage (FACE_OVAL de MediaPipe), yeux et lèvres. */
export const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
export const EYE_R = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
export const EYE_L = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];
export const LIPS_OUT = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
export const LIPS_IN = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95];
export const BROW_R = [[70, 46], [63, 53], [105, 52], [66, 65], [107, 55]];
export const BROW_L = [[300, 276], [293, 283], [334, 282], [296, 295], [336, 285]];
