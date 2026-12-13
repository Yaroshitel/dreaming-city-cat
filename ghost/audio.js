/**
 * Real In-Game Audio engine for Last City Ghost:
 * - 4 authentic Destiny 2 Ghost chirps (chirp1-4.mp3) with 2.5s cooldown
 * - Authentic Destiny 2 Ghost Light/Revive scan wave (scan.mp3)
 * - Authentic Destiny 2 Exotic Engram drop chime for 9/9 Triumph (triumph.mp3)
 * - Soft Traveler-Light ambient resonance hum when hovered/stroked (~2s warmup)
 * - Auto-suspends Web Audio context when idle so background audio CPU = 0.00%
 */
class LastCityGhostAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.42;
    this.chirpCooldownMs = 2500;

    this.chirpClips = [
      { src: 'sounds/chirp1.mp3', gain: 0.78 },
      { src: 'sounds/chirp2.mp3', gain: 0.82 },
      { src: 'sounds/chirp3.mp3', gain: 0.76 },
      { src: 'sounds/chirp4.mp3', gain: 0.72 }
    ];
    this.chirpBuffers = [null, null, null, null];
    this.scanBuffer = null;
    this.triumphBuffer = null;

    this.humGain = null;
    this.humOscA = null;
    this.humOscB = null;
    this.humLfo = null;

    this.lastChirpAt = -10000;
    this.lastActiveSoundAt = 0;
    this.lastClipIdx = -1;
    this._loading = false;
  }

  ensureContext() {
    if (!this.enabled) return false;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
      this._initHumNodes();
      this._loadBuffers();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.lastActiveSoundAt = performance.now();
    return true;
  }

  _loadFileBuffer(relPath) {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', relPath, true);
      xhr.responseType = 'arraybuffer';
      xhr.onload = () => {
        if (xhr.status === 200 || xhr.status === 0) {
          this.ctx.decodeAudioData(xhr.response, resolve, reject);
        } else {
          reject(new Error(`Status ${xhr.status}`));
        }
      };
      xhr.onerror = reject;
      xhr.send();
    });
  }

  async _loadBuffers() {
    if (this._loading || !this.ctx) return;
    this._loading = true;

    for (let i = 0; i < this.chirpClips.length; i++) {
      try {
        this.chirpBuffers[i] = await this._loadFileBuffer(this.chirpClips[i].src);
      } catch {}
    }
    try {
      this.scanBuffer = await this._loadFileBuffer('sounds/scan.mp3');
    } catch {}
    try {
      this.triumphBuffer = await this._loadFileBuffer('sounds/triumph.mp3');
    } catch {}
  }

  _initHumNodes() {
    if (!this.ctx || this.humOscA) return;
    const ctx = this.ctx;

    const oscA = ctx.createOscillator();
    const oscB = ctx.createOscillator();
    oscA.type = 'sine';
    oscB.type = 'triangle';
    oscA.frequency.value = 196.0;
    oscB.frequency.value = 293.66;

    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 2.6;
    lfoGain.gain.value = 1.8;
    lfo.connect(lfoGain);
    lfoGain.connect(oscB.frequency);

    const mixA = ctx.createGain();
    const mixB = ctx.createGain();
    mixA.gain.value = 0.6;
    mixB.gain.value = 0.18;

    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 720;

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
        this.humGain.gain.setTargetAtTime(clamped * 0.10 * this.volume, this.ctx.currentTime, 0.22);
      }
      return;
    }

    if (!this.ctx || this.ctx.state !== 'running') return;

    if (this.humGain) {
      this.humGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.12);
    }
    if (nowMs - this.lastActiveSoundAt > 2800) {
      this.ctx.suspend().catch(() => {});
    }
  }

  _playBufferOrElement(buf, srcPath, gainScale, rate = 1.0) {
    if (buf && this.ctx) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;

      const gain = this.ctx.createGain();
      gain.gain.value = Math.min(1, gainScale * this.volume);

      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(0);
    } else {
      const el = new Audio(srcPath);
      el.playbackRate = rate;
      el.volume = Math.min(1, gainScale * this.volume);
      el.play().catch(() => {});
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

    let idx = Math.floor(Math.random() * this.chirpClips.length);
    if (idx === this.lastClipIdx) {
      idx = (idx + 1) % this.chirpClips.length;
    }
    this.lastClipIdx = idx;

    const clip = this.chirpClips[idx];
    const rate = Math.max(0.96, Math.min(1.04, pitchMult * (0.985 + Math.random() * 0.03)));
    this._playBufferOrElement(this.chirpBuffers[idx], clip.src, clip.gain, rate);
  }

  playScanChime() {
    if (!this.ensureContext()) return;
    this.lastActiveSoundAt = performance.now();
    this._playBufferOrElement(this.scanBuffer, 'sounds/scan.mp3', 0.85, 1.0);
  }

  playTriumphFanfare() {
    if (!this.ensureContext()) return;
    this.lastActiveSoundAt = performance.now();
    this._playBufferOrElement(this.triumphBuffer, 'sounds/triumph.mp3', 0.92, 1.0);
  }
}

window.LastCityGhostAudio = LastCityGhostAudio;
