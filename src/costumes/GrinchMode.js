import { damp, lerp } from '../util/math.js';

/** Applique un niveau 0 → 1 de « mauvaise humeur » à tout le costume. Progressif et entièrement réversible. */
export class GrinchMode {
  constructor() { this.level = 0; }
  update(dt, target, rate = .45) {
    this.level += (target - this.level) * damp(dt, rate); if (Math.abs(target - this.level) < .002) this.level = target;
    return this.level;
  }
  apply(w, g) {
    const set = (f, v) => { if (f) for (const k in v) f.u[k].value = v[k]; };
    set(w.beard, { uMess: g * .5, uDensity: lerp(1, .62, g), uGrow: lerp(1.2, .78, g), uGrinch: g * .72 });
    set(w.moustache, { uMess: g * .45, uDensity: lerp(1, .7, g), uGrow: 1.2, uGrinch: g * .62 });
    set(w.brows, { uMess: g * .5, uFrown: g, uGrow: 1.2, uGrinch: g });
    set(w.hair, { uMess: g * .42, uGrow: 1.2, uDensity: lerp(1, .8, g), uGrinch: g * .85 });
    set(w.lashes, { uFrown: 0, uGrow: 1.2, uWidth: 1 + g * .5 });
    // Les lunettes glissent de travers sur le nez
    const gl = w.slots.glasses.mood; gl.position.set(0, -.045 * g, .03 * g); gl.rotation.set(.10 * g, 0, -.085 * g);
  }
}
