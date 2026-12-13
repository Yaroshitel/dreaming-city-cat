/**
 * Procedural Web Audio engine for Last City Ghost:
 * - 3 soft, expressive Destiny Ghost chirps/trills with 2.5s cooldown
 * - Warm Traveler-Light harmonic hum when hovered/stroked (~2s warmup)
 * - Telemetry scan sonar chime & 9/9 Ghost Stories Triumph fanfare
 * - Auto-suspends AudioContext when idle so background audio CPU = 0.00%
 */
class LastCityGhostAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.35;
    this.chirpCooldownMs = 2500;

    this.humGain = null;
    this.humOscA = null;
    this.humOscB = null;
    this.humLfo = null;

    this.lastChirpAt = -10000;
    this.lastActiveSoundAt = 0;
    this.lastPatternIdx = -1;
  }

  ensureContext() {
    if (!this.enabled) return false;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this._initHumNodes();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.lastActiveSoundAt = performance.now();
    return true;
  }

  _initHumNodes() {
    if (!this.ctx || this.humOscA) return;
    const ctx = this.ctx;

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = 'sine';
    oscB.type = 'triangle';
    oscA.frequency.value = 220.0;   // A3 warm Light fundamental
    oscB.frequency.value = 329.63;  // E4 open fifth

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 3.2;
    lfoGain.gain.value = 2.4;
    lfo.connect(lfoGain);
    lfoGain.connect(oscB.frequency);

    const mixA = ctx.createGain();
    const mixB = ctx.createGain();
    mixA.gain.value = 0.65;
    mixB.gain.value = 0.22;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 900;

    const master = ctx.createGain();
    master.gain.value = 0;

    oscA.connect(mixA);
    oscB.connect(mixB);
    mixA.connect(lpf);
    mixB.connect(lpf);
    lpf.connect(master);
    master.connect(ctx.destination);

    oscA.start();
    oscB.start();
    lfo.start();

    this.humOscA = oscA;
    this.humOscB = oscB;
    this.humLfo = lfo;
    this.humGain = master;
  }

  updateHum(intensity) {
    if (!this.enabled) {
      if (this.ctx && this.ctx.state === 'running') {
        if (this.humGain) this.humGain.gain.value = 0;
        this.ctx.suspend().catch(() => {});
      }
      return;
    }

    const nowMs = performance.now();

    if (intensity > 0.01) {
      this.ensureContext();
      if (this.humGain && this.ctx) {
        const clamped = Math.min(1, intensity);
        this.humGain.gain.setTargetAtTime(clamped * 0.14 * this.volume, this.ctx.currentTime, 0.22);
      }
      return;
    }

    if (!this.ctx || this.ctx.state !== 'running') return;

    if (this.humGain) {
      this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    }
    if (nowMs - this.lastActiveSoundAt > 2600) {
      this.ctx.suspend().catch(() => {});
    }
  }

  playChirp(pitchMult = 1.0, bypassCooldown = false) {
    const nowMs = performance.now();
    if (!bypassCooldown && nowMs - this.lastChirpAt < this.chirpCooldownMs) {
      return;
    }
    if (!this.ensureContext()) return;
    this.lastChirpAt = nowMs;
    this.lastActiveSoundAt = nowMs;

    const ctx = this.ctx;
    const now = ctx.currentTime;

    // 3 gentle Ghost vocalization motifs (inquisitive double-chirp, cheerful triad, soft acknowledgment)
    const patterns = [
      [
        { t: 0.00, f0: 660, f1: 880, dur: 0.11, vol: 0.16 },
        { t: 0.12, f0: 880, f1: 1175, dur: 0.14, vol: 0.14 }
      ],
      [
        { t: 0.00, f0: 784, f1: 988, dur: 0.09, vol: 0.15 },
        { t: 0.09, f0: 988, f1: 1318, dur: 0.10, vol: 0.14 },
        { t: 0.20, f0: 1175, f1: 1046, dur: 0.13, vol: 0.12 }
      ],
      [
        { t: 0.00, f0: 587, f1: 740, dur: 0.12, vol: 0.15 },
        { t: 0.14, f0: 740, f1: 880, dur: 0.15, vol: 0.13 }
      ]
    ];

    let idx = Math.floor(Math.random() * patterns.length);
    if (idx === this.lastPatternIdx) idx = (idx + 1) % patterns.length;
    this.lastPatternIdx = idx;

    const scale = Math.max(0.92, Math.min(1.08, pitchMult * (0.98 + Math.random() * 0.04)));
    for (const n of patterns[idx]) {
      const start = now + n.t;
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      const hGain = ctx.createGain();

      osc.type = 'sine';
      harmonic.type = 'triangle';
      osc.frequency.setValueAtTime(n.f0 * scale, start);
      osc.frequency.exponentialRampToValueAtTime(n.f1 * scale, start + n.dur);
      harmonic.frequency.setValueAtTime(n.f0 * scale * 2.0, start);
      harmonic.frequency.exponentialRampToValueAtTime(n.f1 * scale * 2.0, start + n.dur);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(n.vol * this.volume, start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0004, start + n.dur + 0.06);

      hGain.gain.value = 0.18;

      osc.connect(gain);
      harmonic.connect(hGain);
      hGain.connect(gain);
      gain.connect(ctx.destination);

      osc.start(start);
      harmonic.start(start);
      osc.stop(start + n.dur + 0.08);
      harmonic.stop(start + n.dur + 0.08);
    }
  }

  playScanChime() {
    if (!this.ensureContext()) return;
    this.lastActiveSoundAt = performance.now();
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Telemetry sonar sweep + crystalline data lock
    const sweep = ctx.createOscillator();
    const sGain = ctx.createGain();
    sweep.type = 'sine';
    sweep.frequency.setValueAtTime(440, now);
    sweep.frequency.exponentialRampToValueAtTime(1180, now + 0.28);
    sGain.gain.setValueAtTime(0.0001, now);
    sGain.gain.linearRampToValueAtTime(0.085 * this.volume, now + 0.04);
    sGain.gain.exponentialRampToValueAtTime(0.0004, now + 0.42);
    sweep.connect(sGain);
    sGain.connect(ctx.destination);
    sweep.start(now);
    sweep.stop(now + 0.45);

    const notes = [659.25, 880.0, 1174.66, 1318.51];
    notes.forEach((freq, idx) => {
      const start = now + 0.12 + idx * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.055 * this.volume, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0004, start + 0.95);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.0);
    });
  }

  playTriumphFanfare() {
    if (!this.ensureContext()) return;
    this.lastActiveSoundAt = performance.now();
    const ctx = this.ctx;
    const now = ctx.currentTime;

    // Heroic Destiny Light fifth + major ninth resonance
    const chord = [293.66, 440.0, 587.33, 739.99, 880.0];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.03);

      gain.gain.setValueAtTime(0.0001, now + i * 0.03);
      gain.gain.linearRampToValueAtTime((i === 0 ? 0.07 : 0.042) * this.volume, now + 0.18 + i * 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0004, now + 2.3);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.03);
      osc.stop(now + 2.4);
    });
  }
}

window.LastCityGhostAudio = LastCityGhostAudio;
