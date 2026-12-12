import * as THREE from 'three';
import { CanonicalFace, EYE_L, EYE_R, LIPS_IN, LIPS_OUT, BROW_L, BROW_R } from '../three/CanonicalFace.js';
import { FaceSkin } from '../three/FaceSkin.js';
import { smoothstep, clamp, damp, fbm } from '../util/math.js';

/**
 * Mode démonstration : un mannequin 3D joue le rôle de la webcam. Il fournit exactement le même format que MediaPipe
 * (points, scores d'expression, matrice), donc tout le reste de l'application tourne à l'identique.
 */
const H = 10, W = H * 16 / 9, S = 1024;
export class DemoSource {
  constructor(renderer, face) {
    this.renderer = renderer; this.face = face; this.width = 1280; this.height = 720;
    this.target = new THREE.WebGLRenderTarget(1280, 720, { type: THREE.HalfFloatType, samples: renderer.capabilities.maxSamples >= 4 ? 4 : 0 });
    this.scene = new THREE.Scene(); this.camera = new THREE.OrthographicCamera(-W / 2, W / 2, H / 2, -H / 2, .1, 80); this.camera.position.z = 40;
    this.lm = Array.from({ length: 478 }, () => ({ x: 0, y: 0, z: 0 })); this.t = 0; this.mode = 'auto'; this.cur = { smile: 0, grim: 0, jaw: 0, blink: 0 }; this.offset = new THREE.Vector2(0, -.55); this.off = this.offset.clone(); this.size = 3; this.follow = null; this.look = new THREE.Vector2();
    this.pos = new Float32Array(face.pos); this.build();
  }
  build() {
    const { face, scene } = this; scene.add(new THREE.HemisphereLight(0xfff4e8, 0x6a5048, 1.5)); const k = new THREE.DirectionalLight(0xffead2, 2.3); k.position.set(3, 4, 6); scene.add(k); const b = new THREE.DirectionalLight(0x9fc4ff, 1.1); b.position.set(-5, 2, -2); scene.add(b);
    const skin = new THREE.MeshStandardMaterial({ color: 0xd99f78, roughness: .62 }), g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(face.nrm), 3)); g.setAttribute('uv', new THREE.BufferAttribute(face.uv, 2)); g.setIndex(new THREE.BufferAttribute(face.index, 1));
    const map = new THREE.CanvasTexture(this.paint()); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
    this.head = new THREE.Group(); this.head.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, roughness: .56 })));
    const ball = (sx, sy, sz, x, y, z, m = skin) => { const o = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); o.scale.set(sx, sy, sz); o.position.set(x, y, z); this.head.add(o); return o; };
    ball(.5, .585, .59, 0, .25, -.36); ball(.455, .47, .44, 0, -.1, -.28); for (const s of [-1, 1]) { const e = ball(.045, .135, .085, s * .525, .06, -.27); e.rotation.z = -s * .16; e.rotation.y = s * .35; ball(.03, .035, .035, s * .525, -.06, -.23); }
    this.bust = new THREE.Group(); const neck = new THREE.Mesh(new THREE.CylinderGeometry(.27, .32, .8, 40), skin); neck.position.set(0, -.75, -.36);
    const knit = new THREE.MeshStandardMaterial({ map: this.knit(), roughness: .95 }), torso = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), knit); torso.scale.set(1.2, .95, .62); torso.position.set(0, -2.02, -.42);
    const col = new THREE.Mesh(new THREE.TorusGeometry(.345, .1, 18, 48), new THREE.MeshStandardMaterial({ color: 0x7a1018, roughness: .95 })); col.rotation.x = Math.PI / 2 - .12; col.scale.z = 1.5; col.position.set(0, -1.06, -.37);
    this.bust.add(neck, torso, col); scene.add(this.head, this.bust);
  }
  paint() {
    const { face } = this, [c, x] = FaceSkin.canvas('#d99f78'), p = i => FaceSkin.xy(face, i); x.filter = 'blur(40px)';
    for (const i of [50, 280, 1]) { const [a, b] = p(i); x.fillStyle = 'rgba(214,92,74,.42)'; x.beginPath(); x.arc(a, b, i === 1 ? 45 : 85, 0, 7); x.fill(); }
    x.filter = 'blur(14px)'; x.fillStyle = 'rgba(120,60,40,.35)'; for (const e of [EYE_L, EYE_R]) { FaceSkin.poly(x, face, e, .35); x.fill(); }
    x.filter = 'blur(2px)'; x.fillStyle = '#b9544c'; FaceSkin.poly(x, face, LIPS_OUT); x.fill(); x.fillStyle = '#3a0f10'; FaceSkin.poly(x, face, LIPS_IN); x.fill(); x.save(); FaceSkin.poly(x, face, LIPS_IN); x.clip(); const t = p(13); x.fillStyle = '#f7efe4'; x.fillRect(t[0] - 90, t[1] - 30, 180, 44); x.restore();
    for (const [e, u, d, l, r] of [[EYE_R, 159, 145, 33, 133], [EYE_L, 386, 374, 362, 263]]) {
      x.filter = 'none'; const A = p(u), B = p(d), L = p(l), R = p(r), cx = (L[0] + R[0]) / 2, cy = (A[1] + B[1]) / 2, rr = Math.abs(B[1] - A[1]) * .62;
      x.save(); FaceSkin.poly(x, face, e, .02); x.clip(); x.fillStyle = '#f5efe8'; x.fillRect(L[0] - 20, cy - 60, R[0] - L[0] + 40, 120);
      const g = x.createRadialGradient(cx, cy, rr * .2, cx, cy, rr); g.addColorStop(0, '#5d8f9c'); g.addColorStop(.75, '#2f5a66'); g.addColorStop(1, '#16282e'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); x.fillStyle = '#0a0a0c'; x.beginPath(); x.arc(cx, cy, rr * .46, 0, 7); x.fill(); x.fillStyle = '#fff'; x.beginPath(); x.arc(cx + rr * .32, cy - rr * .35, rr * .2, 0, 7); x.fill();
      x.filter = 'blur(6px)'; x.fillStyle = 'rgba(60,20,10,.35)'; x.fillRect(L[0] - 20, A[1] - 20, R[0] - L[0] + 40, 26); x.restore();
      x.filter = 'blur(1.2px)'; x.strokeStyle = '#3b2018'; x.lineWidth = 6; x.lineCap = 'round'; x.beginPath(); e.slice(0, 9).forEach((i, k) => k ? x.lineTo(...p(i)) : x.moveTo(...p(i))); x.stroke();
    }
    x.filter = 'blur(3px)'; x.strokeStyle = 'rgba(84,48,28,.85)'; x.lineWidth = 19; x.lineJoin = 'round'; for (const b of [BROW_L, BROW_R]) { x.beginPath(); b.forEach(([u, d], k) => { const A = p(u), B = p(d), q = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; k ? x.lineTo(...q) : x.moveTo(...q); }); x.stroke(); }
    return c;
  }
  knit() { // pull en jacquard
    const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const x = c.getContext('2d'), n = 8, col = { r: '#8d141d', w: '#efe6d8', g: '#1c5a3a' }, pat = ['rrrrrrrrrrrr', 'wrwrwrwrwrwr', 'rrrrrrrrrrrr', 'rrrrrwrrrrrr', 'rrrrwwwrrrrr', 'rrwrrwrrwrrr', 'rwwwwwwwwwrr', 'rrwrrwrrwrrr', 'rrrrwwwrrrrr', 'rrrrrwrrrrrr', 'rrrrrrrrrrrr', 'gwgwgwgwgwgw', 'gggggggggggg', 'gwgwgwgwgwgw'];
    for (let j = 0; j < 64; j++) for (let i = 0; i < 128; i++) { const a = (j + 6) % 28; x.fillStyle = col[a < 14 ? pat[a][i % 12] : 'r']; x.fillRect(i * n, j * n, n, n); x.strokeStyle = 'rgba(0,0,0,.22)'; x.beginPath(); x.moveTo(i * n, j * n); x.lineTo(i * n + n / 2, j * n + n * .7); x.lineTo(i * n + n, j * n); x.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.repeat.set(1.5, 1); t.anisotropy = 8; return t;
  }
  setMode(m) { this.mode = m; if (m === 'auto') this.t = 0; }
  step(dt) {
    this.t += dt; const T = this.t, c = this.cur, cyc = T % 13; let smile = 0, grim = 0;
    if (this.mode === 'auto') { smile = cyc > 3 && cyc < 6.5 ? 1 : 0; grim = cyc > 8 && cyc < 12.2 ? 1 : 0; } else { smile = +(this.mode === 'smile'); grim = +(this.mode === 'grimace'); }
    const k = damp(dt, .16); c.smile += (smile - c.smile) * k; c.grim += (grim - c.grim) * k; c.jaw = c.smile * (.45 + .25 * Math.sin(T * 5)); const bl = (T + .4) % 3.7; c.blink = bl < .16 ? Math.sin(bl / .16 * Math.PI) : 0;
    const { pos, face } = this, B = face.pos, bump = (x, y, a, b, r) => Math.exp(-((x - a) ** 2 + (y - b) ** 2) / (r * r));
    for (let i = 0; i < face.count; i++) {
      const x = B[i * 3], y = B[i * 3 + 1], ax = Math.abs(x), s = Math.sign(x), m = bump(ax, y, .17, -.285, .11), ch = bump(ax, y, .3, -.04, .15); let dx = 0, dy = 0, dz = 0;
      dx += s * .045 * m * c.smile; dy += (.04 * m + .022 * ch) * c.smile; dz += (.02 * ch - .02 * m) * c.smile;
      dy -= .085 * c.jaw * smoothstep(-.272, -.30, y) * smoothstep(.5, .25, ax);
      const br = bump(ax, y, .1, .32, .11); dy -= (.035 * br + .035 * m) * c.grim; dx -= s * .02 * br * c.grim; dy += .02 * bump(ax, y, 0, -.35, .08) * c.grim;
      pos[i * 3] = x + dx; pos[i * 3 + 1] = y + dy; pos[i * 3 + 2] = B[i * 3 + 2] + dz;
    }
    const lid = Math.max(c.blink, c.grim * .32, c.smile * .22); for (const [u, d] of [[246, 7], [161, 163], [160, 144], [159, 145], [158, 153], [157, 154], [173, 155], [466, 249], [388, 390], [387, 373], [386, 374], [385, 380], [384, 381], [398, 382]]) for (let q = 0; q < 3; q++) pos[u * 3 + q] += (pos[d * 3 + q] - pos[u * 3 + q]) * lid * .92;
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.normal.array.set(CanonicalFace.normals(pos, face.index)); this.geo.attributes.normal.needsUpdate = true;
    // Mouvement de tête naturel (ou suivi du pointeur sur l'accueil)
    const h = this.head, f = this.follow; this.look.lerp(f || { x: Math.sin(T * .55) * .5 + Math.sin(T * 1.3) * .12, y: Math.sin(T * .42 + 1) * .22 }, damp(dt, .35));
    this.off.lerp(this.offset, damp(dt, .4)); h.rotation.set(-this.look.y * .6 + c.grim * .10, this.look.x, Math.sin(T * .47) * .09 + c.smile * Math.sin(T * 4.2) * .045, 'YXZ');
    h.position.set(this.off.x + this.look.x * .25, this.off.y + Math.sin(T * 1.1) * .04 + c.smile * Math.abs(Math.sin(T * 4.2)) * .07, 0); h.scale.setScalar(this.size); h.updateMatrixWorld();
    this.bust.position.set(this.off.x + this.look.x * .08, this.off.y, 0); this.bust.scale.setScalar(this.size); this.bust.rotation.y = this.look.x * .3;
    const v = new THREE.Vector3(); for (let i = 0; i < 478; i++) { const j = i < 468 ? i : (i < 473 ? 159 : 386); v.fromArray(pos, j * 3).applyMatrix4(h.matrixWorld); const o = this.lm[i]; o.x = v.x / W + .5; o.y = .5 - v.y / H; o.z = -v.z / W; }
    this.matrix = new THREE.Matrix4().compose(new THREE.Vector3(0, 0, -55), h.quaternion, new THREE.Vector3(1, 1, 1)).elements;
    const r = this.renderer, a = r.getClearAlpha(), cc = r.getClearColor(new THREE.Color()); r.setRenderTarget(this.target); r.setClearColor(0x0a1f18, 0); r.clear(); r.render(this.scene, this.camera); r.setRenderTarget(null); r.setClearColor(cc, a);
    return { landmarks: this.lm, matrix: this.matrix, scores: { mouthSmileLeft: c.smile * .85, mouthSmileRight: c.smile * .85, jawOpen: c.jaw * .5, browDownLeft: c.grim * .8, browDownRight: c.grim * .8, mouthFrownLeft: c.grim * .5, mouthFrownRight: c.grim * .5, mouthPucker: c.grim * .2 } };
  }
}
