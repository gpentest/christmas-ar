import * as THREE from 'three';
import { rng } from '../util/math.js';

/**
 * Poils et cheveux : des milliers de rubans courbes orientés vers la caméra, dessinés en un seul appel.
 * Chaque mèche est calculée une fois côté CPU puis animée dans le vertex shader
 * (inertie, gravité, désordre, accroche à la peau).
 */
export const lightUniforms = {
  uKeyDir: { value: new THREE.Vector3(.4, .6, .7).normalize() }, uKeyCol: { value: new THREE.Color(1, 1, 1) },
  uAmb: { value: new THREE.Color(.5, .5, .5) }, uTime: { value: 0 }, uPx: { value: .01 }, uFlash: { value: 0 },
};

const VERT = /* glsl */`
attribute vec4 aTan; attribute vec4 aNrm; attribute vec4 aData; attribute vec2 aLen;
#ifdef BOUND
attribute vec4 aBindI; attribute vec4 aBindW; uniform highp sampler2D uDelta;
#endif
uniform vec3 uSway, uGrav; uniform float uMess, uTime, uPx, uWidth, uFrown, uGrow;
varying float vT, vSide, vRand, vTint; varying vec3 vTan, vNrm;
void main(){
  float t = aData.x, r = aData.z; vT = t; vSide = aData.y; vRand = r; vTint = aData.w;
  vec3 p = position;
  #ifdef BOUND
  vec3 d = texelFetch(uDelta, ivec2(int(aBindI.x+.5),0),0).xyz*aBindW.x + texelFetch(uDelta, ivec2(int(aBindI.y+.5),0),0).xyz*aBindW.y + texelFetch(uDelta, ivec2(int(aBindI.z+.5),0),0).xyz*aBindW.z;
  p += d;
  #endif
  float L = aLen.x, t2 = t*t;
  vec3 gr = uGrav * t2 * L;
  if (gr.x*position.x < 0.) gr.x *= mix(1., .15, smoothstep(.25,.48,abs(position.x))); // les cheveux ne traversent pas la joue
  p += gr;
  p += uSway * t2 * L;
  vec3 w = vec3(sin(r*91.7), cos(r*57.3), sin(r*37.1+1.7));
  p += w * uMess * L * t * (.55 + .45*sin(t*9. + r*40.));
  p.x += sin(uTime*1.3 + r*6. + p.y*3.) * .006 * t2 * L;
  #ifdef FROWN
  p.y += uFrown * ((abs(position.x) - .17) * .42 - .035);
  p.z += uFrown * .02;
  #endif
  vec3 tn = normalize(aTan.xyz + w*uMess*.5);
  vec4 mv = modelViewMatrix * vec4(p,1.);
  vTan = normalize(normalMatrix * tn); vNrm = normalize(normalMatrix * (aNrm.xyz + 1e-4));
  vec2 dir = vTan.xy; float l = length(dir); dir = l > .05 ? dir/l : vec2(0.,1.);
  float s = length(modelMatrix[0].xyz);
  float wd = aLen.y * uWidth * s * (1. - pow(t, 3.)*.85) * smoothstep(0.,.02,uGrow);
  mv.xy += vec2(-dir.y, dir.x) * aData.y * max(wd, uPx*.45*(1.-t*.5));
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
uniform vec3 uRoot, uTip, uAlt, uAlt2, uKeyDir, uKeyCol, uAmb; uniform float uFade, uGrinch, uDensity, uGrow, uSpec, uFlash, uAO;
varying float vT, vSide, vRand, vTint; varying vec3 vTan, vNrm;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
void main(){
  if (uFade < .999 && ign(gl_FragCoord.xy) >= uFade) discard;
  if (fract(vRand*7.31) > uDensity || vT > uGrow + vRand*.15) discard;
  vec3 T = normalize(vTan), Nv = normalize(vNrm);
  vec3 B = normalize(vec3(-T.y, T.x, 1e-4));
  vec3 N = normalize(B*vSide*.75 + vec3(0.,0.,1.)*sqrt(1.-vSide*vSide*.5) + Nv*1.1);
  float tl = dot(T, uKeyDir);
  float dif = clamp(dot(N, uKeyDir)*.62+.38, 0., 1.);
  vec3 H = normalize(uKeyDir + vec3(0.,0.,1.));
  float th = dot(T, H), sp = pow(max(0., 1.-th*th), 28.) * dif;
  float ao = mix(uAO, 1., smoothstep(0., .75, vT)) * mix(.72, 1.06, vTint);
  vec3 base = mix(uRoot, uTip, smoothstep(0.,.7,vT)*.75 + vTint*.25);
  vec3 alt = mix(uAlt, uAlt2, step(.62, fract(vRand*13.7))) * mix(.55,1.1,vT);
  base = mix(base, alt, clamp(uGrinch*1.5 - fract(vRand*3.3)*.5, 0., 1.));
  vec3 c = base * ao * (uAmb*(1.05+.35*Nv.y) + uKeyCol*(dif + .16*(1.-abs(tl))) + uFlash*vec3(.7,.8,1.)) + uSpec*sp*uKeyCol*ao;
  gl_FragColor = vec4(c, 1.);
  #include <colorspace_fragment>
}`;

export class StrandField extends THREE.Mesh {
  /**
   * @param strands [{ pts:number[] (xyz…), n:[x,y,z], width, len, tint, bind? }] — même nombre de points partout
   */
  constructor(strands, { root = 0xb9b4ac, tip = 0xffffff, alt = 0x5d8a2c, alt2 = 0x8a9080, spec = .12, ao = .42, delta = null, frown = false, seed = 7 } = {}) {
    const N = strands.length, m = strands[0].pts.length / 3, rand = rng(seed);
    // Mélange : réduire drawRange enlève des mèches uniformément (niveaux graphiques).
    for (let i = N - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [strands[i], strands[j]] = [strands[j], strands[i]]; }
    const vc = N * m * 2, pos = new Float32Array(vc * 3), tan = new Int8Array(vc * 4), nrm = new Int8Array(vc * 4), data = new Int16Array(vc * 4), len = new Float32Array(vc * 2);
    const bi = delta && new Uint16Array(vc * 4), bw = delta && new Uint8Array(vc * 4), idx = new Uint32Array(N * (m - 1) * 6);
    let v = 0, q = 0;
    for (const s of strands) {
      const r = rand(), P = s.pts;
      for (let k = 0; k < m; k++) {
        const a = Math.max(0, k - 1) * 3, b = Math.min(m - 1, k + 1) * 3;
        let tx = P[b] - P[a], ty = P[b + 1] - P[a + 1], tz = P[b + 2] - P[a + 2]; const l = Math.hypot(tx, ty, tz) || 1;
        for (let side = -1; side <= 1; side += 2, v++) {
          pos.set([P[k * 3], P[k * 3 + 1], P[k * 3 + 2]], v * 3);
          tan.set([tx / l * 127, ty / l * 127, tz / l * 127, 0], v * 4);
          nrm.set([s.n[0] * 127, s.n[1] * 127, s.n[2] * 127, 0], v * 4);
          data.set([k / (m - 1) * 32767, side * 32767, r * 32767, (s.tint ?? .5) * 32767], v * 4);
          len.set([s.len, s.width], v * 2);
          if (delta) { const w = s.bind; bi.set([w[0], w[1], w[2], 0], v * 4); bw.set([w[3] * 255, w[4] * 255, w[5] * 255, 0], v * 4); }
        }
        if (k < m - 1) { const o = v - 2; idx.set([o, o + 1, o + 2, o + 1, o + 3, o + 2], q); q += 6; }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aTan', new THREE.BufferAttribute(tan, 4, true));
    g.setAttribute('aNrm', new THREE.BufferAttribute(nrm, 4, true));
    g.setAttribute('aData', new THREE.BufferAttribute(data, 4, true));
    g.setAttribute('aLen', new THREE.BufferAttribute(len, 2));
    if (delta) { g.setAttribute('aBindI', new THREE.BufferAttribute(bi, 4)); g.setAttribute('aBindW', new THREE.BufferAttribute(bw, 4, true)); }
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    const col = c => new THREE.Color(c);
    const mat = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
      defines: { ...(delta ? { BOUND: 1 } : {}), ...(frown ? { FROWN: 1 } : {}) },
      uniforms: {
        ...lightUniforms, uDelta: { value: delta }, uSway: { value: new THREE.Vector3() }, uGrav: { value: new THREE.Vector3() },
        uMess: { value: 0 }, uWidth: { value: 1 }, uFrown: { value: 0 }, uFade: { value: 1 }, uGrinch: { value: 0 }, uDensity: { value: 1 }, uGrow: { value: 1 },
        uRoot: { value: col(root) }, uTip: { value: col(tip) }, uAlt: { value: col(alt) }, uAlt2: { value: col(alt2) }, uSpec: { value: spec }, uAO: { value: ao },
      },
    });
    super(g, mat);
    this.u = mat.uniforms; this.strandCount = N; this.indexPer = (m - 1) * 6; this.frustumCulled = false;
  }
  /** Fraction de mèches dessinées ; les restantes sont élargies pour garder le volume. */
  setDensity(f) { this.geometry.setDrawRange(0, Math.floor(this.strandCount * f) * this.indexPer); this.u.uWidth.value = Math.min(1.9, 1 / Math.sqrt(f)); }
}

/** Courbe échantillonnée (Catmull-Rom) sous forme de fonction t → [x,y,z]. */
export function curve(points) {
  const c = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p))), o = new THREE.Vector3();
  return t => { c.getPoint(t, o); return [o.x, o.y, o.z]; };
}
