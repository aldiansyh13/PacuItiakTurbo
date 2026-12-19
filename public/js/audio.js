(function attachAudioModule(rootFactory) {
  'use strict';

  const globalScope =
    typeof window !== 'undefined'
      ? window
      : typeof globalThis !== 'undefined'
        ? globalThis
        : this;

  const exported = rootFactory(globalScope);

  if (typeof module === 'object' && module && module.exports) {
    module.exports = exported;
  }
  if (globalScope && typeof globalScope === 'object') {
    globalScope.PacuItiak = globalScope.PacuItiak || {};
    globalScope.PacuItiak.Audio = exported;
  }
})(function createAudioNamespace(globalScope) {
  'use strict';

  // Minang pentatonic scale (C major pentatonic across octaves for talempong/saluang feel)
  const TALEMPONG_NOTES = Object.freeze([261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5]);

  function clampNumber(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function resolveAudioContextCtor(scope) {
    if (!scope || typeof scope !== 'object') return null;
    return scope.AudioContext || scope.webkitAudioContext || null;
  }

  /**
   * Procedural Web Audio API sound engine for Pacu Itiak Turbo.
   * Gracefully degrades to safe no-ops in headless or muted environments.
   */
  class AudioEngine {
    constructor(options = {}) {
      this._scope = options.globalScope || globalScope;
      this._ctx = null;
      this._masterGain = null;
      this._noiseBuffer = null;
      this._muted = Boolean(options.muted);
      this._volume = clampNumber(options.volume, 0, 1, 0.55);
      this._bgmTimer = null;
      this._bgmStep = 0;
      this._destroyed = false;
    }

    /** Initialize the underlying AudioContext lazily when available. */
    init() {
      if (this._destroyed) return false;
      if (this._ctx) return true;

      const Ctor = resolveAudioContextCtor(this._scope);
      if (typeof Ctor !== 'function') return false;

      try {
        this._ctx = new Ctor();
        this._masterGain = this._ctx.createGain();
        this._masterGain.gain.setValueAtTime(this._muted ? 0 : this._volume, this._ctx.currentTime);
        this._masterGain.connect(this._ctx.destination);
        this._noiseBuffer = this._createNoiseBuffer(0.6);
        return true;
      } catch {
        this._ctx = null;
        this._masterGain = null;
        return false;
      }
    }

    /** Resume a suspended AudioContext after a user gesture. */
    unlock() {
      if (!this.init() || !this._ctx) return false;
      if (this._ctx.state === 'suspended' && typeof this._ctx.resume === 'function') {
        try {
          const p = this._ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
          // Ignore resume failures outside user gesture
        }
      }
      return true;
    }

    setMuted(muted) {
      this._muted = Boolean(muted);
      if (this._ctx && this._masterGain) {
        this._masterGain.gain.setValueAtTime(this._muted ? 0 : this._volume, this._ctx.currentTime);
      }
      if (this._muted) {
        this.stopBGM();
      }
      return this._muted;
    }

    toggleMute() {
      return this.setMuted(!this._muted);
    }

    isMuted() {
      return this._muted;
    }

    setVolume(vol) {
      this._volume = clampNumber(vol, 0, 1, this._volume);
      if (this._ctx && this._masterGain && !this._muted) {
        this._masterGain.gain.setValueAtTime(this._volume, this._ctx.currentTime);
      }
      return this._volume;
    }

    _canPlay() {
      if (this._destroyed || this._muted) return false;
      return this.init() && Boolean(this._ctx && this._masterGain);
    }

    _createNoiseBuffer(durationSec) {
      if (!this._ctx || typeof this._ctx.createBuffer !== 'function') return null;
      const length = Math.max(1, Math.floor(this._ctx.sampleRate * durationSec));
      const buffer = this._ctx.createBuffer(1, length, this._ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) {
        data[i] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    _playTone({
      type = 'sine',
      freqStart = 440,
      freqEnd = null,
      duration = 0.14,
      delay = 0,
      gain = 0.2,
      attack = 0.008,
    }) {
      if (!this._canPlay()) return;
      const now = this._ctx.currentTime + Math.max(0, delay);
      const dur = Math.max(0.02, duration);
      const peak = clampNumber(gain, 0.001, 0.8, 0.18);

      const osc = this._ctx.createOscillator();
      const env = this._ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(40, freqStart), now);
      if (Number.isFinite(freqEnd) && freqEnd > 0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + dur);
      }

      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + Math.min(attack, dur * 0.45));
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      osc.connect(env);
      env.connect(this._masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.015);
    }

    _playNoise({ duration = 0.12, delay = 0, gain = 0.14, filterType = 'bandpass', filterFreq = 900, q = 1.5 }) {
      if (!this._canPlay() || !this._noiseBuffer) return;
      const now = this._ctx.currentTime + Math.max(0, delay);
      const dur = Math.max(0.02, duration);

      const src = this._ctx.createBufferSource();
      src.buffer = this._noiseBuffer;

      const filter = this._ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(Math.max(80, filterFreq), now);
      filter.Q.setValueAtTime(Math.max(0.1, q), now);

      const env = this._ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(clampNumber(gain, 0.001, 0.7, 0.12), now + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(filter);
      filter.connect(env);
      env.connect(this._masterGain);
      src.start(now);
      src.stop(now + dur + 0.02);
    }

    /** Subtle rhythmic tick aligned with launch meter position. */
    playLaunchTick(meterRatio) {
      const ratio = clampNumber(meterRatio, 0, 1, 0.5);
      const freq = 320 + ratio * 380;
      this._playTone({ type: 'triangle', freqStart: freq, duration: 0.045, gain: 0.06 });
    }

    /** Pajoki throw whoosh + quality chime. */
    playThrow(quality = 'good') {
      const tier = quality === true ? 'perfect' : quality === false ? 'good' : quality;
      this._playNoise({ duration: 0.18, gain: 0.18, filterType: 'bandpass', filterFreq: 680, q: 1.2 });
      const chordMap = {
        perfect: [523.25, 659.25, 783.99, 1046.5],
        great: [523.25, 659.25, 783.99],
        good: [440.0, 587.33],
        weak: [329.63, 293.66],
      };
      const notes = chordMap[tier] || chordMap.good;
      notes.forEach((freq, idx) => {
        this._playTone({
          type: tier === 'weak' ? 'triangle' : 'sine',
          freqStart: freq,
          duration: 0.15,
          delay: idx * 0.055,
          gain: 0.15,
        });
      });
    }

    /** Skill alias for throw release SFX. */
    playLaunch(perfect = false) {
      this.playThrow(perfect ? 'perfect' : 'good');
    }

    /** Playful Minang duck double-quack SFX. */
    playQuack() {
      this._playTone({ type: 'sawtooth', freqStart: 520, freqEnd: 340, duration: 0.075, gain: 0.12 });
      this._playTone({ type: 'sawtooth', freqStart: 490, freqEnd: 310, duration: 0.085, delay: 0.095, gain: 0.11 });
    }

    /** Low double-beep warning when stamina < flapCost. */
    playEmptyStamina() {
      this._playTone({ type: 'triangle', freqStart: 220, freqEnd: 170, duration: 0.09, gain: 0.13 });
      this._playTone({ type: 'triangle', freqStart: 190, freqEnd: 145, duration: 0.1, delay: 0.1, gain: 0.12 });
    }

    /** Talempong cue when race clock begins. */
    playRaceStart() {
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        this._playTone({
          type: idx === 3 ? 'triangle' : 'sine',
          freqStart: freq,
          duration: idx === 3 ? 0.28 : 0.12,
          delay: idx * 0.065,
          gain: 0.18,
        });
      });
    }

    /** Wing flap burst + light duck harmonic. */
    playFlap(flapsRemaining = 1, maxFlaps = 8) {
      const safeMax = Math.max(1, Number(maxFlaps) || 8);
      const ratio = clampNumber(flapsRemaining / safeMax, 0, 1, 0.5);
      this._playNoise({ duration: 0.09, gain: 0.14, filterType: 'lowpass', filterFreq: 950, q: 1.0 });
      this._playTone({
        type: 'triangle',
        freqStart: 360 + ratio * 150,
        freqEnd: 520 + ratio * 160,
        duration: 0.085,
        gain: 0.13,
      });
    }

    /** Fiery red chili turbo-pickup ping. */
    playChili() {
      this._playTone({ type: 'triangle', freqStart: 587.33, freqEnd: 987.77, duration: 0.14, gain: 0.16 });
      this._playTone({ type: 'sine', freqStart: 880.0, duration: 0.12, delay: 0.05, gain: 0.13 });
    }

    /** Golden Padi Emas stamina recovery chime. */
    playPadi() {
      [659.25, 783.99, 1046.5].forEach((freq, idx) => {
        this._playTone({ type: 'sine', freqStart: freq, duration: 0.11, delay: idx * 0.045, gain: 0.15 });
      });
    }

    /** Upward thermal updraft whoosh + lift sweep. */
    playUpdraft() {
      this._playNoise({ duration: 0.22, gain: 0.13, filterType: 'bandpass', filterFreq: 1100, q: 2.2 });
      this._playTone({ type: 'sine', freqStart: 440, freqEnd: 880, duration: 0.22, gain: 0.15 });
    }

    /** Pickup SFX router ('padi' | 'updraft' | 'chili'). */
    playPickup(type = 'padi') {
      if (type === 'updraft') {
        this.playUpdraft();
      } else if (type === 'chili') {
        this.playChili();
      } else {
        this.playPadi();
      }
    }

    /** Bright zip-chime for near-miss bonus or shield knock-out. */
    playNearMiss() {
      this._playTone({ type: 'sine', freqStart: 783.99, freqEnd: 1174.66, duration: 0.13, gain: 0.14 });
      this._playTone({ type: 'triangle', freqStart: 1046.5, duration: 0.11, delay: 0.04, gain: 0.12 });
    }

    /** Distinct turbo activation signature per effect ('speed' | 'shield' | 'lift'). */
    playTurbo(effect = 'speed') {
      if (effect === 'shield') {
        [392.0, 523.25, 783.99].forEach((freq, idx) => {
          this._playTone({ type: 'triangle', freqStart: freq, duration: 0.24, delay: idx * 0.05, gain: 0.17 });
        });
        return;
      }
      if (effect === 'lift') {
        this._playNoise({ duration: 0.26, gain: 0.16, filterType: 'highpass', filterFreq: 750, q: 1.4 });
        this._playTone({ type: 'sine', freqStart: 440, freqEnd: 1046.5, duration: 0.28, gain: 0.18 });
        return;
      }
      this._playNoise({ duration: 0.24, gain: 0.17, filterType: 'bandpass', filterFreq: 1300, q: 1.6 });
      this._playTone({ type: 'sawtooth', freqStart: 280, freqEnd: 860, duration: 0.24, gain: 0.14 });
    }

    /** Comic obstacle impact for 1.0s stun. */
    playHit() {
      this._playNoise({ duration: 0.16, gain: 0.22, filterType: 'lowpass', filterFreq: 650, q: 1.1 });
      this._playTone({ type: 'sawtooth', freqStart: 240, freqEnd: 95, duration: 0.22, gain: 0.2 });
      this._playTone({ type: 'sine', freqStart: 420, freqEnd: 290, duration: 0.16, delay: 0.08, gain: 0.12 });
    }

    /** Skill alias for obstacle bonk SFX. */
    playBonk() {
      this.playHit();
    }

    /** Crisp metallic talempong deflection when shield Turbo blocks an obstacle. */
    playShieldBlock() {
      this._playNoise({ duration: 0.08, gain: 0.12, filterType: 'highpass', filterFreq: 1600, q: 2.0 });
      this._playTone({ type: 'triangle', freqStart: 587.33, freqEnd: 783.99, duration: 0.14, gain: 0.18 });
      this._playTone({ type: 'sine', freqStart: 880.0, duration: 0.18, delay: 0.03, gain: 0.14 });
    }

    /** Splash & descending cadence when eliminated into the sawah. */
    playEliminated() {
      this._playNoise({ duration: 0.34, gain: 0.24, filterType: 'lowpass', filterFreq: 520, q: 0.9 });
      [392.0, 329.63, 293.66, 196.0].forEach((freq, idx) => {
        this._playTone({ type: 'triangle', freqStart: freq, duration: 0.17, delay: idx * 0.09, gain: 0.16 });
      });
    }

    /** Celebratory talempong fanfare on crossing the Marawa finish gate. */
    playFinish(wonOrRank = 1) {
      const isWinner = typeof wonOrRank === 'boolean' ? wonOrRank : Number(wonOrRank) === 1;
      const melody = isWinner
        ? [523.25, 659.25, 783.99, 1046.5, 880.0, 1046.5]
        : [523.25, 587.33, 659.25, 783.99];
      melody.forEach((freq, idx) => {
        this._playTone({
          type: idx === melody.length - 1 ? 'triangle' : 'sine',
          freqStart: freq,
          duration: idx === melody.length - 1 ? 0.36 : 0.14,
          delay: idx * 0.085,
          gain: 0.18,
        });
      });
    }

    /** Gentle Minang pentatonic talempong loop during racing. */
    startBGM() {
      if (this._destroyed || this._muted || this._bgmTimer !== null) return;
      if (!this.init()) return;

      const setTimer =
        this._scope && typeof this._scope.setInterval === 'function'
          ? this._scope.setInterval.bind(this._scope)
          : typeof setInterval === 'function'
            ? setInterval
            : null;
      if (!setTimer) return;

      const pattern = [5, 6, 7, 8, 7, 6, 5, 3];
      this._bgmTimer = setTimer(() => {
        if (!this._canPlay()) return;
        const noteIndex = pattern[this._bgmStep % pattern.length];
        const freq = TALEMPONG_NOTES[noteIndex] || 523.25;
        this._playTone({ type: 'sine', freqStart: freq, duration: 0.16, gain: 0.045 });
        if (this._bgmStep % 4 === 0) {
          this._playTone({ type: 'triangle', freqStart: freq * 0.5, duration: 0.22, gain: 0.035 });
        }
        this._bgmStep += 1;
      }, 260);
    }

    stopBGM() {
      if (this._bgmTimer !== null) {
        const clearTimer =
          this._scope && typeof this._scope.clearInterval === 'function'
            ? this._scope.clearInterval.bind(this._scope)
            : typeof clearInterval === 'function'
              ? clearInterval
              : null;
        if (clearTimer) {
          clearTimer(this._bgmTimer);
        }
        this._bgmTimer = null;
      }
    }

    destroy() {
      this.stopBGM();
      this._destroyed = true;
      if (this._ctx && typeof this._ctx.close === 'function') {
        try {
          const p = this._ctx.close();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
          // Ignore close failures
        }
      }
      this._ctx = null;
      this._masterGain = null;
    }
  }

  let defaultEngine = null;

  function getDefaultAudio() {
    if (!defaultEngine || defaultEngine._destroyed) {
      defaultEngine = new AudioEngine();
    }
    return defaultEngine;
  }

  function createAudioEngine(options = {}) {
    const hasCustomOptions = options && typeof options === 'object' && Object.keys(options).length > 0;
    if (!hasCustomOptions) {
      return getDefaultAudio();
    }
    const instance = new AudioEngine(options);
    if (!defaultEngine || defaultEngine._destroyed) {
      defaultEngine = instance;
    }
    return instance;
  }

  const staticApi = {
    AudioEngine,
    createAudioEngine,
    getDefaultAudio,
    TALEMPONG_NOTES,
  };

  [
    'init',
    'unlock',
    'setMuted',
    'toggleMute',
    'isMuted',
    'setVolume',
    'playLaunchTick',
    'playThrow',
    'playLaunch',
    'playQuack',
    'playEmptyStamina',
    'playRaceStart',
    'playFlap',
    'playChili',
    'playPadi',
    'playUpdraft',
    'playPickup',
    'playNearMiss',
    'playTurbo',
    'playHit',
    'playBonk',
    'playShieldBlock',
    'playEliminated',
    'playFinish',
    'startBGM',
    'stopBGM',
    'destroy',
  ].forEach((methodName) => {
    staticApi[methodName] = (...args) => getDefaultAudio()[methodName](...args);
  });

  return staticApi;
});
