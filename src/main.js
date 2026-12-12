import * as THREE from 'three';
import { SceneManager } from './three/SceneManager.js';
import { LightingManager } from './three/LightingManager.js';
import { CanonicalFace } from './three/CanonicalFace.js';
import { FaceOcclusion } from './three/FaceOcclusion.js';
import { FaceSkin } from './three/FaceSkin.js';
import { ModelLoader } from './three/ModelLoader.js';
import { lightUniforms } from './three/Strands.js';
import { HeadPose } from './vision/HeadPose.js';
import { FaceTracker } from './vision/FaceTracker.js';
import { ExpressionDetector } from './vision/ExpressionDetector.js';
import { CameraManager } from './camera/CameraManager.js';
import { DemoSource } from './camera/DemoSource.js';
import { Wardrobe, COSTUMES, NEUTRAL } from './costumes/Wardrobe.js';
import { SnowEffect, SparkleEffect } from './effects/SnowEffect.js';
import { RainEffect, StormCloud } from './effects/RainEffect.js';
import { LightningEffect } from './effects/LightningEffect.js';
import { PhotoManager } from './photo/PhotoManager.js';
import { Sound } from './audio/Sound.js';
import { Interface } from './ui/Interface.js';
import { Settings, SettingsPanel } from './ui/Settings.js';
import { QUALITY, BACKGROUNDS, ERRORS } from './config.js';
import { clamp, damp, nextFrame } from './util/math.js';

const CRIES = { joy: ['Ho Ho Ho !'], grumpy: ['Grrrmbl…', 'Bah, Noël !', 'Pas de cadeaux !'] };

class App {
  async start() {
    this.settings = new Settings(); const v = this.settings.v; this.screen = 'loading'; this.sourceKind = 'demo';
    const canvas = document.getElementById('stage');
    this.scene = new SceneManager(canvas);
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); window.showMessage('Affichage 3D interrompu', 'La carte graphique a redémarré. Rechargez la page ; si cela se reproduit, choisissez la qualité « Économique » dans Réglages > Image.'); });
    this.camera = new CameraManager(document.getElementById('video')); this.tracker = new FaceTracker(); this.tracker.onFail = () => { if (this.sourceKind === 'camera') this.error('mediapipe'); }; this.expression = new ExpressionDetector(); this.sound = new Sound(); this.loader = new ModelLoader(); this.panel = new SettingsPanel(document.getElementById('panel'), this); this.ui = new Interface(this);
    this.photos = new PhotoManager({ scene: this.scene, sound: this.sound, onCount: n => this.ui.count(n), onFlash: () => this.ui.flash() });
    this.ui.loading('Ouverture de la malle à costumes…', .05);
    this.face = await CanonicalFace.load('vendor/mediapipe/canonical_face_model.obj'); await this.loader.manifest(); await nextFrame();
    this.pose = new HeadPose(this.face); this.light = new LightingManager(this.scene.renderer, this.scene.scene); this.occlusion = new FaceOcclusion(this.face, this.pose); this.skin = new FaceSkin(this.face, this.pose); this.scene.head.add(this.occlusion, this.skin);
    this.wardrobe = new Wardrobe(this.scene, this.face, this.pose, this.skin, this.loader);
    await this.wardrobe.build((t, p) => this.ui.loading(p < 1 ? `Confection : ${t}…` : 'Dernières retouches…', .1 + p * .8));
    this.demo = new DemoSource(this.scene.renderer, this.face); this.demo.setMode('neutral');
    this.snow = new SnowEffect(); this.sparkle = new SparkleEffect(); this.cloud = new StormCloud(); this.rain = new RainEffect(); this.bolt = new LightningEffect(() => this.sound.thunder()); this.scene.scene.add(this.snow, this.sparkle, this.cloud, this.rain, this.bolt);
    this.joy = 0; this.fps = 60; this.slow = 0; this.autoLevel = this.scene.software ? 'eco' : 'balanced'; this.storm = 0;
    for (const id in v.adjust) this.wardrobe.adjust(id, { ...NEUTRAL(), ...v.adjust[id] });
    this.wardrobe.setHairColor(v.hairColor); this.wardrobe.setHatColor(v.hatColor); this.applyQuality(); this.applyCostume(); this.useDemo(); this.ui.sync(v);
    for (const [slot, key] of [['hat', 'hatModel'], ['glasses', 'glassesModel']]) if (v[key] !== 'code') this.useModel(slot, key);
    if (v.background !== 'none') this.applyBackground();
    addEventListener('resize', () => { this.scene.resize(); this.layoutDemo(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.sound.rain(0); this.last = performance.now(); }); addEventListener('pagehide', () => this.camera.stop());
    for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => this.sound.unlock(), { once: true });
    this.camera.onEnded = () => { this.ui.cameraReady(false); if (this.sourceKind === 'camera') this.error('ended'); };
    this.last = performance.now(); this.loop = this.loop.bind(this); this.frame(this.last);
    window.appStarted = true; const q = new URLSearchParams(location.search); if (q.get('demo')) this.enter('demo'); else this.show('home'); requestAnimationFrame(this.loop);
  }

  // ——— Écrans ———
  show(screen) { this.screen = screen; this.ui.screen(screen, this.sourceKind); this.layoutDemo(); }
  layoutDemo() {
    const d = this.demo, v = this.scene.view, m = this.settings.v.mirror ? -1 : 1, wide = v.aspect > 1.1;
    if (this.screen === 'live') { d.offset.set(0, -.1); d.size = 2.45; } else if (wide) { d.offset.set(m * v.visibleW * .235, -.55); d.size = Math.min(3, v.visibleW * .19); } else { d.offset.set(0, 1.4); d.size = 2; }
  }
  useDemo() { this.sourceKind = 'demo'; this.scene.setSource(this.demo.target.texture, this.demo.width, this.demo.height, { linear: true, alpha: true }); this.skin.u.uVideo.value = this.demo.target.texture; this.skin.u.uLinear.value = 1; this.scores = null; this.scene.u.uUseMask.value = 0; this.light.auto = false; this.pose.lost = 1; this.expression.reset(); this.expression.base = { smile: 0, grim: 0 }; }
  async warmCamera() { if (this.camera.active) { this.ui.toast('La caméra est prête : démarrez l\'expérience'); return true; } try { const [w, h] = this.q.cam; await this.camera.start({ width: w, height: h }); this.ui.cameraReady(true); return true; } catch (e) { this.error(e.code); return false; } }
  async enter(kind) {
    if (this.entering) return; this.entering = true;
    try {
      this.demo.follow = null;
      if (kind === 'demo') { this.camera.stop(); this.ui.cameraReady(false); this.useDemo(); this.demo.setMode('auto'); return this.show('live'); }
      if (!await this.warmCamera()) return;
      const vid = this.camera.video; if (!this.tracker.ready) { this.ui.busy(true, 'Chargement du détecteur de visage…'); await nextFrame(); await this.tracker.load(vid, { software: this.scene.software, progress: t => this.ui.busy(true, t) }); }
      const first = await createImageBitmap(vid, { imageOrientation: 'flipY' }); this.videoTex?.dispose(); this.videoTex = new THREE.Texture(first); this.videoTex.flipY = false; this.videoTex.minFilter = this.videoTex.magFilter = THREE.LinearFilter; this.videoTex.generateMipmaps = false; this.videoTex.needsUpdate = true;
      this.sourceKind = 'camera'; this.scene.setSource(this.videoTex, vid.videoWidth, vid.videoHeight); this.skin.u.uVideo.value = this.videoTex; this.skin.u.uLinear.value = 0; this.pose.seen = false; this.pose.presence = 0; this.pose.lost = .5; this.expression.reset(); this.light.auto = this.settings.v.lightAuto; this.vt = -1; this.show('live');
      if (this.settings.v.background !== 'none') await this.applyBackground();
    } catch (e) { console.error(e); this.error(e.code || 'unknown'); } finally { this.entering = false; this.ui.busy(false); }
  }
  home() { this.camera.stop(); this.ui.cameraReady(false); this.sound.rain(0); this.setDebug(false); this.useDemo(); this.demo.setMode('neutral'); if (document.fullscreenElement) document.exitFullscreen(); this.show('home'); }
  async switchCamera(id) { this.camera.deviceId = id; this.camera.stop(); await this.enter('camera'); }
  error(code) {
    const [t, m] = ERRORS[code] || ERRORS.unknown; if (this.screen === 'live' && this.sourceKind === 'camera') this.home();
    window.showMessage(t, m, [{ label: 'Réessayer', primary: true, run: () => this.enter('camera') }, { label: 'Essayer sans caméra', run: () => this.enter('demo') }]);
  }

  // ——— Réglages ———
  set(k, x) {
    const v = this.settings.v; v[k] = x; this.settings.save();
    ({ costume: () => { this.applyCostume(); if (this.panel.open && this.panel.tab === 'costume') this.panel.render(); }, hatColor: () => this.wardrobe.setHatColor(x), hairColor: () => this.wardrobe.setHairColor(x), hatModel: () => this.useModel('hat', k), glassesModel: () => this.useModel('glasses', k), quality: () => { this.slow = 0; this.autoLevel = 'balanced'; this.applyQuality(); }, background: () => this.applyBackground(), lightAuto: () => { this.light.auto = x && this.sourceKind === 'camera'; }, mirror: () => this.layoutDemo(), sound: () => { this.sound.toggle(x); if (x) this.sound.unlock(); } })[k]?.();
    this.ui.sync(v); if (this.panel.open && this.panel.tab === 'image' && ['fx', 'mirror', 'sound'].includes(k)) this.panel.render();
  }
  applyCostume() { const v = this.settings.v; this.wardrobe.wear(v.items[v.costume]); this.settings.save(); }
  async useModel(slot, key) { const v = this.settings.v, id = v[key]; try { await this.wardrobe.useModel(slot, id); } catch (e) { v[key] = 'code'; this.settings.save(); await this.wardrobe.useModel(slot, 'code'); this.ui.toast(`${e.message}. La création originale est utilisée à la place.`); if (this.panel.open) this.panel.render(); } }
  get level() { const q = this.settings.v.quality; return q === 'auto' ? this.autoLevel : q; } get q() { return QUALITY[this.level] || QUALITY.balanced; }
  applyQuality() { const q = this.q, s = this.scene; document.body.dataset.q = this.level; s.maxPixels = q.px; s.pixelRatio = this.level === 'high' ? 2 : 1.5; s.resize(); this.tracker.width = this.level === 'eco' ? 480 : 640; this.light.key.castShadow = q.shadow; this.occlusion.shadow.visible = q.shadow; this.wardrobe.setDensity(q.hair); this.snow.setQuality(q.fx); this.rain.setQuality(q.fx); this.sparkle.rate = q.fx; }
  async applyBackground() {
    const k = this.settings.v.background; this.bgToken = k; if (k === 'none') { this.scene.setBackground(null); return; }
    try {
      if (this.sourceKind === 'camera' && !this.tracker.maskReady) { if (!this.tracker.ready) return; this.ui.toast('Préparation du détourage…'); await this.tracker.loadMask(); }
      const tex = k === 'studio' ? this.studio() : await new THREE.TextureLoader().loadAsync(`assets/backgrounds/${k}.jpg`); if (this.bgToken !== k) return tex.dispose(); if (this.bgTex && this.bgTex !== tex) this.bgTex.dispose(); this.bgTex = tex; tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; this.scene.setBackground(tex, [tex.image.width, tex.image.height]);
    } catch (e) { console.error(e); this.settings.v.background = 'none'; this.scene.setBackground(null); this.ui.sync(this.settings.v); this.ui.toast("Ce décor n'a pas pu être chargé. Vérifiez le serveur local, puis réessayez."); }
  }
  studio() { // fond de studio : dégradé éclairé et lumières floues
    const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; const x = c.getContext('2d'); let g = x.createRadialGradient(960, 430, 60, 960, 520, 1150); g.addColorStop(0, '#a8333a'); g.addColorStop(.45, '#641219'); g.addColorStop(1, '#1c0508'); x.fillStyle = g; x.fillRect(0, 0, 1920, 1080); x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 70; i++) { const r = 14 + (i * 37 % 46), a = i * 167.3 % 1920, b = (i * 91.7 % 1080), e = Math.abs(a - 960) / 960; x.fillStyle = `rgba(255,${180 + i % 40},${90 + i % 50},${.03 + .13 * e})`; x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); } return new THREE.CanvasTexture(c);
  }
  resetAll() { this.settings.reset(); const v = this.settings.v; for (const id of ['all', ...Object.keys(this.wardrobe.slots)]) this.wardrobe.adjust(id, NEUTRAL()); for (const k of ['hatColor', 'hairColor', 'hatModel', 'glassesModel', 'quality', 'background', 'lightAuto', 'sound', 'costume', 'sensitivity']) this.set(k, v[k]); this.panel.render(); this.ui.toast('Réglages par défaut rétablis'); }
  setDebug(x) { this.debug = x; document.getElementById('debug').hidden = !x; }

  // ——— Photo ———
  async photo() {
    if (this.photos.busy || document.querySelector('dialog[open]')) return; const v = this.settings.v; const w = this.wardrobe.slots, credits = [], glb = this.loader.list.filter(m => Object.values(w).some(s => s.source === m.id && s.on));
    for (const m of glb) credits.push(`« ${m.title} » par ${m.author}, ${m.license}`); credits.push(glb.length ? 'Autres modèles 3D : créations originales en code' : 'Modèles 3D : créations originales en code (Christmas AR Experience, HETIC)'); const b = BACKGROUNDS[v.background]?.credit; if (b) credits.push(`Décor : « ${b.title} », ${b.author}, ${b.license}`);
    const that = this; this.photos.frame = v.frame;
    try { if (await this.photos.shoot({ ready: () => this.pose.seen && this.pose.presence > .98, height: this.q.photo, mirror: v.mirror, credits, get message() { return that.ui.crying || (that.mode === 'joy' ? 'Ho Ho Ho !' : ''); } })) await this.ui.review(); } catch (e) { console.error(e); this.scene.resize(); this.ui.toast("La photo n'a pas pu être prise. Réessayez en qualité « Économique »."); }
  }
  async setFrame(k) { this.set('frame', k); this.photos.frame = k; if (this.photos.raw) await this.ui.review(); }

  // ——— Boucle ———
  loop(now) { requestAnimationFrame(this.loop); if (document.hidden || this.level === 'eco' && now - this.last < 27) return; // mode économique : 30 images par seconde suffisent
    this.frame(now); }
  /** Résultat du worker (arrive hors de la boucle d'affichage). */
  onDetection(r, captured, frame) {
    if (this.sourceKind !== 'camera') return frame.close(); const t = this.videoTex, old = t.image; t.image = frame; t.needsUpdate = true; old?.close?.(); if (frame.width !== this.scene.source.width || frame.height !== this.scene.source.height) this.scene.setSource(t, frame.width, frame.height);
    this.pose.ingest(r.landmarks, r.matrix, this.scene.view, captured); this.scores = r.landmarks ? r.scores : null; if (r.thumb) this.light.sample(r.thumb, this.pose, this.scene.view);
    if (!r.mask) return; const [w, h] = r.maskSize, u = this.scene.u; if (!this.mask || this.mask.image.width !== w) { this.mask?.dispose(); this.mask = new THREE.DataTexture(new Uint8Array(w * h), w, h, THREE.RedFormat); this.mask.magFilter = this.mask.minFilter = THREE.LinearFilter; this.mask.unpackAlignment = 1; }
    const d = this.mask.image.data, m = r.mask; for (let i = 0; i < d.length; i++) d[i] += (m[i] - d[i]) * .7; this.mask.needsUpdate = true; u.uMask.value = this.mask; u.uUseMask.value = 1; u.uTexel.value.set(1 / w, 1 / h);
  }
  frame(now) {
    const dt = clamp((now - this.last) / 1000, .001, .1), raw = now - this.last; this.last = now; const { pose, scene, demo, expression: ex } = this; let scores = this.scores;
    if (this.sourceKind === 'demo') { const r = demo.step(dt); pose.ingest(r.landmarks, r.matrix, scene.view, now); scores = r.scores; }
    else {
      const vid = this.camera.video;
      if (vid.readyState >= 2 && vid.currentTime !== this.vt) {
        this.vt = vid.currentTime;
        if (!this.tracker.busy) { this.tracker.request(vid, !!scene.bgTarget, (r, t, f) => this.onDetection(r, t, f)); }
      }
    }
    pose.update(dt); ex.sensitivity = this.settings.v.sensitivity; const changed = ex.update(dt, pose.seen ? scores : null), forced = COSTUMES[this.settings.v.costume].grumpy, was = this.mode;
    // Costume « Grincheux » : l'orage est permanent, sauf si l'on arrive à faire sourire la personne.
    this.mode = forced && ex.mode !== 'joy' ? 'grumpy' : ex.mode; if (this.mode !== was && (changed || forced) && this.mode !== 'neutral' && pose.seen) { const c = CRIES[this.mode]; if (this.screen === 'live') this.ui.cry(c[Math.floor(Math.random() * c.length)], this.mode); if (this.mode === 'joy') { this.sound.jingle(); if (this.settings.v.fx) this.sparkle.burst(pose, 34); } }
    const fx = this.settings.v.fx, g = this.wardrobe.grinch.update(dt, this.mode === 'grumpy' ? 1 : 0); this.joy += ((this.mode === 'joy' ? 1 : 0) - this.joy) * damp(dt, .3);
    const eased = g * g * (3 - 2 * g); this.storm += ((fx ? eased * pose.presence : 0) - this.storm) * damp(dt, .12);
    scene.setPose(pose); if (pose.presence > 0) { this.occlusion.update(); this.skin.update(); } this.occlusion.visible = this.skin.visible = pose.presence > 0; this.occlusion.shadow.material.opacity = .24 * pose.presence;
    this.wardrobe.update(dt, pose, eased); const floor = -scene.view.visibleH / 2, hat = this.wardrobe.slots.hat.on;
    const flash = this.bolt.update(dt, this.storm, this.cloud, floor); this.cloud.update(dt, this.storm, pose, scene.view, flash, hat); this.rain.update(dt, this.storm, this.cloud, flash); this.snow.update(dt, fx ? clamp(.28 + this.joy * .72 - eased) : 0, scene.view, scene.pxH, this.joy); this.sparkle.update(dt, fx ? this.joy : 0, pose, scene.pxH);
    this.light.flash = flash; this.light.mood = eased; this.light.update(dt, pose); lightUniforms.uTime.value = now / 1000 % 1000; const sg = eased * pose.presence; this.skin.u.uCover.value.copy(scene.u.uCover.value); for (const u of [scene.u, this.skin.u]) { u.uGrinch.value = sg; u.uJoy.value = this.joy; u.uFlash.value = flash; }
    if (this.screen === 'live' || this.sound.r) this.sound.rain(this.screen === 'live' ? this.storm : 0);
    scene.render();
    if (raw < 500) this.fps += (1000 / Math.max(raw, 1) - this.fps) * .04; this.adapt(dt); if (this.debug) this.drawPoints(); if (now > (this.uiNext || 0)) { this.uiNext = now + 120; if (this.screen === 'live') this.ui.status(this); this.panel.tick(this); }
  }
  /** Adaptation automatique à la puissance de la machine. */
  adapt(dt) { if (this.settings.v.quality !== 'auto' || this.screen === 'loading' || this.photos.busy) return; const heavy = this.fps < 24 || this.sourceKind === 'camera' && this.tracker.rate < 11; this.slow = heavy ? this.slow + dt : Math.max(0, this.slow - dt); if (this.slow > 4 && this.autoLevel !== 'eco') { this.autoLevel = 'eco'; this.slow = 0; this.applyQuality(); this.ui.toast('Qualité réduite pour garder une image fluide'); } }
  statsText() { const i = this.scene.renderer.info, d = this.scene.renderer.domElement, p = this.pose, deg = r => Math.round(r * 57.3); return [`${Math.round(this.fps)} images par seconde, ${d.width} × ${d.height} px`, `Qualité : ${this.q.name}`, `${Math.round(i.render.triangles / 1000)} k triangles, ${i.render.calls} appels de dessin`, `Détection : ${this.sourceKind === 'demo' ? 'mannequin' : `${this.tracker.delegate}, ${this.tracker.ms.toFixed(0)} ms, ${this.tracker.rate.toFixed(0)} par seconde`}`, `Tête : X ${deg(p.euler.x)}°, Y ${deg(p.euler.y)}°, Z ${deg(p.euler.z)}°`, `Carte graphique : ${this.scene.gpuName}`].join('\n'); }
  drawPoints() { const c = document.getElementById('debug'), x = c.getContext('2d'), v = this.scene.view, [w, h] = this.scene.css; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } x.clearRect(0, 0, w, h); if (!this.pose.seen) return; x.fillStyle = '#7dffb0'; const uv = this.pose.videoUv; for (let i = 0; i < 468; i++) x.fillRect(((uv[i * 2] - .5) * v.w / v.visibleW + .5) * w - 1, (.5 - (uv[i * 2 + 1] - .5) * v.h / v.visibleH) * h - 1, 2, 2); }
}

const app = new App(); window.christmasAR = app;
app.start().catch(e => {
  console.error(e); window.appStarted = true; document.getElementById('loader').remove();
  if (e.code === 'webgl') window.showMessage('Affichage 3D indisponible', "Ce navigateur n'a pas accès à WebGL 2.\n\nActivez « Utiliser l'accélération graphique » dans les paramètres système du navigateur, ou mettez-le à jour. Sans carte graphique, lancez Chrome avec --enable-unsafe-swiftshader : l'application passera en rendu logiciel, sur le processeur.");
  else window.showMessage('Chargement impossible', `Un fichier nécessaire n'a pas pu être chargé (${e.message}). Vérifiez que le serveur local tourne, puis rechargez.`);
});
