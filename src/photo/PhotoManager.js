const GOLD = '#d9b36a', GREEN = '#0b2a20', RED = '#a3121d', SNOW = '#f7f4ec';
export const FRAMES = { gala: 'Sapin & or', sucre: "Sucre d'orge", tirage: 'Tirage', aucun: 'Sans cadre' };
const wait = ms => new Promise(r => setTimeout(r, ms));

/** Studio photo : compte à rebours, capture haute résolution, cadres, téléchargement PNG. Rien n'est enregistré sans clic. */
export class PhotoManager {
  constructor({ scene, sound, onCount, onFlash }) { Object.assign(this, { scene, sound, onCount, onFlash }); this.frame = 'gala'; this.raw = null; this.busy = false; }
  async shoot({ ready = null, height = 1440, mirror = true, credits = [], message = '' }) {
    if (this.busy) return null; this.busy = true;
    try {
      for (let n = 3; n > 0; n--) { this.onCount(n); this.sound.tick(); await wait(1000); } this.onCount(0);
      // Si le visage vient d'être perdu, on lui laisse un instant pour revenir plutôt que de rater la photo.
      for (let i = 0; ready && !ready() && i < 25; i++) await wait(80);
      const c = this.scene.capture(height); this.sound.shutter(); this.onFlash();
      const raw = document.createElement('canvas'); raw.width = c.width; raw.height = c.height; const x = raw.getContext('2d');
      if (mirror) { x.translate(c.width, 0); x.scale(-1, 1); } x.drawImage(c, 0, 0);
      this.raw = raw; this.date = new Date(); this.credits = credits; this.message = message; return raw;
    } finally { this.busy = false; this.onCount(0); }
  }
  /** Compose la photo et son cadre : on peut changer de cadre sans refaire la photo. */
  async compose() {
    await Promise.all([document.fonts.load('600 40px Fraunces'), document.fonts.load('500 20px Figtree')]);
    const { raw } = this, W = raw.width, H = raw.height, u = H / 100, c = document.createElement('canvas'), f = this.frame, strip = 2.6 * u;
    const m = { gala: [3 * u, 3 * u, 12 * u], sucre: [4 * u, 4 * u, 12 * u], tirage: [5 * u, 5 * u, 17 * u], aucun: [0, 0, 0] }[f], [mx, mt, mb] = m; c.width = W + mx * 2; c.height = H + mt + mb + strip;
    const x = c.getContext('2d'), CW = c.width, CH = c.height, by = mt + H, bot = CH - strip; x.fillStyle = { gala: GREEN, sucre: SNOW, tirage: SNOW, aucun: GREEN }[f]; x.fillRect(0, 0, CW, CH);
    if (f === 'sucre') { x.save(); x.beginPath(); x.rect(0, 0, CW, bot); x.clip(); x.strokeStyle = RED; x.lineWidth = 3.2 * u; for (let i = -CH; i < CW + CH; i += 8 * u) { x.beginPath(); x.moveTo(i, CH + 5); x.lineTo(i + CH, -5); x.stroke(); } x.restore(); x.fillStyle = SNOW; x.fillRect(mx - u, by - u, W + 2 * u, mb); x.fillRect(mx - u, mt - u, W + 2 * u, H + 2 * u); }
    x.drawImage(raw, mx, mt);
    if (this.message) { x.save(); x.translate(mx + W * .5, mt + H * .91); x.rotate(-.04); x.font = `italic 700 ${9 * u}px Fraunces`; x.textAlign = 'center'; x.lineWidth = 1.3 * u; x.lineJoin = 'round'; x.strokeStyle = RED; x.fillStyle = SNOW; x.strokeText(this.message, 0, 0); x.fillText(this.message, 0, 0); x.restore(); }
    if (f === 'gala') { x.strokeStyle = GOLD; x.lineWidth = .35 * u; x.strokeRect(1.4 * u, 1.4 * u, CW - 2.8 * u, bot - 2 * u); x.lineWidth = .15 * u; x.strokeRect(mx - .5 * u, mt - .5 * u, W + u, H + u); for (const [a, b] of [[1.4, 1.4], [CW / u - 1.4, 1.4], [1.4, bot / u - .6], [CW / u - 1.4, bot / u - .6]]) star(x, a * u, b * u, 1.5 * u); }
    if (f !== 'aucun') {
      const ink = f === 'gala' ? GOLD : GREEN, cy = by + (f === 'gala' ? mb - 2 * u : mb - u) / 2, fit = (t, font, max) => { let s = 4.1 * u; do { x.font = font(s); s *= .96; } while (x.measureText(t).width > max && s > u); }; x.textBaseline = 'middle'; x.fillStyle = ink;
      x.textAlign = 'center'; fit('CHRISTMAS AR EXPERIENCE', s => `600 ${s}px Fraunces`, W * .56); x.fillText('CHRISTMAS AR EXPERIENCE', CW / 2, cy);
      x.font = `700 ${Math.min(2.7 * u, W * .03)}px Figtree`; x.textAlign = 'left'; x.fillStyle = f === 'gala' ? SNOW : RED; x.fillText('HETIC', mx + 1.2 * u, cy); x.textAlign = 'right'; x.font = `500 ${Math.min(2.3 * u, W * .026)}px Figtree`; x.fillText(this.date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }), CW - mx - 1.2 * u, cy);
    }
    x.fillStyle = '#06140f'; x.fillRect(0, bot, CW, strip); x.fillStyle = '#c9b98f'; x.textAlign = 'left'; x.textBaseline = 'middle'; const t = this.credits.join('  ·  '); let s = 1.3 * u; do { x.font = `400 ${s}px Figtree`; s *= .95; } while (x.measureText(t).width > CW - 2 * u && s > 5); x.fillText(t, u, bot + strip / 2);
    return this.final = c;
  }
  async download() {
    const c = this.final, b = await new Promise(r => c.toBlob(r, 'image/png')); if (!b) throw new Error('PNG impossible à créer');
    const p = n => String(n).padStart(2, '0'), d = this.date, name = `christmas-ar-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.png`;
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); return { name, size: b.size, width: c.width, height: c.height };
  }
  discard() { this.raw = this.final = null; }
}
function star(x, cx, cy, r) { x.fillStyle = GOLD; x.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, k = i % 2 ? .25 : i % 4 ? .6 : 1; x.lineTo(cx + Math.sin(a) * r * k, cy - Math.cos(a) * r * k); } x.fill(); }
