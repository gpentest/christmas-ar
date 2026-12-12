import * as THREE from 'three';

/** Éclairs : lignes brisées régénérées à chaque coup. Jamais plus d'un flash par 1,5 s (photosensibilité). */
export class LightningEffect extends THREE.Mesh {
  constructor(onStrike) {
    const N = 90, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3)); g.setAttribute('aS', new THREE.BufferAttribute(new Float32Array(N * 4 * 2), 2));
    const idx = []; for (let i = 0; i < N; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); g.setIndex(idx);
    super(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uA: { value: 0 } }, vertexShader: `attribute vec2 aS; varying vec2 vS; void main(){ vS=aS; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`, fragmentShader: `varying vec2 vS; uniform float uA; void main(){ float d=abs(vS.x); float a=(smoothstep(.16,.02,d)*1.4+exp(-d*d*9.)*.55*(1.-d))*vS.y*uA; gl_FragColor=vec4(mix(vec3(.45,.6,1.),vec3(1.),smoothstep(.3,0.,d))*a,a); }` }));
    this.N = N; this.onStrike = onStrike; this.wait = .6; this.life = 1; this.flash = 0; this.frustumCulled = false; this.renderOrder = 9; this.visible = false; this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  strike(cloud, floor) {
    const P = this.geometry.attributes.position, S = this.geometry.attributes.aS; let n = 0; const z = cloud.center.z + .1;
    const seg = (a, b, w, k) => { if (n >= this.N) return; const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, ex = dx / l * w * .25, ey = dy / l * w * .25, nx = -dy / l * w, ny = dx / l * w, i = n * 4; P.setXYZ(i, a[0] - ex - nx, a[1] - ey - ny, z); P.setXYZ(i + 1, a[0] - ex + nx, a[1] - ey + ny, z); P.setXYZ(i + 2, b[0] + ex - nx, b[1] + ey - ny, z); P.setXYZ(i + 3, b[0] + ex + nx, b[1] + ey + ny, z); S.setXY(i, -1, k); S.setXY(i + 1, 1, k); S.setXY(i + 2, -1, k); S.setXY(i + 3, 1, k); n++; };
    const side = Math.random() < .5 ? -1 : 1, s = cloud.size, bolt = (p, dir, len, w, k, depth) => {
      const steps = Math.ceil(len / (s * .07)); let a = p; for (let i = 0; i < steps; i++) { const b = [a[0] + dir * s * .022 + (Math.random() - .5) * s * .085, a[1] - s * .07 * (.7 + Math.random() * .6)]; seg(a, b, w * (1 - i / steps * .6), k * (1 - i / steps * .35)); if (depth && Math.random() < .16) bolt(b, dir * (Math.random() < .5 ? 3 : -2.5), len * .32, w * .6, k * .6, depth - 1); a = b; }
    };
    bolt([cloud.center.x + side * s * (.3 + Math.random() * .3), cloud.center.y - s * .12], side * .8, Math.max(s * .9, (cloud.center.y - floor) * .75), s * .055, 1, 1);
    this.geometry.setDrawRange(0, n * 6); P.needsUpdate = S.needsUpdate = true; this.life = 0; this.wait = 1.6 + Math.random() * 2.6; this.onStrike?.(side);
  }
  update(dt, level, cloud, floor) {
    this.wait -= dt; if (level > .7 && this.wait < 0) this.strike(cloud, floor); this.life += dt / .42; const t = this.life, a = t < 1 ? Math.max(0, 1 - t) * (t > .22 && t < .32 ? .35 : 1) : 0;
    this.visible = a > .01; this.material.uniforms.uA.value = a; this.flash = this.calm ? 0 : a * a * .8; return this.flash;
  }
}
