/**
 * MediaPipe Face Landmarker + détourage, exécutés dans un worker : l'affichage reste fluide même si la détection est lente.
 * Au premier lancement, GPU et CPU sont chronométrés sur de vraies images et le plus rapide est gardé
 * (sur les puces Intel intégrées, le CPU gagne souvent car le GPU est déjà occupé par le rendu 3D).
 */
const KEY = 'christmas-ar:detecteur';
export class FaceTracker {
  constructor() { this.delegate = null; this.ms = 0; this.rate = 0; this.busy = false; this.ready = false; this.maskReady = false; this.n = 0; this.jobs = new Map(); this.width = 640; }
  spawn() {
    this.dead = null;
    this.worker = new Worker(new URL('./tracker.worker.js', import.meta.url));
    this.worker.onmessage = ({ data }) => { const j = this.jobs.get(data.id); this.jobs.delete(data.id); data.error ? j?.reject(new Error(data.error)) : j?.resolve(data.ok); };
    this.worker.onerror = e => { this.dead = new Error(e.message || 'Le détecteur ne démarre pas'); for (const j of this.jobs.values()) j.reject(this.dead); this.jobs.clear(); };
  }
  call(type, payload = {}, transfer = []) { if (this.dead) return Promise.reject(this.dead); return new Promise((resolve, reject) => { const id = ++this.n; this.jobs.set(id, { resolve, reject }); this.worker.postMessage({ id, type, ...payload }, transfer); }); }
  async grab(video) { const k = Math.min(1, this.width / video.videoWidth); return createImageBitmap(video, { resizeWidth: Math.round(video.videoWidth * k), resizeHeight: Math.round(video.videoHeight * k), resizeQuality: 'low' }); }
  async time(video, n = 7) { const t = []; for (let i = 0; i < n; i++) { const bitmap = await this.grab(video), r = await this.call('detect', { bitmap, ts: performance.now() }, [bitmap]); if (i > 1) t.push(r.ms); } return t.sort((a, b) => a - b)[t.length >> 1]; }
  async load(video, { software = false, progress } = {}) {
    if (this.ready) return; if (!this.worker) this.spawn(); let saved = null; try { saved = localStorage.getItem(KEY); } catch { /* ignoré */ }
    const order = software ? ['CPU'] : saved === 'CPU' ? ['CPU', 'GPU'] : saved === 'GPU' ? ['GPU', 'CPU'] : null, errors = [];
    try {
      if (order) { for (const d of order) try { await this.call('face', { delegate: d }); this.delegate = d; break; } catch (e) { errors.push(e); } }
      else {
        const score = {}; for (const d of ['GPU', 'CPU']) try { progress?.(`Réglage du détecteur (${d})…`); await this.call('face', { delegate: d }); score[d] = await this.time(video); this.delegate = d; } catch (e) { errors.push(e); }
        // Le CPU est chargé en dernier : on ne revient au GPU que s'il est nettement plus rapide.
        if (score.GPU && score.CPU && score.GPU < score.CPU * .8) { await this.call('face', { delegate: 'GPU' }); this.delegate = 'GPU'; } if (this.delegate) try { localStorage.setItem(KEY, this.delegate); } catch { /* ignoré */ }
      }
      if (!this.delegate) throw errors[0]; this.ready = true;
    } catch (e) { this.worker.terminate(); this.worker = null; throw Object.assign(new Error(e?.message || 'MediaPipe inaccessible'), { code: 'mediapipe' }); }
  }
  async loadMask() { if (this.maskReady) return; await this.call('segmenter', { delegate: 'CPU' }); this.maskReady = true; }
  /**
   * Envoie l'image courante si le worker est libre. onResult reçoit le résultat ET l'image analysée : c'est elle qu'on affiche,
   * donc le costume ne peut jamais se décaler du visage, même si la détection est lente.
   */
  async request(video, mask, onResult) {
    if (this.busy || !this.ready) return; this.busy = true; const captured = performance.now();
    try { const [bitmap, frame] = await Promise.all([this.grab(video), createImageBitmap(video, { imageOrientation: 'flipY' })]); let r; try { r = await this.call('detect', { bitmap, ts: Math.round(captured), mask: mask && this.maskReady }, [bitmap]); } catch (e) { frame.close(); throw e; } const end = performance.now(); if (this.lastEnd) this.rate += (1000 / Math.max(1, end - this.lastEnd) - this.rate) * .1; this.lastEnd = end; this.ms += (r.ms - this.ms) * (this.ms ? .1 : 1); this.fails = 0; onResult(r, captured, frame); }
    catch (e) { if (++this.fails === 12) this.onFail?.(e); this.fails ||= 1; } finally { this.busy = false; }
  }
}
