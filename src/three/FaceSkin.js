import * as THREE from 'three';
import { OVAL, EYE_L, EYE_R, LIPS_IN, LIPS_OUT, BROW_L, BROW_R } from './CanonicalFace.js';
import { smoothstep } from '../util/math.js';

export const GRADE_GLSL = /* glsl */`
uniform float uGrinch, uJoy, uFlash;
vec3 grade(vec3 c){
  float l = dot(c, vec3(.299,.587,.114));
  c = mix(c, mix(vec3(l), c, .62) * vec3(.80,.90,.96) * .84, uGrinch);
  c = mix(c, c*vec3(1.05,1.01,.95)+.012, uJoy);
  return c + uFlash*vec3(.20,.23,.32)*(0.35+c);
}`;
const SIZE = 1024;

/**
 * Couche « peau » : le maillage du visage re-dessine l'image de la webcam avec le teint vert, le maquillage,
 * les ombres de contact et une légère déformation des traits (sourcils et bouche) en mode grincheux.
 * Comme elle échantillonne la vidéo elle-même, la texture réelle de la peau est conservée.
 */
export class FaceSkin extends THREE.Mesh {
  constructor(face, pose) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pose.local, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('uv', new THREE.BufferAttribute(face.uv, 2));
    g.setAttribute('aVideo', new THREE.BufferAttribute(pose.videoUv, 2).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aWarp', new THREE.BufferAttribute(FaceSkin.warp(face), 3));
    g.setIndex(new THREE.BufferAttribute(face.index, 1));
    const tex = c => { const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; };
    const mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: {
        uVideo: { value: null }, uLinear: { value: 0 }, uMasks: { value: tex(FaceSkin.masks(face)) }, uMakeup: { value: tex(FaceSkin.makeup(face)) }, uLines: { value: tex(FaceSkin.lines(face)) },
        uGrinch: { value: 0 }, uJoy: { value: 0 }, uFlash: { value: 0 }, uHat: { value: 0 }, uBeard: { value: 0 }, uMake: { value: 0 }, uSkin: { value: 0 },
      },
      vertexShader: /* glsl */`
        attribute vec2 aVideo; attribute vec3 aWarp; uniform float uSkin; varying vec2 vUv, vV;
        void main(){ vUv = uv; vV = aVideo; gl_Position = projectionMatrix*modelViewMatrix*vec4(position + aWarp*uSkin, 1.); }`,
      fragmentShader: /* glsl */`
        uniform sampler2D uVideo, uMasks, uMakeup, uLines; uniform float uLinear, uHat, uBeard, uMake, uSkin; varying vec2 vUv, vV;
        ${GRADE_GLSL}
        void main(){
          vec3 c = texture2D(uVideo, vV).rgb; if (uLinear > .5) c = pow(max(c,0.), vec3(1./2.2));
          vec3 m = texture2D(uMasks, vUv).rgb; vec4 mk = texture2D(uMakeup, vUv); float ln = texture2D(uLines, vUv).r;
          float l = dot(c, vec3(.299,.587,.114));
          // Maquillage : on teinte en gardant la lumière de la peau.
          float a = mk.a * uMake * (1.-uSkin*.6);
          c = mix(c, mix(c*mk.rgb*1.25, mk.rgb*(l*1.15+.08), .5), a);
          c = mix(c, vec3(l*.35+.5), m.b*uBeard*.55*(1.-uSkin*.7));
          c = grade(c);
          // Teint vert : remplacement de la chrominance, luminance d'origine conservée et contrastée.
          float k = clamp((l-.5)*1.12+.5, 0., 1.);
          vec3 green = mix(mix(vec3(.03,.09,.02), vec3(.36,.62,.16), smoothstep(0.,.55,k)), vec3(.80,.97,.52), smoothstep(.5,1.,k));
          c = mix(c, green, m.r*uSkin*.9);
          c *= 1. - (1.-ln)*uSkin*.55*m.r;
          c *= 1. - m.g*uHat*.42;
          gl_FragColor = vec4(c,1.);
        }`,
    });
    super(g, mat); this.renderOrder = -60; this.frustumCulled = false; this.u = mat.uniforms;
  }
  update() { this.geometry.attributes.position.needsUpdate = true; this.geometry.attributes.aVideo.needsUpdate = true; }

  /** Déplacements qui accentuent la grimace ; nuls sur le contour pour rester raccord avec l'image. */
  static warp(face) {
    const w = new Float32Array(face.count * 3), edge = new Set(OVAL);
    const bump = (x, y, cx, cy, r) => Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (r * r));
    for (let i = 0; i < face.count; i++) {
      if (edge.has(i)) continue;
      const [x, y] = face.point(i), s = Math.sign(x) || 0, ax = Math.abs(x);
      let dx = 0, dy = 0;
      dy -= .052 * bump(ax, y, .09, .32, .10); dx -= s * .026 * bump(ax, y, .1, .31, .09);  // sourcils : intérieur vers le bas
      dy += .026 * bump(ax, y, .33, .33, .09);                                               // … extérieur vers le haut
      dy -= .050 * bump(ax, y, .17, -.285, .075);                                            // coins de la bouche tombants
      dy += .020 * bump(ax, y, 0, -.35, .07);                                                // lèvre du bas qui remonte
      dx += s * .020 * bump(ax, y, .08, -.1, .06); dy += .014 * bump(ax, y, .08, -.1, .06);  // narines
      const f = smoothstep(.5, .4, ax) * smoothstep(-.58, -.48, y);
      w[i * 3] = dx * f; w[i * 3 + 1] = dy * f;
    }
    return w;
  }
  static canvas(bg) { const c = document.createElement('canvas'); c.width = c.height = SIZE; const x = c.getContext('2d'); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, SIZE, SIZE); } return [c, x]; }
  static xy(face, i) { return [face.uv[i * 2] * SIZE, (1 - face.uv[i * 2 + 1]) * SIZE]; }
  static poly(x, face, ids, grow = 0) {
    const p = ids.map(i => FaceSkin.xy(face, i)), cx = p.reduce((s, a) => s + a[0], 0) / p.length, cy = p.reduce((s, a) => s + a[1], 0) / p.length;
    x.beginPath(); p.forEach(([a, b], k) => { const X = cx + (a - cx) * (1 + grow), Y = cy + (b - cy) * (1 + grow); k ? x.lineTo(X, Y) : x.moveTo(X, Y); }); x.closePath();
  }
  /** R = zone teintée (sans les yeux ni l'intérieur de la bouche), G = ombre du bonnet, B = sous-couche de barbe */
  static masks(face) {
    const layer = (blur, draw) => { const [c, x] = FaceSkin.canvas('#000'); x.filter = `blur(${blur}px)`; draw(x); return x.getImageData(0, 0, SIZE, SIZE).data; };
    const R = layer(20, x => {
      x.fillStyle = '#fff'; FaceSkin.poly(x, face, OVAL, -.055); x.fill();
      x.filter = 'blur(4px)'; x.fillStyle = '#000';
      for (const e of [EYE_L, EYE_R]) { FaceSkin.poly(x, face, e, .06); x.fill(); } FaceSkin.poly(x, face, LIPS_IN); x.fill();
    });
    const G = layer(26, x => {
      const a = FaceSkin.xy(face, 10), b = FaceSkin.xy(face, 151), L = FaceSkin.xy(face, 127), Rr = FaceSkin.xy(face, 356);
      x.fillStyle = '#fff'; x.beginPath(); x.moveTo(L[0] - 80, L[1] - 30); x.quadraticCurveTo(a[0], b[1] - 70, Rr[0] + 80, Rr[1] - 30); x.lineTo(SIZE, 0); x.lineTo(0, 0); x.fill();
    });
    const B = layer(14, x => {
      x.fillStyle = '#fff'; const p = [93, 132, 58, 172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397, 288, 361, 323, 411, 432, 422, 424, 418, 421, 200, 201, 194, 204, 202, 212, 187];
      x.beginPath(); p.forEach((i, k) => { const q = FaceSkin.xy(face, i); k ? x.lineTo(...q) : x.moveTo(...q); }); x.fill();
    });
    const [c, x] = FaceSkin.canvas(), im = x.createImageData(SIZE, SIZE);
    for (let i = 0; i < im.data.length; i += 4) { im.data[i] = R[i]; im.data[i + 1] = G[i]; im.data[i + 2] = B[i]; im.data[i + 3] = 255; }
    x.putImageData(im, 0, 0); return c;
  }
  /** Maquillage festif : joues rosées, fard doré, rouge à lèvres. */
  static makeup(face) {
    const [c, x] = FaceSkin.canvas();
    for (const i of [50, 280]) {
      const [a, b] = FaceSkin.xy(face, i), g = x.createRadialGradient(a, b, 4, a, b, 105);
      g.addColorStop(0, 'rgba(255,120,125,.5)'); g.addColorStop(1, 'rgba(255,120,125,0)'); x.fillStyle = g; x.fillRect(a - 120, b - 120, 240, 240);
    }
    x.filter = 'blur(9px)'; x.fillStyle = 'rgba(214,150,80,.55)';
    for (const [lid, up] of [[[33, 246, 161, 160, 159, 158, 157, 173, 133], [56, 28, 27, 29, 30, 247, 226]], [[263, 466, 388, 387, 386, 385, 384, 398, 362], [286, 258, 257, 259, 260, 467, 446]]]) {
      x.beginPath(); [...lid, ...up].forEach((i, k) => { const p = FaceSkin.xy(face, i); k ? x.lineTo(...p) : x.moveTo(...p); }); x.fill();
    }
    x.filter = 'blur(3px)'; x.fillStyle = 'rgba(214,28,52,.78)'; FaceSkin.poly(x, face, LIPS_OUT); x.fill();
    x.globalCompositeOperation = 'destination-out'; x.fillStyle = '#000'; FaceSkin.poly(x, face, LIPS_IN); x.fill();
    x.globalCompositeOperation = 'source-over'; x.filter = 'blur(1.5px)'; x.strokeStyle = 'rgba(30,14,12,.85)'; x.lineWidth = 7; x.lineCap = 'round';
    for (const lid of [[33, 246, 161, 160, 159, 158, 157, 173], [263, 466, 388, 387, 386, 385, 384, 398]]) { x.beginPath(); lid.forEach((i, k) => { const p = FaceSkin.xy(face, i); k ? x.lineTo(...p) : x.moveTo(...p); }); x.stroke(); }
    return c;
  }
  /** Plis d'expression du mode grincheux (blanc = rien, sombre = pli). */
  static lines(face) {
    const [c, x] = FaceSkin.canvas('#fff'); x.lineCap = 'round'; x.filter = 'blur(6px)';
    const p = i => FaceSkin.xy(face, i), line = (ids, w, a) => {
      x.strokeStyle = `rgba(0,0,0,${a})`; x.lineWidth = w; x.beginPath(); const q = ids.map(p); x.moveTo(...q[0]);
      for (let i = 1; i < q.length - 1; i++) x.quadraticCurveTo(...q[i], (q[i][0] + q[i + 1][0]) / 2, (q[i][1] + q[i + 1][1]) / 2); x.lineTo(...q.at(-1)); x.stroke();
    };
    line([108, 107, 55, 193], 13, .85); line([337, 336, 285, 417], 13, .85);          // rides du lion
    line([129, 203, 206, 216, 212], 15, .7); line([358, 423, 426, 436, 432], 15, .7); // sillons du nez
    line([104, 69, 108, 151, 337, 299, 333], 10, .5); line([68, 104, 69], 8, .4); line([298, 333, 299], 8, .4);
    line([226, 31, 228, 229, 230], 11, .55); line([446, 261, 448, 449, 450], 11, .55); // cernes
    line([61, 204, 211], 12, .6); line([291, 424, 431], 12, .6);
    x.filter = 'blur(9px)'; for (const b of [BROW_L, BROW_R]) { x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 24; x.beginPath(); b.forEach(([u, d], k) => { const A = p(u), B = p(d), q = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; k ? x.lineTo(...q) : x.moveTo(...q); }); x.stroke(); }
    return c;
  }
}
