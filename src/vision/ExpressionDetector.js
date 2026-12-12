import { damp, clamp } from '../util/math.js';

const avg = (a, b) => ((a || 0) + (b || 0)) / 2;
/** Scores MediaPipe → humeur (neutre / joyeux / grincheux) avec seuil réglable, hystérésis et durée minimale. */
export class ExpressionDetector {
  constructor() { this.sensitivity = 55; this.base = { smile: 0, grim: 0 }; this.reset(); }
  reset() { this.smile = this.grim = this.jaw = this.brow = this.pout = 0; this.mode = 'neutral'; this.hold = 0; this.candidate = 'neutral'; }
  get threshold() { return .65 - .5 * this.sensitivity / 100; }
  /** Mémorise le visage au repos : utile quand des sourcils bas ou des lunettes faussent la mesure. */
  calibrate() { this.base = { smile: clamp(this.rawSmile || 0, 0, .4), grim: clamp(this.rawGrim || 0, 0, .5) }; return this.base; }
  update(dt, s) {
    const k = damp(dt, .13);
    if (s) {
      this.rawSmile = avg(s.mouthSmileLeft, s.mouthSmileRight); this.brow += (avg(s.browDownLeft, s.browDownRight) - this.brow) * k;
      const pout = Math.max((s.mouthPucker || 0) * .75, avg(s.mouthFrownLeft, s.mouthFrownRight) * 1.3, (s.mouthShrugLower || 0) * .7, avg(s.noseSneerLeft, s.noseSneerRight)); this.pout += (pout - this.pout) * k;
      this.rawGrim = Math.max(avg(s.browDownLeft, s.browDownRight), pout);
      const re = (v, b) => clamp((v - b) / (1 - b)); // remise à l'échelle après calibrage
      const sm = re(this.rawSmile, this.base.smile), gr = re(this.rawGrim, this.base.grim) * (1 - sm * .8); // on ne peut pas sourire et bouder
      this.smile += (sm - this.smile) * k; this.grim += (gr - this.grim) * k; this.jaw += ((s.jawOpen || 0) - this.jaw) * k;
    } else { this.smile *= 1 - k; this.grim *= 1 - k; this.jaw *= 1 - k; }
    const on = this.threshold, off = on * .75; let want = this.mode; // hystérésis : on entre à 100 % du seuil, on sort à 75 %
    if (this.mode === 'joy' && this.smile < off || this.mode === 'grumpy' && this.grim < off) want = 'neutral';
    if (this.smile > on && this.smile >= this.grim) want = 'joy'; else if (this.grim > on && this.grim > this.smile) want = 'grumpy';
    if (want !== this.candidate) { this.candidate = want; this.hold = 0; } this.hold += dt;
    const need = { joy: .12, grumpy: .28, neutral: .35 }[want]; if (want !== this.mode && this.hold >= need) { this.mode = want; return true; } return false;
  }
  get label() {
    if (this.smile > Math.max(.62, this.threshold)) return 'Grand sourire'; if (this.smile > this.threshold * .85) return 'Sourire';
    if (this.grim > this.threshold * .85) return this.brow >= this.pout ? 'Sourcils froncés' : 'Moue'; if (this.jaw > .35) return 'Bouche ouverte'; return 'Neutre';
  }
}
