import { FilesetResolver, FaceLandmarker, ImageSegmenter } from '@mediapipe/tasks-vision';

const BASE = 'vendor/mediapipe/';
let fileset; const getFileset = () => fileset ||= FilesetResolver.forVisionTasks(BASE + 'wasm').catch(e => { fileset = null; throw e; });
async function buffer(url) { const r = await fetch(url); if (!r.ok) throw new Error(`${url} : ${r.status}`); return new Uint8Array(await r.arrayBuffer()); }

/** MediaPipe Face Landmarker : 478 points, blendshapes, matrice de pose. Essaie le GPU puis bascule sur le CPU. */
export class FaceTracker {
  constructor() { this.delegate = null; this.ms = 0; this.lastTs = 0; }
  async load(preferCpu = false) {
    try {
      const fs = await getFileset(); this.model ||= await buffer(BASE + 'face_landmarker.task');
      for (const delegate of preferCpu ? ['CPU'] : ['GPU', 'CPU']) {
        try {
          this.task = await FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetBuffer: this.model.slice(), delegate }, runningMode: 'VIDEO', numFaces: 1, minFaceDetectionConfidence: .5, minFacePresenceConfidence: .5, minTrackingConfidence: .5, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true });
          this.delegate = delegate; return;
        } catch (e) { if (delegate === 'CPU') throw e; console.warn('MediaPipe : GPU indisponible, passage en CPU.', e); }
      }
    } catch (e) { throw Object.assign(new Error(e?.message || 'MediaPipe inaccessible'), { code: 'mediapipe' }); }
  }
  detect(video, now) {
    const ts = Math.max(this.lastTs + 1, Math.round(now)); this.lastTs = ts; const t0 = performance.now(); let r;
    try { r = this.task.detectForVideo(video, ts); } catch (e) { if (this.delegate === 'GPU' && !this.reloading) { this.reloading = true; this.load(true).finally(() => this.reloading = false); } return null; }
    this.ms += (performance.now() - t0 - this.ms) * .1;
    if (!r.faceLandmarks.length || !r.facialTransformationMatrixes?.length) return { landmarks: null };
    const scores = this.scores ||= {}; for (const c of r.faceBlendshapes[0].categories) scores[c.categoryName] = c.score;
    return { landmarks: r.faceLandmarks[0], matrix: r.facialTransformationMatrixes[0].data, scores };
  }
}

/** Détourage de la personne (chargé seulement si un décor est choisi). */
export class PersonSegmenter {
  async load(THREE, cpu) {
    if (this.task) return; const fs = await getFileset(), model = await buffer(BASE + 'selfie_segmenter.tflite');
    for (const delegate of cpu ? ['CPU'] : ['GPU', 'CPU']) { try { this.task = await ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetBuffer: model.slice(), delegate }, runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false }); break; } catch (e) { if (delegate === 'CPU') throw e; } }
    this.THREE = THREE; this.lastTs = 0;
  }
  run(video, now) {
    const ts = Math.max(this.lastTs + 1, Math.round(now)); this.lastTs = ts; let ok = false;
    this.task.segmentForVideo(video, ts, res => {
      const m = res.confidenceMasks?.[0]; if (!m) return; const f = m.getAsFloat32Array(), n = f.length;
      if (!this.data || this.data.length !== n) { this.data = new Uint8Array(n); this.tex?.dispose(); const T = this.THREE; this.tex = new T.DataTexture(this.data, m.width, m.height, T.RedFormat); this.tex.magFilter = this.tex.minFilter = T.LinearFilter; this.tex.unpackAlignment = 1; this.size = [m.width, m.height]; }
      const d = this.data; for (let i = 0; i < n; i++) d[i] += (f[i] * 255 - d[i]) * .6; // lissage temporel du contour
      this.tex.needsUpdate = true; ok = true;
    });
    return ok;
  }
}
