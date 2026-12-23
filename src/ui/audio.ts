/**
 * Game sound. Tile strikes and the tile wash are real recordings of mahjong games
 * (see public/sounds/CREDITS.md). The gong, bell and wood-block accents are synthesised.
 * If a recording has not loaded yet, a synthesised strike is used instead.
 */
const HARD = [1, 2, 3, 4, 5, 6, 7].map((n) => `sounds/clack-hard-${n}.wav`);
const SOFT = [1, 2, 3, 4].map((n) => `sounds/clack-soft-${n}.wav`);
const SHUFFLE = 'sounds/shuffle.mp3';
export type CallName = 'pong' | 'kong' | 'chow' | 'win' | 'flower' | 'draw';

const SPOKEN: Record<CallName, string> = { pong: '碰', kong: '槓', chow: '吃', win: '胡了', flower: '花', draw: '流局' };

export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private voice: SpeechSynthesisVoice | null = null;
  private hard: AudioBuffer[] = [];
  private soft: AudioBuffer[] = [];
  private wash: AudioBuffer | null = null;
  private lastHard = -1;
  private lastSoft = -1;
  volume = 0.8;
  muted = false;
  voiceOn = true;

  /** Must be called from a tap or key press; browsers block sound before that. */
  unlock(): void {
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noise = this.ctx.createBuffer(1, len, len);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.applyVolume();
      void this.loadSamples();
      this.pickVoice();
      if ('speechSynthesis' in window) window.speechSynthesis.addEventListener?.('voiceschanged', () => this.pickVoice());
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  private async loadSamples(): Promise<void> {
    const ctx = this.ctx!;
    const get = async (url: string): Promise<AudioBuffer | null> => {
      try {
        const res = await fetch(url);
        if (!res.ok) return null;
        return await ctx.decodeAudioData(await res.arrayBuffer());
      } catch {
        return null;
      }
    };
    const keep = (list: (AudioBuffer | null)[]) => list.filter((b): b is AudioBuffer => b !== null);
    const [hard, soft, wash] = await Promise.all([Promise.all(HARD.map(get)), Promise.all(SOFT.map(get)), get(SHUFFLE)]);
    this.hard = keep(hard);
    this.soft = keep(soft);
    this.wash = wash;
  }

  /** Plays one recorded strike. Never the same take twice in a row, and never at exactly the same pitch. */
  private strike(at: number, kind: 'hard' | 'soft', gain: number, rate = 1): boolean {
    const pool = kind === 'hard' ? this.hard : this.soft.length > 0 ? this.soft : this.hard;
    if (pool.length === 0) return false;
    const last = kind === 'hard' ? this.lastHard : this.lastSoft;
    let i = Math.floor(Math.random() * pool.length);
    if (i === last && pool.length > 1) i = (i + 1) % pool.length;
    if (kind === 'hard') this.lastHard = i;
    else this.lastSoft = i;
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = pool[i];
    src.playbackRate.value = rate * (0.96 + Math.random() * 0.08);
    const g = ctx.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.master!);
    src.start(at);
    return true;
  }

  applyVolume(): void {
    if (this.master) this.master.gain.value = this.muted ? 0 : this.volume;
  }

  hasVoice(): boolean {
    return this.voice !== null;
  }

  private pickVoice(): void {
    if (!('speechSynthesis' in window)) return;
    const voices = window.speechSynthesis.getVoices();
    const by = (prefix: string) => voices.find((v) => v.lang.toLowerCase().replace('_', '-').startsWith(prefix));
    this.voice = by('zh-hk') ?? by('yue') ?? by('zh-tw') ?? by('zh-cn') ?? by('zh') ?? null;
  }

  private burst(at: number, dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loopStart = Math.random() * 0.5;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(filter).connect(g).connect(this.master!);
    src.start(at, Math.random() * 0.5);
    src.stop(at + dur + 0.02);
  }

  private tone(at: number, dur: number, from: number, to: number, gain: number, type: OscillatorType = 'sine'): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g).connect(this.master!);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  /** One tile struck on the table. `power` 0..1. */
  private clackAt(at: number, power: number): void {
    const pitch = 0.9 + Math.random() * 0.25;
    // The tile: a very short bright click with a hard resonance.
    this.burst(at, 0.028, 3100 * pitch, 2.2, 0.9 * power);
    this.tone(at, 0.02, 2300 * pitch, 1500 * pitch, 0.22 * power, 'triangle');
    this.tone(at, 0.035, 1180 * pitch, 900 * pitch, 0.16 * power);
    // The table: a low wooden knock, damped by the felt.
    this.tone(at + 0.001, 0.09, 190, 95, 0.5 * power);
    this.burst(at, 0.05, 420, 0.8, 0.25 * power, 'lowpass');
  }

  private ready(): boolean {
    return !!this.ctx && !!this.master && !this.muted;
  }

  /** A tile put down firmly in the discards. */
  discard(): void {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.01;
    if (!this.strike(t, 'hard', 1)) this.clackAt(t, 1);
  }

  /** A tile picked from the wall: a light touch. */
  draw(): void {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.01;
    if (!this.strike(t, 'soft', 0.4, 1.12)) this.burst(t, 0.012, 4200, 3, 0.25);
  }

  /** Tiles set into the rack while dealing. */
  place(): void {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.005;
    if (!this.strike(t, 'soft', 0.6 + Math.random() * 0.25)) this.clackAt(t, 0.4);
    this.strike(t + 0.05 + Math.random() * 0.03, 'soft', 0.35, 1.06);
  }

  select(): void {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime;
    if (!this.strike(t, 'soft', 0.16, 1.35)) this.burst(t, 0.01, 5200, 4, 0.12);
  }

  /** Washing the tiles: a real recording, faded to fit the time the animation takes. */
  shuffle(seconds: number): void {
    if (!this.ready()) return;
    const ctx = this.ctx!;
    const t0 = ctx.currentTime + 0.02;
    if (this.wash) {
      const src = ctx.createBufferSource();
      src.buffer = this.wash;
      src.loop = true;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.9, t0 + 0.15);
      g.gain.setValueAtTime(0.9, t0 + Math.max(0.2, seconds - 0.45));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
      src.connect(g).connect(this.master!);
      src.start(t0, Math.random() * 0.6);
      src.stop(t0 + seconds + 0.05);
      return;
    }
    const hits = Math.floor(seconds * 34);
    for (let i = 0; i < hits; i++) this.clackAt(t0 + Math.random() * seconds, 0.12 + Math.random() * 0.3);
  }

  /** The walls being pushed together: a quick run of strikes. */
  buildWalls(seconds: number): void {
    if (!this.ready()) return;
    const t0 = this.ctx!.currentTime + 0.05;
    const hits = 12;
    for (let i = 0; i < hits; i++) {
      const at = t0 + (i / hits) * seconds + Math.random() * 0.04;
      if (!this.strike(at, i % 3 === 0 ? 'hard' : 'soft', 0.35 + Math.random() * 0.35)) this.clackAt(at, 0.4);
    }
  }

  /** Several tiles laid down together for a claimed set. */
  meld(): void {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.12;
    if (this.strike(t, 'hard', 1)) {
      this.strike(t + 0.06, 'hard', 0.7);
      this.strike(t + 0.115, 'soft', 0.8);
      return;
    }
    this.clackAt(t, 1);
    this.clackAt(t + 0.045, 0.7);
    this.clackAt(t + 0.085, 0.55);
  }

  /** Small bell for a bonus tile. */
  bonus(): void {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.02;
    this.tone(t, 0.7, 1568, 1560, 0.12);
    this.tone(t, 0.5, 3136, 3120, 0.05);
    this.tone(t + 0.09, 0.8, 2093, 2085, 0.09);
  }

  /** Wood block accent under a spoken call. */
  private block(at: number, freq: number, gain: number): void {
    this.tone(at, 0.12, freq, freq * 0.97, gain);
    this.tone(at, 0.06, freq * 2.76, freq * 2.7, gain * 0.35);
    this.burst(at, 0.015, freq * 3, 2, gain * 0.5);
  }

  /** A struck gong whose pitch bends upward, with a long shimmering tail. */
  private gong(at: number): void {
    const ctx = this.ctx!;
    const partials = [1, 1.48, 2.02, 2.74, 3.41, 4.2, 5.43];
    partials.forEach((ratio, i) => {
      const osc = ctx.createOscillator();
      const base = 262 * ratio;
      osc.frequency.setValueAtTime(base * 0.94, at);
      osc.frequency.exponentialRampToValueAtTime(base * 1.035, at + 0.35);
      osc.frequency.exponentialRampToValueAtTime(base, at + 2.4);
      const g = ctx.createGain();
      const peak = 0.2 / (1 + i * 0.7);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(peak, at + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 2.6 - i * 0.22);
      osc.connect(g).connect(this.master!);
      osc.start(at);
      osc.stop(at + 2.7);
    });
    this.burst(at, 0.5, 5200, 0.6, 0.07, 'highpass');
  }

  private speak(call: CallName): void {
    if (!this.voiceOn || this.muted || !this.voice || !('speechSynthesis' in window)) return;
    const u = new SpeechSynthesisUtterance(SPOKEN[call]);
    u.voice = this.voice;
    u.lang = this.voice.lang;
    u.volume = Math.min(1, this.volume * 1.1);
    u.rate = 1.05;
    u.pitch = 1;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }

  call(call: CallName): void {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.01;
    if (call === 'win') {
      this.gong(t);
      // The winner tips the hand over: a quick run of tiles hitting the table.
      for (let i = 0; i < 7; i++) {
        const at = t + 0.35 + i * 0.055;
        if (!this.strike(at, i % 2 ? 'soft' : 'hard', 0.75)) this.clackAt(at, 0.55);
      }
    } else if (call === 'draw') {
      this.block(t, 392, 0.3);
      this.block(t + 0.22, 294, 0.3);
    } else if (call === 'flower') {
      this.bonus();
    } else {
      this.block(t, call === 'kong' ? 520 : call === 'pong' ? 660 : 784, 0.35);
      this.block(t + 0.11, call === 'kong' ? 520 : call === 'pong' ? 660 : 880, 0.25);
    }
    if (call !== 'flower') this.speak(call);
  }

  /** Points changing hands. */
  coins(): void {
    if (!this.ready()) return;
    const t = this.ctx!.currentTime + 0.02;
    for (let i = 0; i < 6; i++) this.tone(t + i * 0.055, 0.16, 2400 + Math.random() * 1800, 2300, 0.05, 'triangle');
  }
}
