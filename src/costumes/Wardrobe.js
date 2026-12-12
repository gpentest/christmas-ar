import * as THREE from 'three';
import { Hat, Holly } from './Hat.js';
import { Glasses, makeBeard, makeMoustache, makeBrows } from './SantaCostume.js';
import { makeHair, makeLashes, Earrings, HAIR_COLORS } from './MrsSantaCostume.js';
import { RedNose, Antlers } from './Extras.js';
import { GrinchMode } from './GrinchMode.js';
import { clamp, nextFrame, Spring } from '../util/math.js';

export const ITEMS = {
  hat: 'Bonnet', beard: 'Barbe', moustache: 'Moustache', brows: 'Sourcils', glasses: 'Lunettes', hair: 'Cheveux bouclés',
  lashes: 'Cils', makeup: 'Maquillage', earrings: "Boucles d'oreilles", holly: 'Houx', nose: 'Nez rouge', antlers: 'Bois de renne',
};
export const COSTUMES = {
  santa: { name: 'Père Noël', items: ['hat', 'beard', 'moustache', 'brows', 'glasses'] },
  mrs: { name: 'Mère Noël', items: ['hat', 'hair', 'lashes', 'makeup', 'glasses', 'earrings', 'holly'] },
  grumpy: { name: 'Grincheux', items: ['hat', 'beard', 'moustache', 'brows', 'glasses'], grumpy: true },
  custom: { name: 'Sur mesure', items: ['hat', 'antlers', 'nose', 'holly'] },
};
export const HAT_COLORS = { rouge: ['Rouge Noël', 0x9c0b16], sapin: ['Vert sapin', 0x0d5230], nuit: ['Bleu nuit', 0x16295e], or: ['Or', 0xb07a1c] };
const PIVOT = { hat: [0, .5, -.3], glasses: [0, .142, .4], beard: [0, -.4, .2], moustache: [0, -.18, .38], brows: [0, .3, .3], hair: [0, .4, -.3], earrings: [0, -.1, -.14], holly: [-.3, .5, .3], nose: [0, -.07, .48], antlers: [0, .6, -.22], lashes: [0, .17, .25] };
export const NEUTRAL = () => ({ x: 0, y: 0, z: 0, s: 1, rx: 0, ry: 0, rz: 0 });
const V = new THREE.Vector3(), Q = new THREE.Quaternion();

/** Penderie : construit les accessoires, gère leur visibilité, leurs réglages et leurs animations. */
export class Wardrobe {
  constructor(scene, face, pose, skin, loader) { Object.assign(this, { scene, face, pose, skin, loader }); this.slots = {}; this.grinch = new GrinchMode(); this.density = 1; this.swx = new Spring(44, 6, .5); this.swz = new Spring(44, 6, .4);
    this.outfit = new THREE.Group(); this.outfitInner = new THREE.Group(); this.outfit.add(this.outfitInner); scene.head.add(this.outfit); this.allAdjust = NEUTRAL(); this.adjust('all', {}); }
  slot(id, object, field = null) {
    // support → réglage (taille, position) → humeur (mode grincheux) → modèle
    const tune = new THREE.Group(), mood = new THREE.Group(), p = PIVOT[id] || [0, 0, 0], fade = this.fades[id];
    mood.add(object); const inner = new THREE.Group(); inner.position.set(-p[0], -p[1], -p[2]); inner.add(mood); tune.add(inner); tune.position.set(...p); tune.visible = false; this.outfitInner.add(tune);
    this.slots[id] = { id, tune, mood, object, field, fade, pivot: p, on: false, cur: 0, adjust: NEUTRAL(), source: 'code' }; return object;
  }
  /** Construction progressive : on rend la main au navigateur entre deux modèles. */
  async build(progress) {
    this.fades = Object.fromEntries(Object.keys(ITEMS).map(k => [k, { value: 0 }])); const f = this.fades, { face, pose } = this;
    const steps = [
      ['bonnet', () => { this.hat = this.slot('hat', new Hat(f.hat)); }], ['lunettes', () => this.slot('glasses', new Glasses(f.glasses))],
      ['barbe', () => { this.beard = this.slot('beard', makeBeard(face, pose)); this.slots.beard.field = this.beard; }],
      ['moustache', () => { this.moustache = this.slot('moustache', makeMoustache(face, pose)); this.slots.moustache.field = this.moustache; this.brows = this.slot('brows', makeBrows(face, pose)); this.slots.brows.field = this.brows; }],
      ['cheveux', () => { this.hair = this.slot('hair', makeHair()); this.slots.hair.field = this.hair; this.lashes = this.slot('lashes', makeLashes(face, pose)); this.slots.lashes.field = this.lashes; }],
      ['accessoires', () => {
        this.earrings = this.slot('earrings', new Earrings(f.earrings)); this.nose = this.slot('nose', new RedNose(f.nose)); this.slot('antlers', new Antlers(f.antlers));
        // Le houx est cousu sur le bonnet : il suit son humeur et sa pose.
        const h = this.hat.holly; h.parent.remove(h); const holly = new Holly(f.holly); holly.position.copy(h.position); holly.rotation.copy(h.rotation); const carrier = new THREE.Group(); carrier.position.copy(this.hat.position); carrier.rotation.copy(this.hat.rotation); carrier.add(holly); this.slot('holly', carrier); this.hollyCarrier = carrier;
        this.slots.makeup = { id: 'makeup', on: false, cur: 0, fade: f.makeup, adjust: NEUTRAL(), source: 'code' };
      }],
    ];
    for (let i = 0; i < steps.length; i++) { progress?.(steps[i][0], i / steps.length); await nextFrame(); steps[i][1](); } progress?.('prêt', 1);
  }
  wear(items) { for (const id in this.slots) this.slots[id].on = items.includes(id); this.items = items; }
  adjust(id, a) {
    if (id === 'all') { const v = Object.assign(this.allAdjust, a), r = Math.PI / 180, P = [0, .2, 0]; this.outfitInner.position.set(-P[0], -P[1], -P[2]); this.outfit.position.set(v.x + P[0], v.y + P[1], v.z + P[2]); this.outfit.scale.setScalar(v.s); this.outfit.rotation.set(v.rx * r, v.ry * r, v.rz * r); return; }
    const s = this.slots[id]; if (!s) return; Object.assign(s.adjust, a); if (!s.tune) return; const v = s.adjust, r = Math.PI / 180; s.tune.position.set(s.pivot[0] + v.x, s.pivot[1] + v.y, s.pivot[2] + v.z); s.tune.scale.setScalar(v.s); s.tune.rotation.set(v.rx * r, v.ry * r, v.rz * r); }
  setHairColor(k) { const [, a, b] = HAIR_COLORS[k] || HAIR_COLORS.argent; this.hair.u.uRoot.value.set(a); this.hair.u.uTip.value.set(b); }
  setHatColor(k) { const c = new THREE.Color((HAT_COLORS[k] || HAT_COLORS.rouge)[1]), m = this.hat.cloth.material; m.color.copy(c); m.sheenColor.copy(c).lerp(new THREE.Color(0xff8060), .15); }
  /** Remplace un modèle en code par un GLB d'artiste (ou l'inverse). */
  async useModel(id, modelId) {
    const s = this.slots[id]; if (!modelId || modelId === 'code') { if (s.external) s.mood.remove(s.external); s.external = null; s.object.visible = true; s.source = 'code'; return; }
    const o = await this.loader.load(modelId, s.fade); if (s.external) s.mood.remove(s.external); s.external = o; s.mood.add(o); s.object.visible = false; s.source = modelId;
  }
  setDensity(d) { this.density = d; this.hat.setDensity(d); for (const k of ['beard', 'moustache', 'hair', 'brows']) this[k].setDensity(k === 'brows' ? Math.max(.7, d) : d); }
  update(dt, pose, g) {
    for (const id in this.slots) {
      const s = this.slots[id]; s.cur = clamp(s.cur + (s.on ? dt : -dt) / .35); s.fade.value = s.cur * pose.presence; if (s.tune) s.tune.visible = s.fade.value > .01; if (s.field) s.field.u.uFade.value = s.fade.value;
    }
    if (!pose.presence) return;
    // Gravité et inertie exprimées dans le repère de la tête
    Q.copy(pose.quaternion).invert(); V.set(0, -1, 0).applyQuaternion(Q); const gx = V.x, gy = V.y + 1, gz = V.z;
    const sx = this.swx.step(pose.angular.y * -3 + pose.angular.z * 4 - pose.linear.x * 7, dt), sz = this.swz.step(pose.angular.x * -3, dt);
    for (const [f, k] of [[this.beard, .55], [this.moustache, .12], [this.hair, .8]]) { f.u.uGrav.value.set(gx * k, gy * k, Math.max(-.25, gz * k)); f.u.uSway.value.set(sx * k, 0, sz * k); }
    this.grinch.apply(this, g); this.hat.update(dt, pose, g); this.earrings.update(dt, pose); this.nose.update(pose);
    const c = this.hollyCarrier.children[0], b = this.hat.body; this.hollyCarrier.position.copy(this.hat.position); this.hollyCarrier.position.y += b.position.y; this.hollyCarrier.rotation.z = b.rotation.z; c.scale.setScalar(1 + .05 * g);
    const u = this.skin.u, on = id => this.slots[id].fade.value; u.uHat.value = on('hat'); u.uBeard.value = on('beard'); u.uMake.value = on('makeup'); u.uSkin.value = g * pose.presence;
  }
}
