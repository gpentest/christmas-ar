import * as THREE from 'three';
import { mats, textures } from '../three/Materials.js';

/** Nez rouge de renne, posé sur la pointe du nez suivie. */
export class RedNose extends THREE.Mesh {
  constructor(fade) {
    super(new THREE.SphereGeometry(.092, 36, 26), mats.gloss(0xd5101f, fade, .14)); this.material.emissive.set(0x6a0008); this.material.emissiveIntensity = .55; this.castShadow = true; this.scale.set(1.06, .96, 1);
  }
  update(pose) { pose.localPoint(1, this.position); this.position.z += .038; this.position.y += .004; }
}
/** Bois de renne : tubes effilés ramifiés, écorce en relief. */
export class Antlers extends THREE.Group {
  constructor(fade) {
    super(); const m = fadeBark(fade);
    const branch = (pts, r0, r1) => {
      const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), g = new THREE.TubeGeometry(c, 34, 1, 12), p = g.attributes.position, q = new THREE.Vector3(), o = new THREE.Vector3();
      for (let i = 0, v = 0; i <= 34; i++) { const t = i / 34; c.getPointAt(t, o); const r = (r0 + (r1 - r0) * t) * (t > .93 ? Math.sqrt(Math.max(0, 1 - ((t - .93) / .07) ** 2)) : 1) * (1 + .06 * Math.sin(t * 40)); for (let j = 0; j <= 12; j++, v++) { q.fromBufferAttribute(p, v).sub(o).multiplyScalar(r).add(o); p.setXYZ(v, q.x, q.y, q.z); } }
      g.computeVertexNormals(); return g;
    };
    for (const s of [-1, 1]) for (const [pts, a, b] of [
      [[[.27, .60, -.22], [.36, .86, -.24], [.55, 1.06, -.22], [.62, 1.34, -.18], [.52, 1.58, -.14]], .042, .016],
      [[[.35, .84, -.24], [.30, 1.0, -.14], [.33, 1.16, -.08]], .028, .012], [[[.54, 1.05, -.22], [.70, 1.12, -.16], [.80, 1.30, -.12]], .028, .012], [[[.61, 1.30, -.18], [.74, 1.42, -.2], [.78, 1.56, -.2]], .022, .010]]) {
      const x = new THREE.Mesh(branch(pts.map(([u, v, w]) => [u * s, v, w]), a, b), m); x.castShadow = true; this.add(x);
    }
  }
}
const fadeBark = f => { const m = mats.matte(0x6f4526, f, .8); m.normalMap = textures.bark(); m.side = THREE.DoubleSide; return m; };
