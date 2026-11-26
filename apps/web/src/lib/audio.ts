class ArcadeAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private lastTickMs = 0;

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'triangle',
    gainLevel = 0.08,
    delaySec = 0,
    endFreq?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainLevel, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  playMoveTick(): void {
    const now = performance.now();
    if (now - this.lastTickMs < 95) return;
    this.lastTickMs = now;
    this.tone(185, 0.04, 'square', 0.02, 0, 210);
  }

  playCountdownStep(step: number): void {
    const freq = step === 3 ? 440 : step === 2 ? 523.25 : 659.25;
    this.tone(freq, 0.11, 'triangle', 0.075, 0);
  }

  playGoChime(): void {
    this.tone(880, 0.09, 'triangle', 0.08, 0);
    this.tone(1174.66, 0.18, 'triangle', 0.085, 0.07);
  }

  playCountdownBeep(urgent = false): void {
    this.tone(urgent ? 880 : 660, 0.09, 'sine', urgent ? 0.075 : 0.045, 0);
  }

  playDropStart(): void {
    this.tone(540, 0.24, 'sawtooth', 0.06, 0, 170);
  }

  playGrabSnap(): void {
    this.tone(240, 0.08, 'triangle', 0.09, 0, 110);
    this.tone(420, 0.07, 'square', 0.04, 0.03, 280);
  }

  playSlip(): void {
    this.tone(360, 0.22, 'sawtooth', 0.06, 0, 120);
  }

  playTurnStart(): void {
    this.tone(784, 0.08, 'sine', 0.08, 0);
    this.tone(1174.66, 0.18, 'sine', 0.08, 0.07);
  }

  playWin(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51];
    notes.forEach((freq, idx) => {
      this.tone(freq, 0.16, 'triangle', 0.09, idx * 0.075);
    });
  }
}

export const arcadeAudio = new ArcadeAudio();
