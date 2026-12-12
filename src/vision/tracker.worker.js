// Worker « classique » (MediaPipe y charge son WebAssembly avec importScripts). Les images reçues ne quittent jamais la page.
let lib, fs, face, seg, model, last = 0, lastSeg = 0, thumb, n = 0;
const base = self.location.href.replace(/src\/vision\/.*$/, '') + 'vendor/mediapipe/';
const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(`${u} : ${r.status}`); return new Uint8Array(await r.arrayBuffer()); };
const init = async () => { lib ||= await import(base + 'vision_bundle.mjs'); fs ||= await lib.FilesetResolver.forVisionTasks(base + 'wasm'); };
const handlers = {
  async face({ delegate }) {
    await init(); model ||= await get(base + 'face_landmarker.task'); face?.close(); face = null;
    face = await lib.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetBuffer: model.slice(), delegate }, canvas: new OffscreenCanvas(1, 1), runningMode: 'VIDEO', numFaces: 1, minFaceDetectionConfidence: .5, minFacePresenceConfidence: .5, minTrackingConfidence: .5, outputFaceBlendshapes: true, outputFacialTransformationMatrixes: true }); last = 0; return {};
  },
  async segmenter({ delegate }) { await init(); seg?.close(); seg = await lib.ImageSegmenter.createFromOptions(fs, { baseOptions: { modelAssetBuffer: await get(base + 'selfie_segmenter.tflite'), delegate }, canvas: new OffscreenCanvas(1, 1), runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false }); return {}; },
  detect({ bitmap, ts, mask }) {
    const t0 = performance.now(), out = { landmarks: null }, tr = [], r = face.detectForVideo(bitmap, last = Math.max(last + 1, ts));
    if (r.faceLandmarks.length && r.facialTransformationMatrixes?.length) { out.landmarks = r.faceLandmarks[0]; out.matrix = Array.from(r.facialTransformationMatrixes[0].data); out.scores = {}; for (const c of r.faceBlendshapes[0].categories) out.scores[c.categoryName] = c.score; }
    out.ms = performance.now() - t0;
    if (mask && seg) seg.segmentForVideo(bitmap, lastSeg = Math.max(lastSeg + 1, ts), s => { const m = s.confidenceMasks?.[0]; if (!m) return; const f = m.getAsFloat32Array(), d = new Uint8Array(f.length); for (let i = 0; i < d.length; i++) d[i] = f[i] * 255; out.mask = d; out.maskSize = [m.width, m.height]; tr.push(d.buffer); });
    if (n++ % 4 === 0) { thumb ||= new OffscreenCanvas(32, 18).getContext('2d', { willReadFrequently: true }); thumb.drawImage(bitmap, 0, 0, 32, 18); out.thumb = thumb.getImageData(0, 0, 32, 18).data; tr.push(out.thumb.buffer); } // vignette pour accorder la lumière
    bitmap.close(); return [out, tr];
  },
};
self.onmessage = async ({ data: { id, type, ...p } }) => { try { const r = await handlers[type](p); Array.isArray(r) ? postMessage({ id, ok: r[0] }, r[1]) : postMessage({ id, ok: r }); } catch (e) { p.bitmap?.close?.(); postMessage({ id, error: String(e?.message || e) }); } };
