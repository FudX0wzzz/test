class ProceduralSoundFx {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx?.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType, gainPeak = 0.06, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playMenuBlip() {
    this.playTone(740, 0.06, 'square', 0.035);
    this.playTone(980, 0.07, 'square', 0.025, 0.035);
  }

  playEmotionPing() {
    this.playTone(660, 0.08, 'triangle', 0.05);
    this.playTone(880, 0.12, 'triangle', 0.05, 0.07);
  }

  playHealChime() {
    this.playTone(523.25, 0.12, 'sine', 0.05, 0);
    this.playTone(659.25, 0.12, 'sine', 0.05, 0.08);
    this.playTone(783.99, 0.16, 'sine', 0.055, 0.16);
    this.playTone(1046.5, 0.22, 'triangle', 0.04, 0.24);
  }

  playImpactThud() {
    this.playTone(150, 0.12, 'sawtooth', 0.06, 0);
    this.playTone(92, 0.16, 'triangle', 0.07, 0.04);
  }

  playLocationChime() {
    this.playTone(440, 0.14, 'triangle', 0.04, 0);
    this.playTone(554.37, 0.14, 'triangle', 0.04, 0.09);
    this.playTone(659.25, 0.2, 'triangle', 0.045, 0.18);
  }
}

export const soundFx = new ProceduralSoundFx();
