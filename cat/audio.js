/**
 * Optimized Audio engine for Dreaming City Cat:
 * - 3 soft, gentle recorded cat meows (meow1.ogg, meow2.wav, meow3.wav)
 * - 2.5s cooldown between meows
 * - Master volume halved (0.35)
 * - Auto-suspends Web Audio context when idle so background audio CPU = 0.00%
 */
class AwokenCatAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.volume = 0.35;
    this.meowCooldownMs = 2500;

    this.meowClips = [
      { src: 'sounds/meow1.ogg', offset: 0.02, gain: 0.80 },
      { src: 'sounds/meow2.wav', offset: 0.0,  gain: 0.72 },
      { src: 'sounds/meow3.wav', offset: 0.0,  gain: 0.68 }
    ];
    this.meowBuffers = [null, null, null];
    this.purrBuffer = null;

    this.purrSource = null;
    this.purrGain = null;
    this.lastMeowAt = -10000;
    this.lastActiveSoundAt = 0;
    this.lastClipIdx = -1;
    this._loading = false;
  }

  ensureContext() {
    if (!this.enabled) return false;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();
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

    for (let i = 0; i < this.meowClips.length; i++) {
      try {
        this.meowBuffers[i] = await this._loadFileBuffer(this.meowClips[i].src);
      } catch {}
    }

    try {
      this.purrBuffer = await this._loadFileBuffer('sounds/purr.ogg');
      this._startPurrLoop();
    } catch {}
  }

  _startPurrLoop() {
    if (!this.ctx || !this.purrBuffer || this.purrSource) return;

    const src = this.ctx.createBufferSource();
    src.buffer = this.purrBuffer;
    src.loop = true;
    src.loopStart = 1.1;
    src.loopEnd = Math.min(8.4, this.purrBuffer.duration - 0.3);

    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 2600;

    const gain = this.ctx.createGain();
    gain.gain.value = 0;

    src.connect(lpf);
    lpf.connect(gain);
    gain.connect(this.ctx.destination);
    src.start(0, 1.1);

    this.purrSource = src;
    this.purrGain = gain;
  }

  updatePurr(intensity) {
    if (!this.enabled) {
      if (this.ctx && this.ctx.state === 'running') {
        if (this.purrGain) this.purrGain.gain.value = 0;
        this.ctx.suspend().catch(() => {});
      }
      return;
    }

    const nowMs = performance.now();

    if (intensity > 0.01) {
      this.ensureContext();
      if (this.purrGain && this.ctx) {
        const clamped = Math.min(1, intensity);
        this.purrGain.gain.setTargetAtTime(clamped * 0.55 * this.volume, this.ctx.currentTime, 0.18);
      }
      return;
    }

    // Intensity is 0: silence purr and suspend AudioContext once any active sound finishes
    if (!this.ctx || this.ctx.state !== 'running') return;

    if (this.purrGain) {
      this.purrGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    }
    if (nowMs - this.lastActiveSoundAt > 2600) {
      this.ctx.suspend().catch(() => {});
    }
  }

  playMew(pitchMult = 1.0, bypassCooldown = false) {
    const nowMs = performance.now();
    if (!bypassCooldown && nowMs - this.lastMeowAt < this.meowCooldownMs) {
      return;
    }
    if (!this.ensureContext()) return;
    this.lastMeowAt = nowMs;
    this.lastActiveSoundAt = nowMs;

    let idx = Math.floor(Math.random() * this.meowClips.length);
    if (idx === this.lastClipIdx) {
      idx = (idx + 1) % this.meowClips.length;
    }
    this.lastClipIdx = idx;

    const clip = this.meowClips[idx];
    const buf = this.meowBuffers[idx];
    const rate = Math.max(0.94, Math.min(1.06, pitchMult * (0.98 + Math.random() * 0.04)));

    if (buf && this.ctx) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      src.playbackRate.value = rate;

      const gain = this.ctx.createGain();
      gain.gain.value = clip.gain * this.volume;

      src.connect(gain);
      gain.connect(this.ctx.destination);
      src.start(0, clip.offset);
    } else {
      const el = new Audio(clip.src);
      el.currentTime = clip.offset;
      el.playbackRate = rate;
      el.volume = Math.min(1, clip.gain * this.volume);
      el.play().catch(() => {});
    }
  }

  playGiftChime() {
    if (!this.ensureContext()) return;
    this.lastActiveSoundAt = performance.now();
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const notes = [587.33, 880.0, 1108.73, 1318.51];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.08;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.055 * this.volume, start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0004, start + 1.1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 1.15);
    });

    setTimeout(() => {
      this.playMew(1.02, true);
    }, 180);
  }

  playTriumphFanfare() {
    if (!this.ensureContext()) return;
    this.lastActiveSoundAt = performance.now();
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const chord = [293.66, 440.0, 587.33, 880.0];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime((i === 0 ? 0.065 : 0.04) * this.volume, now + 0.16);
      gain.gain.exponentialRampToValueAtTime(0.0004, now + 2.2);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 2.3);
    });
  }
}

window.AwokenCatAudio = AwokenCatAudio;
