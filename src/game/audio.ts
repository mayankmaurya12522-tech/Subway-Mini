/**
 * 100% procedural Web Audio API synthesizer for Railpulse: Skyline Run.
 * Generates upbeat background synth groove and responsive SFX with zero external audio files.
 */

export class GameAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private muted: boolean;
  private musicActive = false;
  private stepTimer: number | null = null;
  private stepIndex = 0;

  // Energetic synthwave bass & arp pattern (MIDI notes)
  private readonly bassNotes = [45, 45, 57, 45, 48, 48, 52, 55]; // A2, A3, C3, E3, G3
  private readonly arpNotes = [69, 72, 76, 79, 76, 72, 74, 79]; // A4, C5, E5, G5...

  constructor(initialMuted = false) {
    this.muted = initialMuted;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.75;
      this.masterGain.connect(this.ctx.destination);

      this.musicGain = this.ctx.createGain();
      this.musicGain.gain.value = 0.24;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = this.ctx.createGain();
      this.sfxGain.gain.value = 0.65;
      this.sfxGain.connect(this.masterGain);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.75, this.ctx.currentTime, 0.02);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private midiToFreq(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  public setMusicPlaying(active: boolean): void {
    if (this.musicActive === active) return;
    this.musicActive = active;
    if (active) {
      const hasActivation =
        typeof navigator !== 'undefined' &&
        'userActivation' in navigator &&
        (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive;
      if (this.ctx || hasActivation !== false) {
        this.ensureContext();
      }
      this.startSequencer();
    } else {
      this.stopSequencer();
    }
  }

  private startSequencer(): void {
    if (this.stepTimer !== null) return;
    const tickStep = () => {
      if (!this.musicActive) return;
      if (!this.muted && this.ctx && this.ctx.state === 'running' && this.musicGain) {
        const now = this.ctx.currentTime;
        const bassMidi = this.bassNotes[this.stepIndex % this.bassNotes.length];
        const arpMidi = this.arpNotes[this.stepIndex % this.arpNotes.length];

        // Punchy sawtooth bass pulse
        const bassOsc = this.ctx.createOscillator();
        const bassFilter = this.ctx.createBiquadFilter();
        const bassEnv = this.ctx.createGain();
        bassOsc.type = 'sawtooth';
        bassOsc.frequency.setValueAtTime(this.midiToFreq(bassMidi), now);
        bassFilter.type = 'lowpass';
        bassFilter.frequency.setValueAtTime(620, now);
        bassFilter.frequency.exponentialRampToValueAtTime(160, now + 0.14);
        bassEnv.gain.setValueAtTime(0.001, now);
        bassEnv.gain.linearRampToValueAtTime(0.28, now + 0.012);
        bassEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        bassOsc.connect(bassFilter);
        bassFilter.connect(bassEnv);
        bassEnv.connect(this.musicGain);
        bassOsc.start(now);
        bassOsc.stop(now + 0.17);

        // Sparkling lead arpeggio on alternating steps
        if (this.stepIndex % 2 === 0) {
          const arpOsc = this.ctx.createOscillator();
          const arpEnv = this.ctx.createGain();
          arpOsc.type = 'triangle';
          arpOsc.frequency.setValueAtTime(this.midiToFreq(arpMidi), now);
          arpEnv.gain.setValueAtTime(0.001, now);
          arpEnv.gain.linearRampToValueAtTime(0.14, now + 0.01);
          arpEnv.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          arpOsc.connect(arpEnv);
          arpEnv.connect(this.musicGain);
          arpOsc.start(now);
          arpOsc.stop(now + 0.15);
        }

        // Crisp hi-hat tick on offbeats
        if (this.stepIndex % 2 === 1) {
          this.triggerHat(now);
        }

        this.stepIndex++;
      }
      this.stepTimer = window.setTimeout(tickStep, 165);
    };
    this.stepTimer = window.setTimeout(tickStep, 60);
  }

  private stopSequencer(): void {
    if (this.stepTimer !== null) {
      window.clearTimeout(this.stepTimer);
      this.stepTimer = null;
    }
  }

  private triggerHat(now: number): void {
    if (!this.ctx || !this.musicGain) return;
    const osc = this.ctx.createOscillator();
    const hp = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(6800, now);
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(5200, now);
    env.gain.setValueAtTime(0.05, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(hp);
    hp.connect(env);
    env.connect(this.musicGain);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  public playJump(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const pitchJitter = 0.94 + Math.random() * 0.12;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(590 * pitchJitter, now + 0.15);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.32, now + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playSlide(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.22);
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(800, now);
    filter.frequency.exponentialRampToValueAtTime(260, now + 0.22);
    env.gain.setValueAtTime(0.24, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(filter);
    filter.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playLaneSwitch(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.06);
    env.gain.setValueAtTime(0.16, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  public playCoin(streak = 0): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const stepBoost = Math.min(8, streak) * 35;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const env = ctx.createGain();

    osc1.type = 'sine';
    osc2.type = 'triangle';
    osc1.frequency.setValueAtTime(987 + stepBoost, now);
    osc1.frequency.setValueAtTime(1318 + stepBoost, now + 0.055);
    osc2.frequency.setValueAtTime((987 + stepBoost) * 2, now);
    osc2.frequency.setValueAtTime((1318 + stepBoost) * 2, now + 0.055);

    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

    osc1.connect(env);
    osc2.connect(env);
    env.connect(this.sfxGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 0.23);
    osc2.stop(now + 0.23);
  }

  public playCollision(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.28);
    env.gain.setValueAtTime(0.45, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(env);
    env.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playGameOver(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const now = ctx.currentTime;
    const notes = [440, 392, 349.23, 261.63];

    notes.forEach((freq, idx) => {
      const start = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      env.gain.setValueAtTime(0.001, start);
      env.gain.linearRampToValueAtTime(0.24, start + 0.015);
      env.gain.exponentialRampToValueAtTime(0.001, start + 0.26);
      osc.connect(env);
      env.connect(this.sfxGain!);
      osc.start(start);
      osc.stop(start + 0.28);
    });
  }

  public dispose(): void {
    this.stopSequencer();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
