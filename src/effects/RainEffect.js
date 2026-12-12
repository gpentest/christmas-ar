import * as THREE from 'three';
import { rng, fbm, clamp, damp } from '../util/math.js';

/** Pluie qui tombe du nuage (traits instanciés, animés par le GPU). */
export class RainEffect extends THREE.Mesh {
  constructor(max = 420) {
    const R = rng(4), base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.attributes = { ...base.attributes };
    const s = new Float32Array(max * 4); for (let i = 0; i < s.length; i++) s[i] = R(); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = max;
    super(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uLevel: { value: 0 }, uBox: { value: new THREE.Vector4() }, uFloor: { value: -5 }, uFlash: { value: 0 } },
      vertexShader: /* glsl */`
        attribute vec4 aSeed; uniform float uT, uLevel, uFloor; uniform vec4 uBox; varying vec2 vUv; varying float vA;
        void main(){ vUv=uv; float z=aSeed.z, f=fract(aSeed.y+uT*mix(1.0,1.7,z)), H=uBox.y-uFloor, y=uBox.y-f*H, spread=mix(1.,1.28,f);
          float x=uBox.x+(aSeed.x-.5)*2.*uBox.z*spread - f*H*.07; float len=mix(.35,.85,z)*uBox.w, w=mix(.010,.022,z)*uBox.w;
          vA=step(aSeed.w,uLevel)*mix(.28,.62,z)*smoothstep(0.,.06,f);
          vec2 p=vec2(x,y)+vec2(position.x*w+position.y*len*.07, position.y*len); gl_Position=projectionMatrix*viewMatrix*vec4(p, mix(-5.,6.,z),1.); }`,
      fragmentShader: `varying vec2 vUv; varying float vA; uniform float uFlash; void main(){ if(vA<.01) discard; float a=vA*(1.-abs(vUv.x-.5)*2.)*smoothstep(1.,.2,vUv.y)*smoothstep(0.,.08,vUv.y); gl_FragColor=vec4(mix(vec3(.74,.84,.95),vec3(1.),uFlash),a*1.5); }`,
    })); this.max = max; this.frustumCulled = false; this.renderOrder = 18;
  }
  setQuality(q) { this.geometry.instanceCount = Math.floor(this.max * q); }
  update(dt, level, cloud, flash) { const u = this.material.uniforms; this.visible = level > .02; u.uT.value += dt; u.uLevel.value = level; u.uFlash.value = flash; u.uBox.value.set(cloud.center.x, cloud.center.y - .16 * cloud.size, cloud.size * .72, cloud.size / 2.6); }
}

function puff() {
  const n = 128, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), im = x.createImageData(n, n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = i / n - .5, v = j / n - .5, r = Math.hypot(u, v) * 2, f = fbm(i / 17 + 3, j / 17 + 8, 5), a = clamp((1 - r + (f - .5) * .95) * 1.75), q = (j * n + i) * 4;
    im.data[q] = im.data[q + 1] = im.data[q + 2] = clamp(.52 + (f - .5) * 1.25 - v * .85) * 255; im.data[q + 3] = clamp(a) ** 1.3 * clamp((1 - r) * 4) * 255;
  } x.putImageData(im, 0, 0); return new THREE.CanvasTexture(c);
}
/** Nuage d'orage volumétrique simulé par une trentaine de volutes superposées. */
export class StormCloud extends THREE.Mesh {
  constructor(n = 34) {
    const R = rng(12), base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.attributes = { ...base.attributes };
    const a = new Float32Array(n * 4), b = new Float32Array(n * 2), L = [];
    for (let i = 0; i < n; i++) { const u = (i + .5) / n * 2 - 1 + (R() - .5) * .2, h = Math.sqrt(Math.max(0, 1 - u * u * .95)); L.push([u * .72, (R() * .62 - .14) * h * .62, .34 + h * .34 + R() * .12, R() * 6.28, R()]); }
    L.sort((p, q) => q[1] - p[1]).forEach((p, i) => { a.set(p.slice(0, 4), i * 4); b.set([p[4], i / n], i * 2); });
    g.setAttribute('aP', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(b, 2)); g.instanceCount = n;
    super(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uC: { value: new THREE.Vector3() }, uS: { value: 1 }, uA: { value: 0 }, uFlash: { value: 0 }, uTex: { value: puff() } },
      vertexShader: /* glsl */`attribute vec4 aP; attribute vec2 aQ; uniform float uT,uS,uA; uniform vec3 uC; varying vec2 vUv,vL; varying float vD;
        void main(){ float g=smoothstep(aQ.x*.5,aQ.x*.5+.5,uA), r=aP.w+sin(uT*.25+aP.w)*.35; float c=cos(r),s=sin(r); vec2 q=mat2(c,-s,s,c)*position.xy; vUv=uv; vL=q; vD=aP.y;
          vec2 p=uC.xy+(aP.xy+vec2(sin(uT*.5+aP.w)*.03,cos(uT*.43+aP.w*2.)*.02))*uS*mix(.6,1.,g)+q*aP.z*uS*1.35*g; gl_Position=projectionMatrix*viewMatrix*vec4(p,uC.z,1.); }`,
      fragmentShader: /* glsl */`uniform sampler2D uTex; uniform float uA,uFlash; varying vec2 vUv,vL; varying float vD;
        void main(){ vec4 t=texture2D(uTex,vUv); float l=clamp(t.r*.55+vL.y*.75+vD*1.15+.18,0.,1.); vec3 c=mix(vec3(.10,.115,.15),vec3(.62,.66,.73),l); c+=uFlash*vec3(.65,.72,.95)*(1.1-l)*1.2; gl_FragColor=vec4(c,t.a*.9*smoothstep(0.,.35,uA)); }`,
    })); this.center = new THREE.Vector3(); this.size = 3; this.frustumCulled = false; this.renderOrder = 8; this.init = false;
  }
  update(dt, level, pose, view, flash, hat) {
    const u = this.material.uniforms, s = pose.scale, top = view.visibleH / 2; this.visible = level > .02; u.uT.value += dt; u.uA.value = level; u.uFlash.value = flash;
    const x = pose.position.x, y = Math.min(pose.position.y + s * (hat ? 1.48 : 1.05), top - s * .24) + Math.sin(u.uT.value * .9) * .05 * s, k = this.init ? damp(dt, .25) : 1;
    this.init = level > .02; this.center.x += (x - this.center.x) * k; this.center.y += (y - this.center.y) * k; this.size += (s * 1.15 - this.size) * k; this.center.z = -s * 1.4; u.uC.value.copy(this.center); u.uS.value = this.size;
  }
}
