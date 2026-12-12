import * as THREE from 'three';
import { rng } from '../util/math.js';

/** Petite planche de textures : flou doux, grain net, deux cristaux. */
function atlas() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d');
  const soft = (cx, a, b) => { const g = x.createRadialGradient(cx, 32, a, cx, 32, b); g.addColorStop(0, '#fff'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(cx - 32, 0, 64, 64); };
  soft(32, 2, 30); soft(96, 12, 26); x.strokeStyle = '#fff'; x.lineCap = 'round';
  for (const [cx, k] of [[160, 0], [224, 1]]) for (let i = 0; i < 6; i++) { x.save(); x.translate(cx, 32); x.rotate(i * Math.PI / 3); x.lineWidth = 2.6; x.beginPath(); x.moveTo(0, 0); x.lineTo(0, -27); for (const r of k ? [10, 18] : [15, 22]) { x.moveTo(0, -r); x.lineTo(7 - k * 2, -r - 6); x.moveTo(0, -r); x.lineTo(-7 + k * 2, -r - 6); } x.stroke(); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = true; return t;
}
/** Neige calculée entièrement par le GPU, sur plusieurs plans : des flocons passent derrière la tête, d'autres devant. */
export class SnowEffect extends THREE.Points {
  constructor(max = 1500) {
    const R = rng(77), s = new Float32Array(max * 4), p = new Float32Array(max * 3); for (let i = 0; i < max * 4; i++) s[i] = R();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(s, 4));
    super(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uLevel: { value: 0 }, uView: { value: new THREE.Vector2(16, 10) }, uPxH: { value: 720 }, uTex: { value: atlas() }, uWind: { value: 0 } },
      vertexShader: /* glsl */`
        attribute vec4 aSeed; uniform float uT, uLevel, uPxH, uWind; uniform vec2 uView; varying float vA, vK, vR;
        void main(){
          float z = pow(aSeed.z, 1.7), sp = mix(.055, .17, z)*(.8+.4*aSeed.w); // proche = plus gros et plus rapide
          float y = 1.-fract(aSeed.y + uT*sp), x = fract(aSeed.x + uWind*z*.3 + sin(uT*.5*(.6+aSeed.w)+aSeed.x*50.)*.016*(1.+z));
          vec3 p = vec3((x-.5)*uView.x*1.06, (y-.5)*uView.y*1.1, mix(-9., 9., z));
          float size = mix(.045,.14,z) * (.6+.8*aSeed.w); if (z>.86) size *= 2.6;
          vK = z>.86 ? 0. : (z>.45 && aSeed.w>.5 ? (aSeed.w>.75?3.:2.) : 1.); vR = uT*(aSeed.w-.5)*1.5 + aSeed.x*6.;
          vA = step(aSeed.w*.999, uLevel) * mix(.5,.92,z) * (z>.86?.42:1.) * smoothstep(0.,.06,1.-abs(y-.5)*2.+.02);
          gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); gl_PointSize = max(1.5, size/uView.y*uPxH*1.7);
        }`,
      fragmentShader: /* glsl */`uniform sampler2D uTex; varying float vA, vK, vR; void main(){ if(vA<.01) discard; vec2 q=gl_PointCoord-.5; float c=cos(vR), s=sin(vR); q=mat2(c,-s,s,c)*q*(vK>1.5?1.3:1.); if(max(abs(q.x),abs(q.y))>.5) discard; float a=texture2D(uTex, vec2((vK+q.x+.5)/4., q.y+.5)).a; gl_FragColor=vec4(.97,.985,1., a*vA); }`,
    }));
    this.max = max; this.frustumCulled = false; this.renderOrder = 20; this.level = 0; this.w = 0;
  }
  setQuality(q) { this.geometry.setDrawRange(0, Math.floor(this.max * q)); }
  update(dt, target, view, pxH, joy) {
    this.level += (target - this.level) * (1 - Math.exp(-dt / .6)); const u = this.material.uniforms; this.visible = this.level > .01;
    u.uT.value += dt * (1 + joy * .25); this.w += dt * .03; u.uWind.value = Math.sin(this.w * 4) * .12; u.uLevel.value = this.level; u.uView.value.set(view.visibleW, view.visibleH); u.uPxH.value = pxH;
  }
}
/** Étoiles et étincelles dorées qui jaillissent autour de la tête en mode joyeux. */
export class SparkleEffect extends THREE.Points {
  constructor(max = 130) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(max * 3), 3)); g.setAttribute('aLife', new THREE.BufferAttribute(new Float32Array(max * 3), 3));
    super(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uPxH: { value: 720 } },
      vertexShader: `attribute vec3 aLife; uniform float uPxH; varying float vL, vR; void main(){ vL=aLife.x; vR=aLife.z; float s=aLife.y*sin(clamp(vL,0.,1.)*3.1416); gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); gl_PointSize=vL>0.? s/10.*uPxH*(.8+.2*sin(vR*9.+vL*30.)) : 0.; }`,
      fragmentShader: `varying float vL, vR; void main(){ if(vL<=0.) discard; vec2 q=(gl_PointCoord-.5)*2.; float a=vR*.6, c=cos(a), s=sin(a); q=mat2(c,-s,s,c)*q; float r=length(q); float st=max(0.,1.-abs(q.x)*abs(q.y)*70.-r)*.9 + exp(-r*r*26.)*1.3; gl_FragColor=vec4(mix(vec3(1.,.74,.3),vec3(1.,.97,.85),exp(-r*r*18.))*st, st); }`,
    }));
    this.max = max; this.P = Array.from({ length: max }, () => ({ t: 1, d: 1, p: [0, 0, 0], v: [0, 0, 0], s: 0, r: 0 })); this.frustumCulled = false; this.renderOrder = 25; this.acc = 0; this.next = 0; this.rate = 1;
  }
  emit(pose, power = 1) {
    const q = this.P[this.next = (this.next + 1) % this.max], a = Math.random() * 6.283, s = pose.scale, r = s * (.75 + Math.random() * .45);
    q.t = 0; q.d = .8 + Math.random() * 1.1; q.p = [pose.position.x + Math.cos(a) * r, pose.position.y + s * .25 + Math.sin(a) * r * 1.15, s * .9]; q.v = [Math.cos(a) * .55 * power, Math.sin(a) * .5 * power + .35, 0]; q.s = (.25 + Math.random() * .6) * s / 2.6; q.r = Math.random() * 6.28;
  }
  burst(pose, n) { for (let i = 0; i < n * this.rate; i++) this.emit(pose, 3); }
  update(dt, joy, pose, pxH) {
    if (joy > .25 && pose.presence > .5) { this.acc += dt * 30 * joy * this.rate; while (this.acc > 1) { this.acc--; this.emit(pose); } }
    const P = this.geometry.attributes.position, L = this.geometry.attributes.aLife; let any = false;
    this.P.forEach((q, i) => { if (q.t >= 1) { L.setXYZ(i, 0, 0, 0); return; } any = true; q.t += dt / q.d; q.v[1] -= dt * .5; for (let c = 0; c < 3; c++) q.p[c] += q.v[c] * dt; P.setXYZ(i, ...q.p); L.setXYZ(i, q.t >= 1 ? 0 : Math.max(.001, 1 - q.t), q.s, q.r); });
    P.needsUpdate = L.needsUpdate = true; this.visible = any; this.material.uniforms.uPxH.value = pxH;
  }
}
