export type MusicMood = 'menu' | 'meadow' | 'cavern' | 'factory' | 'boss' | 'victory';

// Procedural Web Audio API SFX & chiptune loop synthesizer
export class AudioEngine {
  private ctx: AudioContext | null = null;
  public sfxVolume = 0.65;
  public musicVolume = 0.35;
  public muted = false;

  private currentMood: MusicMood | null = null;
  private musicInterval: ReturnType<typeof setInterval> | null = null;
  private stepIndex = 0;

  public unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType = 'triangle',
    gainLevel = 0.25,
    delay = 0
  ): void {
    if (this.muted || !this.ctx || this.sfxVolume <= 0.01) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);

    const vol = gainLevel * this.sfxVolume;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.onended = () => {
      osc.disconnect();
      gain.disconnect();
    };
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playJump(isDouble = false): void {
    if (isDouble) {
      this.tone(420, 880, 0.16, 'sine', 0.25);
      this.tone(630, 1120, 0.14, 'triangle', 0.18, 0.04);
    } else {
      this.tone(260, 580, 0.14, 'triangle', 0.25);
    }
  }

  public playHornAttack(): void {
    this.tone(520, 190, 0.11, 'sawtooth', 0.2);
  }

  public playChiliDash(): void {
    this.tone(180, 620, 0.18, 'sawtooth', 0.26);
    this.tone(360, 120, 0.22, 'square', 0.16, 0.03);
  }

  public playCryoShot(): void {
    this.tone(920, 480, 0.15, 'sine', 0.24);
    this.tone(1340, 760, 0.12, 'triangle', 0.18, 0.03);
  }

  public playFreeze(): void {
    this.tone(780, 1560, 0.18, 'sine', 0.24);
  }

  public playCheeseShock(): void {
    this.tone(240, 980, 0.22, 'square', 0.22);
    this.tone(880, 440, 0.18, 'sawtooth', 0.18, 0.06);
  }

  public playSwitchElement(idx: number): void {
    const base = [523.25, 587.33, 659.25, 783.99][idx % 4];
    this.tone(base, base * 1.25, 0.09, 'triangle', 0.2);
  }

  public playTacoCollect(): void {
    this.tone(523.25, 659.25, 0.09, 'triangle', 0.25, 0);
    this.tone(659.25, 783.99, 0.09, 'triangle', 0.25, 0.07);
    this.tone(783.99, 1046.5, 0.16, 'sine', 0.28, 0.14);
  }

  public playSacredUnlock(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, i) => this.tone(n, n * 1.02, 0.2, 'triangle', 0.28, i * 0.08));
  }

  public playFiestaStart(): void {
    const notes = [440, 554.37, 659.25, 880, 1108.73];
    notes.forEach((n, i) => this.tone(n, n * 1.05, 0.16, 'square', 0.22, i * 0.05));
  }

  public playHurt(): void {
    this.tone(240, 85, 0.24, 'sawtooth', 0.3);
  }

  public playEnemyHit(): void {
    this.tone(320, 140, 0.1, 'square', 0.2);
  }

  public playBounce(): void {
    this.tone(220, 760, 0.22, 'sine', 0.28);
  }

  public playDialogueBlip(): void {
    this.tone(640 + Math.random() * 140, 680, 0.035, 'sine', 0.1);
  }

  public setMusicMood(mood: MusicMood): void {
    if (this.currentMood === mood && this.musicInterval) return;
    this.currentMood = mood;
    this.stepIndex = 0;

    if (this.musicInterval) {
      clearInterval(this.musicInterval);
      this.musicInterval = null;
    }

    if (typeof window === 'undefined') return;

    const patterns: Record<MusicMood, { tempoMs: number; notes: number[]; wave: OscillatorType }> = {
      menu: {
        tempoMs: 260,
        notes: [261.6, 329.6, 392.0, 523.3, 392.0, 329.6, 293.7, 349.2],
        wave: 'triangle',
      },
      meadow: {
        tempoMs: 220,
        notes: [293.7, 369.99, 440.0, 587.3, 440.0, 369.99, 329.6, 440.0],
        wave: 'triangle',
      },
      cavern: {
        tempoMs: 280,
        notes: [220.0, 261.6, 329.6, 440.0, 392.0, 329.6, 261.6, 246.9],
        wave: 'sine',
      },
      factory: {
        tempoMs: 190,
        notes: [196.0, 233.1, 293.7, 392.0, 293.7, 261.6, 233.1, 196.0],
        wave: 'square',
      },
      boss: {
        tempoMs: 155,
        notes: [146.8, 146.8, 220.0, 207.7, 146.8, 174.6, 164.8, 138.6],
        wave: 'sawtooth',
      },
      victory: {
        tempoMs: 210,
        notes: [523.3, 659.3, 784.0, 1046.5, 784.0, 1046.5, 1174.7, 1046.5],
        wave: 'triangle',
      },
    };

    const cfg = patterns[mood];
    this.musicInterval = setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running' || this.musicVolume <= 0.01) {
        return;
      }
      const note = cfg.notes[this.stepIndex % cfg.notes.length];
      this.stepIndex++;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = cfg.wave;
      osc.frequency.setValueAtTime(note, now);
      const vol = 0.09 * this.musicVolume;
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + cfg.tempoMs / 1000);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(now);
      osc.stop(now + cfg.tempoMs / 1000 + 0.02);
    }, cfg.tempoMs);
  }
}
