/** Sons synthétisés (aucun fichier audio, donc aucune licence) : grelots, tonnerre, pluie, déclencheur. */
export class Sound {
  constructor() { this.enabled = true; this.rainLevel = 0; }
  unlock() { if (this.ctx) return this.ctx.resume(); const C = window.AudioContext || window.webkitAudioContext; if (!C) return; this.ctx = new C(); this.out = this.ctx.createGain(); this.out.gain.value = .5; this.out.connect(this.ctx.destination); const n = this.ctx.sampleRate * 2, b = this.noise = this.ctx.createBuffer(1, n, this.ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; }
  get ok() { return this.enabled && this.ctx?.state === 'running'; }
  toggle(v) { this.enabled = v; if (!v) this.rain(0); }
  bell(f, t, v = .12, d = .9) { const c = this.ctx; for (const [m, g] of [[1, 1], [2.76, .5], [5.4, .25]]) { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = f * m; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v * g, t + .004); a.gain.exponentialRampToValueAtTime(.0001, t + d / m ** .5); o.connect(a).connect(this.out); o.start(t); o.stop(t + d); } }
  jingle() { if (!this.ok) return; const t = this.ctx.currentTime; [[0, 1319], [.17, 1319], [.34, 1319], [.68, 1319], [.85, 1568], [1.02, 1047], [1.22, 1175], [1.32, 1319]].forEach(([d, f]) => this.bell(f, t + d)); }
  burst(dur, f0, f1, v, type = 'lowpass', delay = 0) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(), t = c.currentTime + delay; s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(v, t + .015); a.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(f).connect(a).connect(this.out); s.start(t, Math.random()); s.stop(t + dur); }
  thunder() { if (!this.ok) return; this.burst(.25, 3200, 400, .35, 'lowpass', .05); this.burst(2.4, 260, 45, 1.3, 'lowpass', .1); }
  shutter() { if (!this.ok) return; this.burst(.05, 5000, 2500, .5, 'bandpass'); this.burst(.06, 3500, 1800, .4, 'bandpass', .09); }
  tick() { if (this.ok) this.bell(880, this.ctx.currentTime, .1, .25); }
  rain(level) {
    if (!this.ctx) return; if (!this.r && level > .05 && this.ok) { const s = this.ctx.createBufferSource(), f = this.ctx.createBiquadFilter(), g = this.ctx.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'highpass'; f.frequency.value = 2400; g.gain.value = 0; s.connect(f).connect(g).connect(this.out); s.start(); this.r = { s, g }; }
    if (this.r) { this.r.g.gain.setTargetAtTime(this.enabled ? level * .07 : 0, this.ctx.currentTime, .3); if (level < .02) { this.r.s.stop(this.ctx.currentTime + 1.2); this.r = null; } }
  }
}
