import { COSTUMES, ITEMS, HAT_COLORS, NEUTRAL } from '../costumes/Wardrobe.js';
import { HAIR_COLORS } from '../costumes/MrsSantaCostume.js';
import { BACKGROUNDS, QUALITY, LIBS } from '../config.js';

const KEY = 'christmas-ar:reglages';
const DEFAULTS = () => ({ costume: 'santa', items: Object.fromEntries(Object.entries(COSTUMES).map(([k, c]) => [k, [...c.items]])), adjust: {}, hatColor: 'rouge', hairColor: 'argent', hatModel: 'code', glassesModel: 'code', sensitivity: 55, fx: true, sound: true, mirror: true, quality: 'auto', lightAuto: true, background: 'none', frame: 'gala' });
/** Préférences : seuls des réglages d'affichage sont gardés dans le navigateur, jamais d'image. */
export class Settings {
  constructor() { this.v = DEFAULTS(); try { const s = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k in this.v) if (typeof s[k] === typeof this.v[k]) this.v[k] = s[k]; for (const k in COSTUMES) if (!Array.isArray(this.v.items[k])) this.v.items[k] = [...COSTUMES[k].items]; if (!COSTUMES[this.v.costume]) this.v.costume = 'santa'; } catch { /* réglages illisibles : valeurs par défaut */ } }
  save() { clearTimeout(this.t); this.t = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(this.v)); } catch { /* navigation privée */ } }, 200); }
  reset() { const v = DEFAULTS(); for (const k in v) this.v[k] = v[k]; this.save(); }
}

export const el = (tag, props = {}, ...kids) => { const { dataset, ...p } = props, e = Object.assign(document.createElement(tag), p); Object.assign(e.dataset, dataset); e.append(...kids.filter(k => k != null)); return e; };
export const choice = (options, value, pick, deco) => { const box = el('div', { className: 'chips' }); for (const [k, label] of options) { const b = el('button', { type: 'button', onclick: () => { for (const c of box.children) c.classList.toggle('actif', c === b); pick(k); } }, deco?.(k), label); b.classList.toggle('actif', k === value); box.append(b); } return box; };
const toggle = (label, value, set) => { const b = el('button', { type: 'button', className: 'switch', onclick: () => { const v = b.getAttribute('aria-checked') !== 'true'; b.setAttribute('aria-checked', v); set(v); } }, label); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', value); return b; };
const range = (label, value, min, max, step, unit, set) => { const o = el('output', {}, fmt(value, unit)), i = el('input', { type: 'range', min, max, step, value, oninput: () => { o.textContent = fmt(+i.value, unit); set(+i.value); } }); i.setAttribute('aria-label', label); return el('label', { className: 'field' }, el('span', {}, label), o, i); };
const fmt = (v, u) => u === '%' ? `${Math.round(v * 100)} %` : u === '°' ? `${Math.round(v)}°` : u === 'n' ? `${Math.round(v)}` : v.toFixed(2).replace('.', ',');
const h3 = t => el('h3', {}, t), note = t => el('p', {}, t);

/** Panneau de réglages : Costume, Ajuster, Humeur, Image, Crédits. */
export class SettingsPanel {
  constructor(root, app) { this.root = root; this.app = app; this.tab = 'costume'; this.target = 'all'; this.expert = false; }
  get open() { return !this.root.hidden; }
  toggle(v = !this.open) { this.root.hidden = !v; document.body.classList.toggle('panel-open', v); if (v) this.render(); }
  render() {
    const tabs = { costume: 'Costume', ajuster: 'Ajuster', humeur: 'Humeur', image: 'Image', credits: 'Crédits' }, bar = el('div', { className: 'tabs' }); bar.setAttribute('role', 'tablist');
    for (const k in tabs) { const b = el('button', { type: 'button', onclick: () => { this.tab = k; this.render(); } }, tabs[k]); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', k === this.tab); bar.append(b); }
    this.gauges = this.stats = null; this.root.replaceChildren(bar, el('div', { className: 'pane' }, ...this[this.tab]()));
  }
  costume() {
    const { app } = this, v = app.settings.v, worn = v.items[v.costume], box = el('div', { className: 'chips' });
    for (const k in ITEMS) { const b = el('button', { type: 'button', onclick: () => { const i = worn.indexOf(k); i < 0 ? worn.push(k) : worn.splice(i, 1); b.classList.toggle('actif', i < 0); b.setAttribute('aria-pressed', i < 0); app.applyCostume(); } }, ITEMS[k]); b.classList.toggle('actif', worn.includes(k)); b.setAttribute('aria-pressed', worn.includes(k)); box.append(b); }
    const dot = map => k => el('i', { style: `background:#${map[k].at(-1).toString(16).padStart(6, '0')}` }), out = [h3(`Accessoires : ${COSTUMES[v.costume].name}`), box, h3('Couleur du bonnet'), choice(Object.entries(HAT_COLORS).map(([k, c]) => [k, c[0]]), v.hatColor, k => app.set('hatColor', k), dot(HAT_COLORS)), h3('Couleur des cheveux'), choice(Object.entries(HAIR_COLORS).map(([k, c]) => [k, c[0]]), v.hairColor, k => app.set('hairColor', k), dot(HAIR_COLORS))];
    for (const [slot, key, label] of [['hat', 'hatModel', 'Modèle du bonnet'], ['glasses', 'glassesModel', 'Modèle des lunettes']]) { const l = app.loader.forSlot(slot); if (l.length) out.push(h3(label), choice([['code', 'Création originale'], ...l.map(m => [m.id, `${m.author} (GLB)`])], v[key], k => app.set(key, k))); }
    out.push(el('div', { className: 'row' }, el('button', { className: 'btn', onclick: () => { v.items[v.costume] = [...COSTUMES[v.costume].items]; app.applyCostume(); this.render(); } }, "Rétablir ce costume"))); return out;
  }
  ajuster() {
    const { app } = this, v = app.settings.v, a = { ...NEUTRAL(), ...v.adjust[this.target] }, set = (k, x) => { a[k] = x; v.adjust[this.target] = { ...a }; app.wardrobe.adjust(this.target, a); app.settings.save(); };
    const sel = el('select', { onchange: () => { this.target = sel.value; this.render(); } }, el('option', { value: 'all' }, "Tout le costume"), ...Object.keys(ITEMS).filter(k => k !== 'makeup').map(k => el('option', { value: k }, ITEMS[k]))); sel.value = this.target; sel.setAttribute('aria-label', 'Élément à régler');
    const out = [h3('Élément à régler'), sel, range('Taille', a.s, .6, 1.5, .01, '%', x => set('s', x)), range('Hauteur', a.y, -.5, .5, .005, '', x => set('y', x)), range('Côté', a.x, -.5, .5, .005, '', x => set('x', x)), range('Profondeur', a.z, -.5, .5, .005, '', x => set('z', x)), toggle('Réglages avancés', this.expert, x => { this.expert = x; app.setDebug(false); this.render(); })];
    if (this.expert) out.push(range('Rotation X', a.rx, -90, 90, 1, '°', x => set('rx', x)), range('Rotation Y', a.ry, -180, 180, 1, '°', x => set('ry', x)), range('Rotation Z', a.rz, -90, 90, 1, '°', x => set('rz', x)), toggle('Afficher les 478 points du visage', app.debug, x => app.setDebug(x)),
      el('div', { className: 'row' }, el('button', { className: 'btn', onclick: async () => { const t = JSON.stringify({ [this.target]: a }); try { await navigator.clipboard.writeText(t); app.ui.toast('Valeurs copiées'); } catch { window.showMessage('Valeurs à copier', t, [{ label: 'Fermer', primary: true }]); } } }, 'Copier les valeurs')), this.stats = el('div', { className: 'stats' }));
    out.push(el('div', { className: 'row' }, el('button', { className: 'btn', onclick: () => { delete v.adjust[this.target]; app.wardrobe.adjust(this.target, NEUTRAL()); app.settings.save(); this.render(); } }, 'Réinitialiser'))); return out;
  }
  humeur() {
    const { app } = this, g = (label, cls) => { const i = el('i'), b = el('b'); return { i, b, root: el('div', { className: 'gauge ' + cls }, label, el('div', {}, i, b)) }; }; const s = g('Sourire', ''), r = g('Grimace', 'grim'), l = el('p'); this.gauges = { s, r, l };
    return [h3('Votre expression'), l, s.root, r.root, note("Le trait marque le seuil : quand la jauge le dépasse, l'ambiance change."), range('Sensibilité', app.settings.v.sensitivity, 0, 100, 1, 'n', x => app.set('sensitivity', x)), h3('Calibrage'), note("Si l'orage se déclenche alors que vous êtes au repos, gardez un visage neutre et calibrez."), el('div', { className: 'row' }, el('button', { className: 'btn', onclick: () => { if (!app.pose.seen) return app.ui.toast('Placez-vous d\'abord face à la caméra'); app.expression.calibrate(); app.ui.toast('Visage neutre enregistré pour cette session'); } }, 'Calibrer mon visage neutre'), el('button', { className: 'btn', onclick: () => { app.expression.base = { smile: 0, grim: 0 }; app.ui.toast('Calibrage effacé'); } }, 'Effacer'))];
  }
  image() {
    const { app } = this, v = app.settings.v, out = [h3('Qualité graphique'), choice([['auto', 'Automatique'], ...Object.entries(QUALITY).map(([k, q]) => [k, q.name])], v.quality, k => app.set('quality', k)), note('Automatique : la qualité baisse si la fluidité passe sous 24 images par seconde.'), h3('Affichage'), toggle('Effets visuels', v.fx, x => app.set('fx', x)), toggle("Accorder la lumière à la webcam", v.lightAuto, x => app.set('lightAuto', x)), toggle('Mode miroir', v.mirror, x => app.set('mirror', x)), toggle('Sons', v.sound, x => app.set('sound', x))];
    const cam = el('div'); out.push(cam, h3('Performances'), this.stats = el('div', { className: 'stats' })); if (app.sourceKind === 'camera') app.camera.devices().then(d => { if (d.length < 2) return; const s = el('select', { onchange: () => app.switchCamera(s.value) }, ...d.map((x, i) => el('option', { value: x.deviceId }, x.label || `Caméra ${i + 1}`))); s.value = app.camera.deviceId || app.camera.stream?.getVideoTracks()[0].getSettings().deviceId || ''; s.setAttribute('aria-label', 'Caméra'); cam.append(h3('Caméra'), s); });
    out.push(el('div', { className: 'row' }, el('button', { className: 'btn', onclick: () => app.resetAll() }, 'Tout réinitialiser'))); return out;
  }
  credits() {
    const { app } = this, card = c => { const a = /^https?:\/\//.test(c.url || '') ? el('a', { href: c.url, target: '_blank', rel: 'noopener noreferrer' }, new URL(c.url).hostname) : null; return el('div', { className: 'credit' }, el('b', {}, c.title), `${c.author}. Licence ${c.license}. `, a); };
    const glb = app.loader.list.filter(m => app.loader.loaded.has(m.id)), left = app.loader.list.filter(m => !app.loader.loaded.has(m.id));
    return [h3('Modèles 3D'), el('div', { className: 'credit' }, el('b', {}, 'Créations originales, générées en code'), 'Bonnet, fourrure, barbe, moustache, sourcils, cheveux, cils, lunettes rondes, houx, boucles d\'oreilles, nez, bois de renne, nuage et mannequin. Ces modèles ne proviennent d\'aucun fichier d\'artiste.'), ...(glb.length ? [h3("Modèles d'artistes chargés"), ...glb.map(card)] : []), ...(left.length ? [h3('Disponibles dans « Costume »'), ...left.map(card)] : []), h3('Photos de décor'), ...Object.values(BACKGROUNDS).filter(b => b.credit).map(b => card(b.credit)), h3('Logiciels'), ...LIBS.map(card), note('Masterclass HETIC, porte ouverte du 12 décembre 2026.')];
  }
  tick(app) {
    if (!this.open) return; if (this.gauges) { const { s, r, l } = this.gauges, e = app.expression, t = `${e.threshold * 100}%`; s.i.style.width = `${e.smile * 100}%`; r.i.style.width = `${e.grim * 100}%`; s.b.style.left = r.b.style.left = t; l.textContent = `Détecté : ${app.pose.seen ? e.label : 'aucun visage'}`; }
    if (this.stats) this.stats.innerText = app.statsText();
  }
}
