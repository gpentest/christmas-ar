// Petits outils mathématiques partagés.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
/** Coefficient de lissage exponentiel indépendant du nombre d'images par seconde. */
export const damp = (dt, tau) => 1 - Math.exp(-dt / tau);

/** Hasard déterministe (mulberry32) : les modèles sont identiques à chaque ouverture. */
export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export const fbm = (x, y, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * noise2(x, y); x *= 2.03; y *= 2.01; a *= .5; } return s; };

/**
 * Filtre One-Euro : très lisse à l'arrêt (supprime les tremblements), réactif en mouvement.
 * https://gery.casiez.net/1euro/
 */
export class OneEuro {
  constructor(minCutoff = 1.2, beta = 0.6, dCutoff = 1) { Object.assign(this, { minCutoff, beta, dCutoff }); this.reset(); }
  reset() { this.x = null; this.dx = 0; }
  static alpha(cutoff, dt) { const r = 2 * Math.PI * cutoff * dt; return r / (r + 1); }
  filter(v, dt) {
    if (this.x === null) { this.x = v; return v; }
    const d = (v - this.x) / dt;
    this.dx += (d - this.dx) * OneEuro.alpha(this.dCutoff, dt);
    this.x += (v - this.x) * OneEuro.alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt);
    return this.x;
  }
}

/** Ressort amorti (mouvement secondaire du bonnet, des boucles, des boucles d'oreilles). */
export class Spring {
  constructor(k = 60, c = 7, max = 1) { this.k = k; this.c = c; this.max = max; this.x = 0; this.v = 0; }
  step(force, dt) {
    const n = Math.max(1, Math.ceil(dt / .012)), h = Math.min(dt, .1) / n;
    for (let i = 0; i < n; i++) { this.v += (force - this.k * this.x - this.c * this.v) * h; this.x += this.v * h; }
    if (Math.abs(this.x) > this.max) { this.x = Math.sign(this.x) * this.max; this.v = 0; }
    return this.x;
  }
}
export const nextFrame = () => new Promise(r => setTimeout(r, 0));
