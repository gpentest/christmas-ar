/** Accès webcam : uniquement sur demande, arrêt complet à la sortie, erreurs traduites en codes clairs. */
export class CameraManager {
  constructor(video) { this.video = video; this.stream = null; this.onEnded = null; this.deviceId = null; }
  get active() { return !!this.stream?.active; }
  async start({ width = 1280, height = 720 } = {}) {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('mediaDevices absent'), { code: 'insecure' });
    this.stop();
    const video = { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 30 }, ...(this.deviceId ? { deviceId: { exact: this.deviceId } } : { facingMode: 'user' }) };
    try { this.stream = await navigator.mediaDevices.getUserMedia({ video, audio: false }); }
    catch (e) {
      const code = { NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'missing', OverconstrainedError: 'missing', NotReadableError: 'busy', AbortError: 'busy' }[e.name] || 'unknown';
      throw Object.assign(new Error(e.message), { code });
    }
    const track = this.stream.getVideoTracks()[0]; track.addEventListener('ended', () => { if (this.stream) { this.stop(); this.onEnded?.(); } });
    this.video.srcObject = this.stream; await this.video.play();
    if (!this.video.videoWidth) await new Promise(r => this.video.addEventListener('loadedmetadata', r, { once: true }));
    return track.getSettings();
  }
  async devices() { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch { return []; } }
  stop() { const s = this.stream; this.stream = null; s?.getTracks().forEach(t => t.stop()); this.video.srcObject = null; }
}
