import * as THREE from 'three';
import { OneEuro, damp, clamp } from '../util/math.js';

// Points peu sensibles aux expressions : front, tempes, arête du nez, coins des yeux.
const STABLE = [10, 67, 297, 109, 338, 103, 332, 54, 284, 21, 251, 162, 389, 127, 356, 234, 454, 168, 6, 197, 195, 33, 263, 133, 362];
const V = new THREE.Vector3(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), M = new THREE.Matrix4(), S = new THREE.Vector3(), T = new THREE.Vector3();
const BACK = new THREE.Vector3(0, 0, -1);

/**
 * Transforme les résultats bruts de MediaPipe en une pose de tête stable.
 *  - rotation : matrice faciale de MediaPipe, corrigée de la perspective ;
 *  - échelle et position : moindres carrés sur 25 points stables (bien moins bruité qu'un seul point) ;
 *  - déformation : écart de chaque point par rapport au visage canonique, dans le repère de la tête.
 */
export class HeadPose {
  constructor(face) {
    this.face = face;
    this.position = new THREE.Vector3(); this.quaternion = new THREE.Quaternion(); this.scale = 3;
    this.local = new Float32Array(face.pos);         // 468 points dans le repère de la tête
    this.videoUv = new Float32Array(face.count * 2); // position de chaque point dans l'image
    this.deltaData = new Float32Array(face.count * 4);
    this.deltaTex = new THREE.DataTexture(this.deltaData, face.count, 1, THREE.RGBAFormat, THREE.FloatType);
    this.deltaTex.needsUpdate = true;
    this.presence = 0; this.seen = false; this.misses = 0; this.lost = 1e3; this.quality = 0; this.distanceCm = 0;
    this.angular = new THREE.Vector3(); this.linear = new THREE.Vector3();
    this.euler = new THREE.Euler();
    this.fx = new OneEuro(1.6, 1.1); this.fy = new OneEuro(1.6, 1.1); this.fs = new OneEuro(.9, .9);
    this.qSpeed = 0; this.residual = 0;
    this.last = 0;
  }
  ingest(lm, matrix, view, now) {
    if (!lm) { this.seen = false; this.misses++; return; } this.misses = 0;
    const dt = clamp((now - this.last) / 1000, .008, .5); this.last = now;
    const fresh = this.lost > .35; this.lost = 0; this.seen = true;
    const { pos, count } = this.face;

    // 1. Rotation. MediaPipe la donne dans une caméra en perspective ; notre scène est orthographique,
    //    on ramène donc l'axe de visée vers le visage sur l'axe -z.
    M.fromArray(matrix); M.decompose(T, Q, S);
    if (T.lengthSq() > 1) Q.premultiply(Q2.setFromUnitVectors(V.copy(T).normalize(), BACK));
    this.distanceCm = Math.abs(T.z);
    const prevQ = this._pq ||= new THREE.Quaternion(); prevQ.copy(this.quaternion);
    if (fresh) { this.quaternion.copy(Q); this.qSpeed = 0; this.angular.set(0, 0, 0); this.linear.set(0, 0, 0); for (const f of [this.fx, this.fy, this.fs]) f.reset(); }
    else {
      const speed = this.quaternion.angleTo(Q) / dt;
      this.qSpeed += (speed - this.qSpeed) * OneEuro.alpha(1.5, dt);
      this.quaternion.slerp(Q, OneEuro.alpha(1.4 + 4.5 * this.qSpeed, dt));
    }

    // 2. Échelle et translation (ajustement aux moindres carrés, rotation fixée)
    let mx = 0, my = 0, mz = 0, ox = 0, oy = 0, oz = 0; const n = STABLE.length, pts = this._pts ||= new Float64Array(n * 6);
    STABLE.forEach((id, k) => {
      V.set(pos[id * 3], pos[id * 3 + 1], pos[id * 3 + 2]).applyQuaternion(Q);
      const x = (lm[id].x - .5) * view.w, y = -(lm[id].y - .5) * view.h, z = -lm[id].z * view.w;
      pts.set([V.x, V.y, V.z, x, y, z], k * 6);
      mx += V.x; my += V.y; mz += V.z; ox += x; oy += y; oz += z;
    });
    mx /= n; my /= n; mz /= n; ox /= n; oy /= n; oz /= n;
    let num = 0, den = 0;
    for (let k = 0; k < n; k++) {
      const a = pts[k * 6] - mx, b = pts[k * 6 + 1] - my;
      num += a * (pts[k * 6 + 3] - ox) + b * (pts[k * 6 + 4] - oy); den += a * a + b * b;
    }
    const s = Math.max(.05, num / den);
    let err = 0;
    for (let k = 0; k < n; k++) err += Math.hypot(pts[k * 6 + 3] - ox - s * (pts[k * 6] - mx), pts[k * 6 + 4] - oy - s * (pts[k * 6 + 1] - my));
    this.residual = err / n / s;
    const px = this.position.x, py = this.position.y;
    // Filtrage en unités « visage » : même stabilité de près et de loin.
    this.scale = Math.exp(this.fs.filter(Math.log(s), dt));
    this.position.set(this.fx.filter((ox - s * mx) / s, dt) * s, this.fy.filter((oy - s * my) / s, dt) * s, 0);
    if (!fresh) {
      const k = damp(dt, .05);
      this.linear.lerp(V.set((this.position.x - px) / dt / s, (this.position.y - py) / dt / s, 0), k);
      Q2.copy(prevQ).invert().premultiply(this.quaternion); const sg = Q2.w < 0 ? -2 : 2;
      this.angular.lerp(V.set(Q2.x * sg / dt, Q2.y * sg / dt, Q2.z * sg / dt), k);
    }

    // 3. Déformation de la peau dans le repère (lissé) de la tête : la barbe colle au vrai visage.
    const zOff = oz - s * mz, inv = Q2.copy(this.quaternion).invert(), d = this.deltaData, a = fresh ? 1 : damp(dt, .028);
    for (let i = 0; i < count; i++) {
      const p = lm[i];
      this.videoUv[i * 2] = p.x; this.videoUv[i * 2 + 1] = 1 - p.y;
      V.set((p.x - .5) * view.w - this.position.x, -(p.y - .5) * view.h - this.position.y, -p.z * view.w - zOff)
        .applyQuaternion(inv).divideScalar(this.scale);
      d[i * 4] += (V.x - pos[i * 3] - d[i * 4]) * a;
      d[i * 4 + 1] += (V.y - pos[i * 3 + 1] - d[i * 4 + 1]) * a;
      d[i * 4 + 2] += ((V.z - pos[i * 3 + 2]) * .5 - d[i * 4 + 2]) * a * .6; // la profondeur est la mesure la moins fiable
      for (let c = 0; c < 3; c++) this.local[i * 3 + c] = pos[i * 3 + c] + d[i * 4 + c];
    }
    this.deltaTex.needsUpdate = true;
    this.euler.setFromQuaternion(this.quaternion, 'YXZ');
    const yaw = Math.abs(this.euler.y), size = this.scale / view.visibleH;
    this.quality += (clamp(1.15 - yaw * .75) * clamp(size / .16) * clamp(1.6 - this.residual * 10) - this.quality) * damp(dt, .3);
  }
  /** À chaque image affichée : disparition et réapparition progressives. */
  update(dt) {
    if (!this.seen) { this.lost += dt; this.angular.multiplyScalar(.9); this.linear.multiplyScalar(.9); if (this.lost > .3) this.quality *= .9; }
    const target = this.lost < .3 && this.misses < 3 ? 1 : 0; // tolérance : deux détections manquées ou 300 ms
    this.presence = clamp(this.presence + (target > this.presence ? dt / .45 : target < this.presence ? -dt / .18 : 0));
  }
  get delta() { return this.deltaTex; }
  localPoint(i, out) { return out.fromArray(this.local, i * 3); }
}
