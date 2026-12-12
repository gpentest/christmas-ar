import { COSTUMES } from '../costumes/Wardrobe.js';
import { BACKGROUNDS } from '../config.js';
import { FRAMES } from '../photo/PhotoManager.js';
import { el } from './Settings.js';

const $ = id => document.getElementById(id);
/** Éléments d'interface : écrans, barre de commandes, état du suivi, messages. */
export class Interface {
  constructor(app) {
    this.app = app; const on = (id, f) => $(id).addEventListener('click', f);
    on('btn-start', () => app.enter('camera')); on('btn-camera', () => app.warmCamera()); on('btn-demo', () => app.enter('demo'));
    on('b-sound', () => app.set('sound', !app.settings.v.sound)); on('b-fx', () => app.set('fx', !app.settings.v.fx)); on('b-mirror', () => app.set('mirror', !app.settings.v.mirror));
    on('b-full', () => this.fullscreen()); on('b-settings', () => this.togglePanel()); on('b-quit', () => app.home()); on('b-photo', () => app.photo()); on('b-scenes', () => this.toggleScenes());
    on('rv-save', async () => { try { const r = await app.photos.download(); $('review-info').textContent = `${r.name}, ${r.width} × ${r.height} px, ${(r.size / 1e6).toFixed(1).replace('.', ',')} Mo`; this.toast('Photo téléchargée'); } catch (e) { this.toast('Téléchargement impossible : ' + e.message); } });
    on('rv-again', () => { $('review').close(); app.photo(); }); on('rv-close', () => $('review').close()); $('review').addEventListener('close', () => { if (!app.photos.busy) app.photos.discard(); });
    for (const k in COSTUMES) { const i = el('img', { src: `assets/icons/costume-${k}.jpg`, alt: '', width: 52, height: 52 }), b = el('button', { type: 'button', onclick: () => app.set('costume', k), dataset: { k } }, i, COSTUMES[k].name); b.setAttribute('role', 'radio'); $('costumes').append(b); }
    for (const k in BACKGROUNDS) { const m = el('span', { className: 'mini' }); if (k === 'studio') m.style.background = 'radial-gradient(circle at 50% 40%, #9b2a30, #2a070b)'; else if (k !== 'none') m.style.backgroundImage = `url(assets/backgrounds/${k}-mini.jpg)`; $('scenes').append(el('button', { type: 'button', dataset: { k }, onclick: () => app.set('background', k) }, m, BACKGROUNDS[k].name)); }
    for (const k in FRAMES) $('frames').append(el('button', { type: 'button', dataset: { k }, onclick: () => app.setFrame(k) }, FRAMES[k]));
    $('demo-bar').addEventListener('click', e => { const m = e.target.dataset.demo; if (m) { app.demo.setMode(m); this.mark($('demo-bar'), 'demo', m); } });
    $('home-try').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.act === 'costume') { const l = Object.keys(COSTUMES), v = app.settings.v; app.set('costume', l[(l.indexOf(v.costume) + 1) % l.length]); return; } const m = app.demo.mode === b.dataset.act ? 'neutral' : b.dataset.act; app.demo.setMode(m); for (const x of $('home-try').children) x.classList.toggle('on', x.dataset.act === m); });
    $('home').addEventListener('pointermove', e => { const s = app.settings.v.mirror ? -1 : 1; app.demo.follow = { x: s * (e.clientX / innerWidth - .72) * 1.1, y: (.45 - e.clientY / innerHeight) * .8 }; }); $('home').addEventListener('pointerleave', () => { app.demo.follow = null; });
    addEventListener('keydown', e => { if (app.screen !== 'live' || document.querySelector('dialog[open]') || /INPUT|SELECT/.test(e.target.tagName)) return; if (e.code === 'Space') { if (e.target.tagName === 'BUTTON') return; e.preventDefault(); app.photo(); } else if (e.key === 'f') this.fullscreen(); else if (e.key === 'r') this.togglePanel(); else if (e.key === 'Escape') { this.togglePanel(false); this.toggleScenes(false); } else if ('1234'.includes(e.key)) app.set('costume', Object.keys(COSTUMES)[e.key - 1]); });
  }
  mark(box, key, v) { for (const b of box.children) if (b.tagName === 'BUTTON') { const a = b.dataset[key] === v; b.classList.toggle('actif', a); b.setAttribute(b.getAttribute('role') === 'radio' ? 'aria-checked' : 'aria-pressed', a); } }
  sync(v) { this.mark($('costumes'), 'k', v.costume); this.mark($('scenes'), 'k', v.background); this.mark($('frames'), 'k', v.frame); for (const [id, k] of [['b-sound', 'sound'], ['b-fx', 'fx'], ['b-mirror', 'mirror']]) $(id).setAttribute('aria-pressed', v[k]); $('b-sound').querySelector('use').setAttribute('href', v.sound ? '#i-sound' : '#i-mute'); document.body.classList.toggle('mirror', v.mirror); }
  screen(name, kind) { document.body.dataset.screen = name; $('home').hidden = name !== 'home'; $('live').hidden = name !== 'live'; $('demo-bar').hidden = kind !== 'demo'; if (kind === 'demo') this.mark($('demo-bar'), 'demo', this.app.demo.mode); if (name !== 'live') { this.togglePanel(false); this.toggleScenes(false); } }
  loading(text, p) { $('loader-text').textContent = text; $('loader-bar').style.width = `${p * 100}%`; }
  busy(v, text) { $('loader').classList.toggle('busy', v); if (v) this.loading(text, .6); }
  cameraReady(v) { const b = $('btn-camera'); b.classList.toggle('ready', v); b.textContent = v ? 'Caméra prête' : 'Activer ma caméra'; }
  togglePanel(v) { this.app.panel.toggle(v); $('b-settings').setAttribute('aria-expanded', this.app.panel.open); }
  toggleScenes(v = $('scenes').hidden) { $('scenes').hidden = !v; $('b-scenes').setAttribute('aria-expanded', v); }
  async fullscreen() { try { document.fullscreenElement ? await document.exitFullscreen() : await document.documentElement.requestFullscreen(); } catch { this.toast("Le plein écran n'est pas autorisé par ce navigateur"); } }
  toast(t) { const n = $('toast'); n.textContent = t; n.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => n.classList.remove('on'), 3200); }
  cry(text, cls) { const c = $('cry'); c.className = ''; void c.offsetWidth; c.textContent = text; c.className = cls; this.crying = text; clearTimeout(this.ct); this.ct = setTimeout(() => { this.crying = ''; c.className = ''; c.textContent = ''; }, 2600); }
  count(n) { const c = $('count'); c.classList.remove('on'); c.textContent = n || ''; if (n) { void c.offsetWidth; c.classList.add('on'); } document.body.classList.toggle('shooting', n > 0); }
  flash() { const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on'); }
  async review() { const c = await this.app.photos.compose(), r = $('review-canvas'); r.width = c.width; r.height = c.height; r.getContext('2d').drawImage(c, 0, 0); $('review-info').textContent = `${c.width} × ${c.height} px. Elle n'est enregistrée que si vous la téléchargez.`; if (!$('review').open) $('review').showModal(); }
  status(app) {
    const p = app.pose, s = $('status'), q = p.seen ? Math.max(1, Math.ceil(p.quality * 4)) : 0; s.className = 'status glass ' + (p.seen ? 'ok' : p.lost < 1 ? '' : 'ko');
    $('status-text').textContent = p.seen ? 'Visage suivi' : p.lost < 1 ? 'Recherche du visage…' : 'Aucun visage'; [...$('bars').children].forEach((b, i) => b.classList.toggle('on', i < q));
    $('status-extra').textContent = p.seen && app.sourceKind === 'camera' ? `≈ ${Math.round(p.distanceCm / 5) * 5} cm` : '';
    let h = ''; if (app.sourceKind === 'camera' && p.seen && app.tracker.rate < 8 && app.level === 'eco') h = 'Ordinateur très sollicité : branchez le chargeur et fermez les autres applications.'; if (!p.seen && p.lost > 1.5) h = 'Placez votre visage face à la caméra, dans un endroit éclairé.'; else if (p.seen && p.scale < 1.5) h = 'Approchez-vous un peu.'; else if (p.seen && p.scale > 5.8) h = 'Reculez un peu pour voir tout le costume.'; else if (p.seen && app.light.cur.level < .16 && app.sourceKind === 'camera') h = 'Il fait sombre : ajoutez de la lumière devant vous.'; if ($('hint').textContent !== h) $('hint').textContent = h;
  }
}
