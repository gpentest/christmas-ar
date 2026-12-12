import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { lightUniforms } from './Strands.js';
import { clamp, damp } from '../util/math.js';

/** Lumières de la scène, accordées en continu à ce que voit la webcam (niveau, teinte, côté éclairé). */
export class LightingManager {
  constructor(renderer, scene) {
    this.key = new THREE.DirectionalLight(0xffffff, 2); this.key.castShadow = true;
    const sh = this.key.shadow; sh.mapSize.set(1024, 1024); sh.radius = 7; sh.blurSamples = 12; sh.bias = -.002; sh.normalBias = .02;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x8a7f78, 1);
    this.rim = new THREE.DirectionalLight(0xfff0dd, .6); this.rim.position.set(-3, 4, -6);
    scene.add(this.key, this.key.target, this.hemi, this.rim);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(renderer), .03).texture; pm.dispose();
    this.scene = scene; this.cv = document.createElement('canvas'); this.cv.width = 32; this.cv.height = 18; this.cx = this.cv.getContext('2d', { willReadFrequently: true });
    this.target = { level: .5, side: .25, up: .6, col: new THREE.Color(1, 1, 1) }; this.cur = { level: .5, side: .25, up: .6, col: new THREE.Color(1, 1, 1) };
    this.auto = true; this.next = 0; this.flash = 0; this.mood = 0; this.dir = new THREE.Vector3();
  }
  /** Analyse une vignette 32×18 de la vidéo (lecture locale, jamais conservée). */
  sample(video, pose, view, now) {
    if (!this.auto || now < this.next || !video) return; this.next = now + 250;
    const { cx, cv, target } = this; cx.drawImage(video, 0, 0, cv.width, cv.height);
    const d = cx.getImageData(0, 0, cv.width, cv.height).data, fx = (pose.position.x / view.w + .5) * cv.width, fy = (.5 - pose.position.y / view.h) * cv.height, fr = Math.max(1.5, pose.scale / view.w * cv.width * .6);
    let r = 0, g = 0, b = 0, n = 0, L = 0, R = 0, nl = 0, nr = 0, up = 0, dn = 0, nu = 0, nd = 0;
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) {
      const i = (y * cv.width + x) * 4, l = (d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11) / 255;
      r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
      if (pose.seen && Math.abs(y + .5 - fy) < fr && Math.abs(x + .5 - fx) < fr) { if (x + .5 < fx) { L += l; nl++; } else { R += l; nr++; } if (y + .5 < fy) { up += l; nu++; } else { dn += l; nd++; } }
    }
    r /= n; g /= n; b /= n; const m = Math.max(1, (r + g + b) / 3);
    target.level = m / 255; target.col.setRGB(r / m, g / m, b / m).lerp(new THREE.Color(1, 1, 1), .55);
    if (nl && nr) target.side = clamp((R / nr - L / nl) * 4, -.9, .9);
    if (nu && nd) target.up = clamp(.6 + (up / nu - dn / nd) * 1.5, .25, 1.1);
  }
  update(dt, pose) {
    const c = this.cur, t = this.auto ? this.target : { level: .5, side: .25, up: .6, col: new THREE.Color(1, 1, 1) }, k = damp(dt, .5);
    c.level += (t.level - c.level) * k; c.side += (t.side - c.side) * k; c.up += (t.up - c.up) * k; c.col.lerp(t.col, k);
    const e = clamp(.5 + c.level * 1.05, .5, 1.25) * (1 - .22 * this.mood);
    this.dir.set(c.side * .9 + .12, c.up, .95).normalize();
    const s = pose.scale; this.key.target.position.copy(pose.position); this.key.position.copy(this.dir).multiplyScalar(6 * s).add(pose.position);
    const cam = this.key.shadow.camera, r = 1.5 * s; if (Math.abs(cam.right - r) > .02 * r) { cam.left = cam.bottom = -r; cam.right = cam.top = r; cam.near = s; cam.far = 12 * s; cam.updateProjectionMatrix(); }
    this.key.color.copy(c.col); this.key.intensity = 2.3 * e + this.flash * 2.5; this.hemi.color.copy(c.col); this.hemi.intensity = 1.05 * e + this.flash; this.rim.intensity = .9 * e;
    this.envLevel = .55 * e;
    lightUniforms.uKeyDir.value.copy(this.dir); lightUniforms.uKeyCol.value.copy(c.col).multiplyScalar(.80 * e); lightUniforms.uAmb.value.copy(c.col).multiplyScalar(.40 * e); lightUniforms.uFlash.value = this.flash * .5;
  }
}
