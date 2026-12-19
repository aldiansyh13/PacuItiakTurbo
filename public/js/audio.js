(function (global) {
  'use strict';

  const PacuItiak = (global.PacuItiak = global.PacuItiak || {});

  let ctx = null;
  let masterGain = null;
  let masterVolume = 1.0;
  let recordDest = null;
  let muted = false;
  let bgmTimer = null;
  let bgmStep = 0;

  const decodedBufferCache = new Map();
  const rawBgmBytesCache = new Map();
  let activeBufferSource = null;
  let activeVoiceResolver = null;

  // BGM Track Player + Auto-Ducking agar suara komentator selalu paling jelas
  let bgmSourceNode = null;
  let bgmGainNode = null;
  let bgmAudioEl = null;
  let bgmElLoopTimer = null;
  let bgmDucked = false;
  let bgmBoosted = false;
  let bgmPlayingCustom = false;
  let bgmStarting = false;
  let bgmRunId = 0;

  // BGM Menu Awal (00:00 -> 00:47 berulang dengan fade-in & fade-out halus sampai Cutscene/Balapan)
  const MENU_BGM_CONFIG = Object.freeze({
    url: '/audio/menu/menu-bgm.mp3',
    startSec: 0,
    endSec: 47,
    fadeInSec: 2.5,
    fadeOutSec: 2.5,
    volume: 0.42,
  });
  const CLICK_SFX_URL = '/audio/sfx/click.wav';

  let menuBgmSourceNode = null;
  let menuBgmGainNode = null;
  let menuBgmAudioEl = null;
  let menuBgmElTimer = null;
  let menuBgmActive = false;
  let menuBgmStarting = false;
  let menuBgmPendingResume = false;
  let menuBgmRunId = 0;
  let lastClickSfxAt = 0;
  let clickSfxBuffer = null;
  let clickSfxDecoding = false;
  const clickSfxPool = [];
  let clickSfxPoolIdx = 0;

  function computeMenuBgmEnvelope(posSec, cfg = MENU_BGM_CONFIG) {
    const start = Math.max(0, Number(cfg.startSec) || 0);
    const end = Math.max(start + 1, Number(cfg.endSec) || 47);
    const dur = end - start;
    const fadeIn = Math.min(Math.max(0.05, Number(cfg.fadeInSec) || 2.5), dur * 0.45);
    const fadeOut = Math.min(Math.max(0.05, Number(cfg.fadeOutSec) || 2.5), dur * 0.45);
    const elapsed = Math.max(0, Math.min(dur, (Number(posSec) || 0) - start));
    if (elapsed < fadeIn) return elapsed / fadeIn;
    if (elapsed > dur - fadeOut) return Math.max(0, (dur - elapsed) / fadeOut);
    return 1.0;
  }

  // Daftar file default agar tetap bisa diputar walau dibuka lewat file:// (tanpa server)
  const KNOWN_LOCAL_SHOUTS = [
    'taruih', 'capek', 'mantab', 'babayo_itiak_den', 'leyak_itiak_ang',
    'sagiko_se_nyo', 'launch_itu_nyo', 'launch_rancak_lemparan', 'launch_agiah_naiak',
    'start_lapeh', 'pacah_samba_lado', 'tambuah_ciek', 'ikuik_angin', 'kancang_bana',
    'ondeh_pasawat', 'indak_ado_lawan', 'tingga_balakang', 'ma_itiak_ang',
    'ondeh_tasangkuik', 'bajak_sawah', 'itiak_lado_mudo', 'tipih_bana',
    'sangenek_lai', 'manang_juara', 'kalah_kuali',
    'cutscene_panen_sorak', 'cutscene_obrol_panen', 'cutscene_ajak_pacu'
  ];
  const KNOWN_LOCAL_SAMPLES = [
    'komentator_juara1', 'komentator_podium2', 'komentator_nabrak',
    'komentator_start', 'komentator_nemesis'
  ];

  // Status aset & mesin TTS
  let manifest = {
    ttsMode: 'browser-tts',
    ttsModel: 'web-speech-id',
    shouts: {},
    samples: {},
    bgm: { available: false, url: null, file: null, config: { startSec: 1.5, endSec: 0, volume: 1.45, duckVolume: 0.88, playbackRate: 1.0 } }
  };
  const VOICE_BOOST_GAIN = 1.85;
  let warmExciterCurve = null;

  function getWarmExciterCurve(drive = 2.4) {
    if (warmExciterCurve) return warmExciterCurve;
    const n = 2048;
    const curve = new Float32Array(n);
    for (let i = 0; i < n; i += 1) {
      const x = (i * 2) / (n - 1) - 1;
      // Soft-clipping harmonik (menghasilkan harmonik ke-2 & ke-3 agar bass gandang terdengar jelas di speaker laptop!)
      curve[i] = Math.tanh(x * drive + 0.12 * x * x) / Math.tanh(drive);
    }
    warmExciterCurve = curve;
    return curve;
  }
  let manifestLoaded = false;

  // Player audio aktif
  let activeShoutAudio = null;
  let activeCommentaryAudio = null;
  let activeCommentaryAbort = null;
  const ttsBlobCache = new Map();

  // ==================== ANTREAN SUARA SEKUENSIAL (ANTI BENTROK / ANTI TERPOTONG) ====================
  let voicePlaying = false;
  let voiceQueue = [];
  let voiceGapTimer = null;
  let lastVoiceEndedAt = 0;
  let voiceRunToken = 0;
  let finishAudioLock = false;
  let lastPlayedVoiceId = null;
  let lastPlayedFinishId = null;
  const recentVoiceIds = [];
  const lastPlayedAtById = new Map();
  const VOICE_REPEAT_COOLDOWN_MS = 18000;
  let shoutListener = null;

  // Browser Web Speech API state
  let cachedVoices = [];
  let speakDelayTimer = null;
  let keepAliveTimer = null;

  // Tangga nada pentatonik ceria bernuansa Talempong Minangkabau
  const TALEMPONG_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 783.99, 659.25, 587.33];
  const HARVEST_TALEMPONG = [523.25, 659.25, 783.99, 880.0, 1046.5, 880.0, 783.99, 659.25, 587.33, 659.25, 783.99, 587.33];

  function isHttpOrigin() {
    return global.location && /^https?:$/i.test(global.location.protocol);
  }

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : masterVolume;
      if (typeof ctx.createDynamicsCompressor === 'function') {
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.setValueAtTime(-6, ctx.currentTime);
        limiter.knee.setValueAtTime(12, ctx.currentTime);
        limiter.ratio.setValueAtTime(6, ctx.currentTime);
        limiter.attack.setValueAtTime(0.003, ctx.currentTime);
        limiter.release.setValueAtTime(0.18, ctx.currentTime);
        masterGain.connect(limiter);
        limiter.connect(ctx.destination);
        if (typeof ctx.createMediaStreamDestination === 'function') {
          recordDest = ctx.createMediaStreamDestination();
          limiter.connect(recordDest);
        }
      } else {
        masterGain.connect(ctx.destination);
        if (typeof ctx.createMediaStreamDestination === 'function') {
          recordDest = ctx.createMediaStreamDestination();
          masterGain.connect(recordDest);
        }
      }
      if (typeof ctx.addEventListener === 'function') {
        ctx.addEventListener('statechange', () => {
          if (ctx && ctx.state === 'running') {
            decodeClickSfx(ctx);
            if (menuBgmPendingResume && !muted && !menuBgmActive && !menuBgmStarting) {
              menuBgmPendingResume = false;
              startMenuBgm();
            }
          }
        });
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function getOutputNode(ac) {
    return masterGain || ac.destination;
  }

  function tone(freq, duration, type = 'triangle', gainVal = 0.08, slideTo = null, delay = 0) {
    const ac = ensureContext();
    if (!ac) return;

    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(getOutputNode(ac));
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playCrowdBurst(mood = 'cheer') {
    const ac = ensureContext();
    if (!ac) return;

    const duration = mood === 'win' ? 1.15 : mood === 'bonk' ? 0.6 : 0.55;
    const sampleCount = Math.floor(ac.sampleRate * duration);
    const buffer = ac.createBuffer(1, sampleCount, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i += 1) {
      data[i] = (Math.random() * 2 - 1) * 0.85;
    }

    const src = ac.createBufferSource();
    src.buffer = buffer;

    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = mood === 'bonk' ? 2.6 : 1.3;

    const now = ac.currentTime;
    if (mood === 'bonk' || mood === 'lose') {
      filter.frequency.setValueAtTime(920, now);
      filter.frequency.exponentialRampToValueAtTime(380, now + duration);
    } else if (mood === 'win') {
      filter.frequency.setValueAtTime(720, now);
      filter.frequency.exponentialRampToValueAtTime(1650, now + duration * 0.72);
    } else {
      filter.frequency.setValueAtTime(840, now);
      filter.frequency.exponentialRampToValueAtTime(1380, now + duration);
    }

    const gain = ac.createGain();
    const peak = mood === 'win' ? 0.22 : 0.14;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peak, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(peak * 0.72, now + duration * 0.65);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(getOutputNode(ac));
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  function getActiveBgmConfig() {
    const cfg = manifest.bgm?.config || {};
    return {
      startSec: Math.max(0, Number(cfg.startSec) || 0),
      endSec: Math.max(0, Number(cfg.endSec) || 0),
      volume: Math.max(0.05, Math.min(2.5, Number(cfg.volume) || 1.45)),
      duckVolume: Math.max(0.03, Math.min(1.8, Number(cfg.duckVolume) || 0.88)),
      playbackRate: Math.max(0.85, Math.min(1.25, Number(cfg.playbackRate) || 1.0))
    };
  }

  function applyBgmGain(immediate = false) {
    const cfg = getActiveBgmConfig();
    const target = Math.max(0.001, bgmDucked ? cfg.duckVolume : cfg.volume);
    if (bgmGainNode && ctx) {
      const now = ctx.currentTime;
      const curVal = Number.isFinite(bgmGainNode.gain.value) ? Math.max(0.001, bgmGainNode.gain.value) : target;
      bgmGainNode.gain.cancelScheduledValues(now);
      if (immediate) {
        bgmGainNode.gain.setValueAtTime(target, now);
      } else {
        bgmGainNode.gain.setValueAtTime(curVal, now);
        bgmGainNode.gain.linearRampToValueAtTime(target, now + (bgmDucked ? 0.12 : 0.32));
      }
    }
    if (bgmAudioEl) {
      bgmAudioEl.volume = Math.max(0, Math.min(1, target));
    }
  }

  function applyBgmRate() {
    const cfg = getActiveBgmConfig();
    const rate = Math.min(1.28, cfg.playbackRate * (bgmBoosted ? 1.06 : 1.0));
    if (bgmSourceNode && ctx) {
      try {
        bgmSourceNode.playbackRate.setTargetAtTime(rate, ctx.currentTime, 0.15);
      } catch {}
    }
    if (bgmAudioEl) {
      bgmAudioEl.playbackRate = rate;
    }
  }

  function setBgmDucking(active) {
    const next = Boolean(active);
    if (bgmDucked === next) return;
    bgmDucked = next;
    applyBgmGain(false);
  }

  function stopCustomBgm(fadeMs = 280, bumpRunId = true) {
    if (bumpRunId) bgmRunId += 1;
    bgmPlayingCustom = false;
    bgmStarting = false;
    if (bgmElLoopTimer) {
      clearInterval(bgmElLoopTimer);
      bgmElLoopTimer = null;
    }
    if (bgmSourceNode) {
      const srcToStop = bgmSourceNode;
      const gainToFade = bgmGainNode;
      bgmSourceNode = null;
      bgmGainNode = null;
      if (gainToFade && ctx && fadeMs > 0) {
        const now = ctx.currentTime;
        gainToFade.gain.cancelScheduledValues(now);
        gainToFade.gain.setValueAtTime(Math.max(0.0001, gainToFade.gain.value), now);
        gainToFade.gain.linearRampToValueAtTime(0.0001, now + fadeMs / 1000);
        setTimeout(() => {
          try { srcToStop.stop(); } catch {}
        }, fadeMs + 30);
      } else {
        try { srcToStop.stop(); } catch {}
      }
    }
    if (bgmAudioEl) {
      try {
        bgmAudioEl.pause();
        bgmAudioEl.currentTime = 0;
      } catch {}
      bgmAudioEl = null;
    }
  }

  async function preloadBgmBuffer() {
    if (!isHttpOrigin()) return;
    const bgmInfo = manifest.bgm;
    if (!bgmInfo?.available || !bgmInfo?.url) return;
    if (decodedBufferCache.has(bgmInfo.url)) return;
    try {
      let rawBytes = rawBgmBytesCache.get(bgmInfo.url);
      if (!rawBytes) {
        const res = await fetch(bgmInfo.url);
        if (!res.ok) return;
        rawBytes = await res.arrayBuffer();
        rawBgmBytesCache.set(bgmInfo.url, rawBytes);
      }
      const ac = ctx;
      if (!ac) return;
      const buf = await ac.decodeAudioData(rawBytes.slice(0));
      decodedBufferCache.set(bgmInfo.url, buf);
    } catch {}
  }

  async function startCustomBgm(overrideConfig = null) {
    if (muted) return false;
    if (!overrideConfig && (bgmPlayingCustom || bgmStarting)) {
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return true;
    }
    if (!manifestLoaded) {
      await refreshManifest();
    }
    const bgmInfo = manifest.bgm;
    if (!bgmInfo?.available || !bgmInfo?.url) return false;

    // Hentikan Menu BGM & BGM lama SEBELUM mencatat myRun agar tidak membatalkan start baru
    stopMenuBgm(350);
    stopBgm();
    const myRun = ++bgmRunId;
    bgmStarting = true;
    const cfg = overrideConfig
      ? { ...getActiveBgmConfig(), ...overrideConfig }
      : getActiveBgmConfig();

    try {
      if (isHttpOrigin()) {
        const ac = ensureContext();
        if (ac) {
          try {
            if (ac.state === 'suspended') {
              await ac.resume().catch(() => {});
            }
            let buf = decodedBufferCache.get(bgmInfo.url);
            if (!buf) {
              let rawBytes = rawBgmBytesCache.get(bgmInfo.url);
              if (!rawBytes) {
                const res = await fetch(bgmInfo.url);
                if (!res.ok) throw new Error('BGM HTTP ' + res.status);
                rawBytes = await res.arrayBuffer();
                rawBgmBytesCache.set(bgmInfo.url, rawBytes);
              }
              buf = await ac.decodeAudioData(rawBytes.slice(0));
              decodedBufferCache.set(bgmInfo.url, buf);
            }
            if (muted || myRun !== bgmRunId) return false;

            stopCustomBgm(0, false);
            if (bgmTimer) {
              clearInterval(bgmTimer);
              bgmTimer = null;
            }
            const src = ac.createBufferSource();
            const gain = ac.createGain();
            src.buffer = buf;
            src.loop = true;

            const dur = buf.duration || 0;
            const startSec = Math.max(0, Math.min(dur > 1 ? dur - 1 : 0, cfg.startSec));
            const endSec = cfg.endSec > startSec + 1.5 && cfg.endSec <= dur ? cfg.endSec : dur;
            src.loopStart = startSec;
            src.loopEnd = endSec;
            src.playbackRate.value = cfg.playbackRate * (bgmBoosted ? 1.06 : 1.0);

            const targetVol = Math.max(0.001, bgmDucked ? cfg.duckVolume : cfg.volume);
            const now = ac.currentTime;
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(targetVol, now + 0.15);

            // Rantai EQ + Harmonic Exciter khusus Gandang Tambua Tasa:
            // race-bgm.wav aslinya dominan sub-bass <200Hz (tidak terdengar di speaker laptop).
            // Rantai ini membuang sub-bass lumpur, membangkitkan harmonik gandang di 250-900Hz & tasa di >2.2kHz!
            if (typeof ac.createBiquadFilter === 'function') {
              const hp = ac.createBiquadFilter();
              hp.type = 'highpass';
              hp.frequency.setValueAtTime(115, now);
              hp.Q.setValueAtTime(0.8, now);

              const punch = ac.createBiquadFilter();
              punch.type = 'peaking';
              punch.frequency.setValueAtTime(270, now);
              punch.Q.setValueAtTime(1.0, now);
              punch.gain.setValueAtTime(9.5, now);

              const body = ac.createBiquadFilter();
              body.type = 'peaking';
              body.frequency.setValueAtTime(780, now);
              body.Q.setValueAtTime(0.95, now);
              body.gain.setValueAtTime(11.5, now);

              const tasa = ac.createBiquadFilter();
              tasa.type = 'highshelf';
              tasa.frequency.setValueAtTime(2100, now);
              tasa.gain.setValueAtTime(10.5, now);

              if (typeof ac.createWaveShaper === 'function') {
                const exciter = ac.createWaveShaper();
                exciter.curve = getWarmExciterCurve(2.4);
                exciter.oversample = '2x';
                src.connect(hp);
                hp.connect(exciter);
                exciter.connect(punch);
              } else {
                src.connect(hp);
                hp.connect(punch);
              }
              punch.connect(body);
              body.connect(tasa);
              tasa.connect(gain);
            } else {
              src.connect(gain);
            }
            gain.connect(getOutputNode(ac));
            src.start(now, startSec);

            bgmSourceNode = src;
            bgmGainNode = gain;
            bgmPlayingCustom = true;
            return true;
          } catch {
            // Lanjut ke fallback HTMLAudioElement
          }
        }
      }

      if (muted || myRun !== bgmRunId) return false;

      // Fallback HTMLAudioElement dengan loop segmen manual
      try {
        stopCustomBgm(0, false);
        if (bgmTimer) {
          clearInterval(bgmTimer);
          bgmTimer = null;
        }
        const audio = new Audio(bgmInfo.url);
        audio.loop = true;
        audio.volume = Math.max(0, Math.min(1, bgmDucked ? cfg.duckVolume : cfg.volume));
        audio.playbackRate = cfg.playbackRate * (bgmBoosted ? 1.06 : 1.0);
        audio.currentTime = cfg.startSec || 0;
        await audio.play();
        if (muted || myRun !== bgmRunId) {
          audio.pause();
          return false;
        }
        bgmAudioEl = audio;
        bgmPlayingCustom = true;
        if (cfg.endSec > cfg.startSec + 1.5) {
          bgmElLoopTimer = setInterval(() => {
            if (!bgmAudioEl) return;
            if (bgmAudioEl.currentTime >= cfg.endSec) {
              bgmAudioEl.currentTime = cfg.startSec;
            }
          }, 120);
        }
        return true;
      } catch {
        return false;
      }
    } finally {
      if (myRun === bgmRunId) bgmStarting = false;
    }
  }

  function startSynthBgm() {
    if (bgmTimer || muted) return;
    if (!ensureContext()) return;
    bgmTimer = setInterval(() => {
      if (muted) return;
      const mult = bgmDucked ? 0.45 : 1.0;
      const note = TALEMPONG_NOTES[bgmStep % TALEMPONG_NOTES.length];
      tone(note, 0.19, 'triangle', 0.036 * mult);
      tone(note * 2, 0.09, 'sine', 0.013 * mult);
      if (bgmStep % 2 === 0) {
        tone(112, 0.14, 'sine', 0.052 * mult, 70);
      } else if (bgmStep % 4 === 3) {
        tone(165, 0.08, 'triangle', 0.028 * mult, 115);
      }
      bgmStep += 1;
    }, 240);
  }

  async function decodeClickSfx(ac) {
    if (!ac || clickSfxBuffer || clickSfxDecoding) return clickSfxBuffer;
    if (!isHttpOrigin() || typeof fetch !== 'function' || typeof ac.decodeAudioData !== 'function') return null;
    clickSfxDecoding = true;
    try {
      let bytes = rawBgmBytesCache.get(CLICK_SFX_URL);
      if (!bytes) {
        const res = await fetch(CLICK_SFX_URL);
        if (!res || !res.ok) return null;
        bytes = await res.arrayBuffer();
        rawBgmBytesCache.set(CLICK_SFX_URL, bytes);
      }
      const decoded = await ac.decodeAudioData(bytes.slice(0));
      if (decoded) clickSfxBuffer = decoded;
      return clickSfxBuffer;
    } catch {
      return null;
    } finally {
      clickSfxDecoding = false;
    }
  }

  async function preloadClickSfx() {
    if (!isHttpOrigin() || typeof fetch !== 'function') return null;
    try {
      let bytes = rawBgmBytesCache.get(CLICK_SFX_URL);
      if (!bytes) {
        const res = await fetch(CLICK_SFX_URL);
        if (!res || !res.ok) return null;
        bytes = await res.arrayBuffer();
        rawBgmBytesCache.set(CLICK_SFX_URL, bytes);
      }
      if (ctx && ctx.state === 'running' && !clickSfxBuffer) {
        decodeClickSfx(ctx);
      }
      return bytes;
    } catch {
      return null;
    }
  }

  function fireWebAudioClick(ac) {
    if (!ac || muted) return false;
    const now = ac.currentTime;
    if (clickSfxBuffer && typeof ac.createBufferSource === 'function') {
      const src = ac.createBufferSource();
      const gain = ac.createGain();
      src.buffer = clickSfxBuffer;
      gain.gain.setValueAtTime(0.92, now);
      src.connect(gain);
      gain.connect(getOutputNode(ac));
      src.start(now);
      return true;
    }

    decodeClickSfx(ac);
    const out = getOutputNode(ac);
    const osc1 = ac.createOscillator();
    const gain1 = ac.createGain();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(1080, now);
    if (typeof osc1.frequency.exponentialRampToValueAtTime === 'function') {
      osc1.frequency.exponentialRampToValueAtTime(560, now + 0.055);
    }
    gain1.gain.setValueAtTime(0.001, now);
    if (typeof gain1.gain.linearRampToValueAtTime === 'function') {
      gain1.gain.linearRampToValueAtTime(0.55, now + 0.002);
    } else {
      gain1.gain.setValueAtTime(0.55, now + 0.002);
    }
    gain1.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc1.connect(gain1);
    gain1.connect(out);
    osc1.start(now);
    osc1.stop(now + 0.085);

    const osc2 = ac.createOscillator();
    const gain2 = ac.createGain();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(2450, now);
    gain2.gain.setValueAtTime(0.001, now);
    if (typeof gain2.gain.linearRampToValueAtTime === 'function') {
      gain2.gain.linearRampToValueAtTime(0.30, now + 0.0015);
    } else {
      gain2.gain.setValueAtTime(0.30, now + 0.0015);
    }
    gain2.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
    osc2.connect(gain2);
    gain2.connect(out);
    osc2.start(now);
    osc2.stop(now + 0.045);
    return true;
  }

  function fireHtmlAudioClick() {
    if (muted) return false;
    const AudioCtor = typeof global.Audio === 'function' ? global.Audio : null;
    if (!AudioCtor) return false;
    try {
      if (clickSfxPool.length < 3) {
        clickSfxPool.push(new AudioCtor(CLICK_SFX_URL));
      }
      const el = clickSfxPool[clickSfxPoolIdx % clickSfxPool.length];
      clickSfxPoolIdx += 1;
      el.currentTime = 0;
      el.volume = Math.max(0, Math.min(1, 0.88 * masterVolume));
      const p = el.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
      return true;
    } catch {
      return false;
    }
  }

  async function preloadMenuBgmBytes() {
    if (!isHttpOrigin() || typeof fetch !== 'function') return null;
    const cached = rawBgmBytesCache.get(MENU_BGM_CONFIG.url);
    if (cached) return cached;
    try {
      const res = await fetch(MENU_BGM_CONFIG.url);
      if (!res || !res.ok) return null;
      const bytes = await res.arrayBuffer();
      rawBgmBytesCache.set(MENU_BGM_CONFIG.url, bytes);
      return bytes;
    } catch {
      return null;
    }
  }

  function stopMenuBgm(fadeMs = 420) {
    menuBgmRunId += 1;
    menuBgmActive = false;
    menuBgmStarting = false;
    menuBgmPendingResume = false;
    if (menuBgmElTimer) {
      clearInterval(menuBgmElTimer);
      menuBgmElTimer = null;
    }
    if (menuBgmSourceNode) {
      const srcToStop = menuBgmSourceNode;
      const gainToFade = menuBgmGainNode;
      menuBgmSourceNode = null;
      menuBgmGainNode = null;
      try { srcToStop.onended = null; } catch {}
      if (gainToFade && ctx && fadeMs > 0) {
        const now = ctx.currentTime;
        const curGain = Number.isFinite(gainToFade.gain.value) ? Math.max(0.0001, gainToFade.gain.value) : MENU_BGM_CONFIG.volume;
        gainToFade.gain.cancelScheduledValues(now);
        gainToFade.gain.setValueAtTime(curGain, now);
        gainToFade.gain.linearRampToValueAtTime(0.0001, now + fadeMs / 1000);
        setTimeout(() => {
          try { srcToStop.stop(); } catch {}
        }, fadeMs + 30);
      } else {
        try { srcToStop.stop(); } catch {}
      }
    }
    if (menuBgmAudioEl) {
      try {
        menuBgmAudioEl.pause();
        menuBgmAudioEl.currentTime = 0;
      } catch {}
      menuBgmAudioEl = null;
    }
  }

  function scheduleMenuBgmCycle(runId, buf) {
    if (muted || !menuBgmActive || runId !== menuBgmRunId || !ctx || !buf) return;
    const ac = ctx;
    const dur = Number(buf.duration) > 0 ? Number(buf.duration) : MENU_BGM_CONFIG.endSec;
    const segStart = Math.max(0, Math.min(dur > 1 ? dur - 1 : 0, MENU_BGM_CONFIG.startSec));
    const segEnd = Math.min(MENU_BGM_CONFIG.endSec, dur);
    const segDur = Math.max(1, segEnd - segStart);
    const fadeIn = Math.min(Math.max(0.05, MENU_BGM_CONFIG.fadeInSec), segDur * 0.45);
    const fadeOut = Math.min(Math.max(0.05, MENU_BGM_CONFIG.fadeOutSec), segDur * 0.45);

    const src = ac.createBufferSource();
    const gain = ac.createGain();
    src.buffer = buf;
    src.loop = false;

    const now = ac.currentTime;
    const holdAt = Math.max(fadeIn, segDur - fadeOut);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(MENU_BGM_CONFIG.volume, now + fadeIn);
    gain.gain.setValueAtTime(MENU_BGM_CONFIG.volume, now + holdAt);
    gain.gain.linearRampToValueAtTime(0.0001, now + segDur);

    src.connect(gain);
    gain.connect(getOutputNode(ac));

    menuBgmSourceNode = src;
    menuBgmGainNode = gain;

    src.onended = () => {
      if (menuBgmSourceNode === src) {
        menuBgmSourceNode = null;
        menuBgmGainNode = null;
      }
      if (menuBgmActive && !muted && runId === menuBgmRunId) {
        scheduleMenuBgmCycle(runId, buf);
      }
    };

    src.start(now, segStart, segDur);
  }

  async function startMenuBgm() {
    if (muted) return false;
    const elRunning = Boolean(menuBgmAudioEl && !menuBgmAudioEl.paused);
    const ctxRunning = Boolean(menuBgmSourceNode && ctx && ctx.state === 'running');
    if (menuBgmStarting || (menuBgmActive && (ctxRunning || elRunning))) {
      return true;
    }

    stopBgm();
    stopMenuBgm(0);
    const myRun = ++menuBgmRunId;
    menuBgmStarting = true;

    try {
      if (isHttpOrigin()) {
        const ac = ensureContext();
        if (ac) {
          if (ac.state === 'suspended') {
            await Promise.race([
              ac.resume().catch(() => {}),
              new Promise((resolve) => setTimeout(resolve, 250)),
            ]);
          }
          if (ac.state !== 'running') {
            menuBgmPendingResume = true;
            preloadMenuBgmBytes();
            return false;
          }
          menuBgmPendingResume = false;

          try {
            let buf = decodedBufferCache.get(MENU_BGM_CONFIG.url);
            if (!buf) {
              let rawBytes = rawBgmBytesCache.get(MENU_BGM_CONFIG.url);
              if (!rawBytes) {
                if (typeof fetch !== 'function') throw new Error('fetch unavailable');
                const res = await fetch(MENU_BGM_CONFIG.url);
                if (!res || !res.ok) throw new Error('Menu BGM HTTP ' + (res && res.status));
                rawBytes = await res.arrayBuffer();
                rawBgmBytesCache.set(MENU_BGM_CONFIG.url, rawBytes);
              }
              buf = await ac.decodeAudioData(rawBytes.slice(0));
              decodedBufferCache.set(MENU_BGM_CONFIG.url, buf);
            }
            if (muted || myRun !== menuBgmRunId) return false;
            menuBgmActive = true;
            scheduleMenuBgmCycle(myRun, buf);
            return true;
          } catch {
            // Lanjut ke fallback HTMLAudioElement
          }
        }
      }

      if (muted || myRun !== menuBgmRunId) return false;
      const AudioCtor = typeof global.Audio === 'function' ? global.Audio : null;
      if (!AudioCtor) return false;

      try {
        const audioEl = new AudioCtor(MENU_BGM_CONFIG.url);
        audioEl.loop = false;
        audioEl.currentTime = MENU_BGM_CONFIG.startSec;
        audioEl.volume = 0.001;
        await audioEl.play();
        if (muted || myRun !== menuBgmRunId) {
          audioEl.pause();
          return false;
        }
        menuBgmAudioEl = audioEl;
        menuBgmActive = true;
        menuBgmElTimer = setInterval(() => {
          if (!menuBgmAudioEl || !menuBgmActive || muted) return;
          if (menuBgmAudioEl.currentTime >= MENU_BGM_CONFIG.endSec || menuBgmAudioEl.ended) {
            menuBgmAudioEl.currentTime = MENU_BGM_CONFIG.startSec;
            menuBgmAudioEl.volume = 0.001;
            if (menuBgmAudioEl.paused) {
              menuBgmAudioEl.play().catch(() => {});
            }
            return;
          }
          const env = computeMenuBgmEnvelope(menuBgmAudioEl.currentTime, MENU_BGM_CONFIG);
          menuBgmAudioEl.volume = Math.max(0, Math.min(1, MENU_BGM_CONFIG.volume * env * masterVolume));
        }, 50);
        return true;
      } catch {
        return false;
      }
    } finally {
      if (myRun === menuBgmRunId) menuBgmStarting = false;
    }
  }

  async function startBgm() {
    if (muted) return;
    stopMenuBgm(350);
    if (!manifestLoaded) {
      await refreshManifest();
    }
    if (manifest.bgm?.available && manifest.bgm?.url) {
      const ok = await startCustomBgm();
      if (ok) return;
    }
    startSynthBgm();
  }

  function startCutsceneBgmLoop() {
    stopMenuBgm(350);
    stopBgm();
    if (muted) return;
    if (!ensureContext()) return;
    bgmStep = 0;
    const playStep = () => {
      if (muted) return;
      const mult = bgmDucked ? 0.38 : 0.85;
      const note = HARVEST_TALEMPONG[bgmStep % HARVEST_TALEMPONG.length];
      tone(note, 0.24, 'triangle', 0.095 * mult);
      tone(note * 1.5, 0.14, 'sine', 0.04 * mult);
      tone(note * 2, 0.09, 'sine', 0.02 * mult);
      if (bgmStep % 3 === 0) {
        tone(118, 0.19, 'sine', 0.11 * mult, 74);
      } else if (bgmStep % 3 === 2) {
        tone(178, 0.11, 'triangle', 0.055 * mult, 128);
      }
      if (bgmStep % 6 === 0) {
        tone(196, 0.5, 'sine', 0.075 * mult, 188);
      }
      bgmStep += 1;
    };
    playStep();
    bgmTimer = setInterval(playStep, 250);
  }

  function playHarvestCheerSynth() {
    playCrowdBurst('win');
    setTimeout(() => {
      if (!muted) playCrowdBurst('cheer');
    }, 360);
    setTimeout(() => {
      if (!muted) playCrowdBurst('win');
    }, 780);
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
      tone(n, 0.22, 'triangle', 0.13, null, i * 0.09);
    });
  }

  function stopBgm() {
    stopCustomBgm(260);
    if (bgmTimer) {
      clearInterval(bgmTimer);
      bgmTimer = null;
    }
  }

  // ==================== BROWSER WEB SPEECH API (FIXED) ====================

  function refreshBrowserVoices() {
    if (!global.speechSynthesis) return [];
    try {
      const list = global.speechSynthesis.getVoices() || [];
      if (list.length > 0) cachedVoices = list;
    } catch {}
    return cachedVoices;
  }

  if (global.speechSynthesis) {
    refreshBrowserVoices();
    try {
      global.speechSynthesis.addEventListener('voiceschanged', refreshBrowserVoices);
    } catch {
      global.speechSynthesis.onvoiceschanged = refreshBrowserVoices;
    }
  }

  function scoreVoice(v) {
    const name = (v.name || '').toLowerCase();
    const lang = (v.lang || '').toLowerCase();
    if (lang.startsWith('id')) {
      if (name.includes('ardi') && name.includes('online')) return 120;
      if (name.includes('google') && name.includes('indonesia')) return 110;
      if (name.includes('gadis') && name.includes('online')) return 100;
      if (name.includes('natural') || name.includes('online')) return 95;
      return 80;
    }
    if (lang.startsWith('ms')) {
      if (name.includes('osman') && name.includes('online')) return 70;
      if (name.includes('natural') || name.includes('online')) return 65;
      return 55;
    }
    return 0;
  }

  function pickBestIndonesianVoice(preferredURI = '') {
    const voices = refreshBrowserVoices();
    if (preferredURI) {
      const exact = voices.find((v) => v.voiceURI === preferredURI || v.name === preferredURI);
      if (exact) return { voice: exact, score: scoreVoice(exact) };
    }
    let best = null;
    let bestScore = 0;
    for (const v of voices) {
      const s = scoreVoice(v);
      if (s > bestScore) {
        bestScore = s;
        best = v;
      }
    }
    return { voice: best, score: bestScore };
  }

  function clearSpeechTimers() {
    if (speakDelayTimer) {
      clearTimeout(speakDelayTimer);
      speakDelayTimer = null;
    }
    if (keepAliveTimer) {
      clearInterval(keepAliveTimer);
      keepAliveTimer = null;
    }
  }

  function stopBrowserSpeech() {
    clearSpeechTimers();
    if (global.speechSynthesis) {
      try {
        global.speechSynthesis.cancel();
      } catch {}
    }
  }

  function speakWithBrowserTTS(rawText, options = {}) {
    return new Promise((resolve) => {
      if (muted || !global.speechSynthesis || !rawText) {
        options.onStatus?.({ engine: 'none', state: 'unavailable', message: 'Browser tidak mendukung Web Speech API.' });
        resolve(false);
        return;
      }

      const catalog = PacuItiak.AudioCatalog;
      const textToSpeak = options.raw
        ? String(rawText).trim()
        : catalog
          ? catalog.normalizeMinangForTTS(rawText, 'browser')
          : String(rawText).trim();
      if (!textToSpeak) {
        resolve(false);
        return;
      }

      const { voice, score } = pickBestIndonesianVoice(options.voiceURI);
      if (!voice && !options.allowNonIndonesian) {
        options.onStatus?.({
          engine: 'browser-tts',
          state: 'no-id-voice',
          message: 'Voice Bahasa Indonesia tidak ditemukan di browser ini. Buka di Microsoft Edge/Chrome atau isi GEMINI_API_KEY di .env.'
        });
        resolve(false);
        return;
      }

      const wasBusy = Boolean(global.speechSynthesis.speaking || global.speechSynthesis.pending);
      stopBrowserSpeech();

      const startNow = () => {
        if (muted) {
          resolve(false);
          return;
        }
        try {
          const utter = new SpeechSynthesisUtterance(textToSpeak);
          if (voice) {
            utter.voice = voice;
            utter.lang = voice.lang || 'id-ID';
          } else {
            utter.lang = 'id-ID';
          }
          utter.rate = Number(options.rate) || 1.08;
          utter.pitch = Number(options.pitch) || 1.04;
          utter.volume = Number(options.volume) || 1.0;

          utter.onstart = () => {
            options.onStatus?.({
              engine: 'browser-tts',
              state: 'playing',
              voiceName: voice ? voice.name : 'Default id-ID',
              normalizedText: textToSpeak,
              isMalayFallback: score > 0 && score < 80
            });
            clearInterval(keepAliveTimer);
            keepAliveTimer = setInterval(() => {
              if (!global.speechSynthesis || !global.speechSynthesis.speaking) {
                clearInterval(keepAliveTimer);
                keepAliveTimer = null;
                return;
              }
              try {
                global.speechSynthesis.pause();
                global.speechSynthesis.resume();
              } catch {}
            }, 10000);
          };

          utter.onend = () => {
            clearSpeechTimers();
            options.onStatus?.({ engine: 'browser-tts', state: 'ended', voiceName: voice?.name });
            options.onEnd?.();
            resolve(true);
          };

          utter.onerror = (ev) => {
            clearSpeechTimers();
            options.onStatus?.({
              engine: 'browser-tts',
              state: 'error',
              message: `Browser TTS error: ${ev?.error || 'unknown'}`
            });
            options.onEnd?.();
            resolve(false);
          };

          global.speechSynthesis.speak(utter);
        } catch (err) {
          options.onStatus?.({ engine: 'browser-tts', state: 'error', message: err?.message || 'Gagal TTS' });
          resolve(false);
        }
      };

      if (wasBusy) {
        speakDelayTimer = setTimeout(startNow, 85);
      } else {
        startNow();
      }
    });
  }

  // ==================== MANIFEST & PEMUTAR FILE AUDIO ====================

  function buildStaticFallbackManifest(prefix = 'audio') {
    const localShouts = {};
    for (const id of KNOWN_LOCAL_SHOUTS) {
      localShouts[id] = { url: `${prefix}/shouts/${id}.wav`, file: `${id}.wav`, localGuess: true };
    }
    const localSamples = {};
    for (const id of KNOWN_LOCAL_SAMPLES) {
      localSamples[id] = { url: `${prefix}/samples/${id}.wav`, file: `${id}.wav`, localGuess: true };
    }
    return {
      ttsMode: 'browser-tts',
      ttsModel: 'web-speech-id',
      shouts: localShouts,
      samples: localSamples,
      bgm: { available: true, url: `${prefix}/bgm/race-bgm.wav`, file: 'race-bgm.wav', config: getActiveBgmConfig() }
    };
  }

  async function refreshManifest() {
    if (!isHttpOrigin()) {
      manifest = buildStaticFallbackManifest('audio');
      manifestLoaded = true;
      return manifest;
    }
    try {
      const res = await fetch('/api/audio/manifest', { cache: 'no-store' });
      if (!res.ok) throw new Error('Manifest HTTP ' + res.status);
      const data = await res.json();
      manifest = {
        ttsMode: data.ttsMode || 'browser-tts',
        ttsModel: data.ttsModel || 'web-speech-id',
        shouts: data.shouts || {},
        samples: data.samples || {},
        bgm: data.bgm || { available: true, url: '/audio/bgm/race-bgm.wav', file: 'race-bgm.wav', config: getActiveBgmConfig() }
      };
      manifestLoaded = true;
    } catch {
      // Fallback statis langsung ke /audio/... jika /api/audio/manifest belum aktif (mis. server lama / Live Server)
      manifest = buildStaticFallbackManifest('/audio');
      manifestLoaded = true;
    }
    return manifest;
  }

  function stopShoutAudio() {
    if (activeBufferSource) {
      try {
        activeBufferSource.onended = null;
        activeBufferSource.stop();
      } catch {}
      activeBufferSource = null;
    }
    if (activeShoutAudio) {
      try {
        activeShoutAudio.onended = null;
        activeShoutAudio.onerror = null;
        activeShoutAudio.pause();
        activeShoutAudio.currentTime = 0;
      } catch {}
      activeShoutAudio = null;
    }
    if (activeVoiceResolver) {
      const fn = activeVoiceResolver;
      activeVoiceResolver = null;
      try { fn(false); } catch {}
    }
  }

  function stopCommentaryAudio() {
    if (activeCommentaryAbort) {
      try {
        activeCommentaryAbort.abort();
      } catch {}
      activeCommentaryAbort = null;
    }
    if (activeCommentaryAudio) {
      try {
        activeCommentaryAudio.onended = null;
        activeCommentaryAudio.onerror = null;
        activeCommentaryAudio.pause();
        activeCommentaryAudio.currentTime = 0;
      } catch {}
      activeCommentaryAudio = null;
    }
  }

  async function playUrlViaWebAudio(url, volume = VOICE_BOOST_GAIN, token = null, playbackRate = 1.0) {
    const ac = ensureContext();
    if (!ac || !isHttpOrigin()) return false;
    try {
      let buf = decodedBufferCache.get(url);
      if (!buf) {
        const res = await fetch(url);
        if (!res.ok) return false;
        const arr = await res.arrayBuffer();
        buf = await ac.decodeAudioData(arr);
        decodedBufferCache.set(url, buf);
      }
      if (muted || (token !== null && token !== voiceRunToken)) return false;

      const src = ac.createBufferSource();
      const gain = ac.createGain();
      gain.gain.value = volume;
      src.buffer = buf;
      src.playbackRate.value = Math.max(0.75, Math.min(2.0, Number(playbackRate) || 1.0));
      src.connect(gain);
      gain.connect(getOutputNode(ac));
      activeBufferSource = src;
      return await new Promise((resolve) => {
        let done = false;
        const finish = (ok) => {
          if (done) return;
          done = true;
          if (activeBufferSource === src) activeBufferSource = null;
          if (activeVoiceResolver === finish) activeVoiceResolver = null;
          resolve(ok);
        };
        activeVoiceResolver = finish;
        src.onended = () => finish(true);
        src.start(0);
      });
    } catch {
      return false;
    }
  }

  async function playAudioUrl(url, volume = VOICE_BOOST_GAIN, slot = 'shout', token = null, playbackRate = 1.0) {
    if (muted || !url || (token !== null && token !== voiceRunToken)) return false;
    if (slot === 'shout' && isHttpOrigin()) {
      const ok = await playUrlViaWebAudio(url, volume, token, playbackRate);
      if (ok) return true;
      if (muted || (token !== null && token !== voiceRunToken)) return false;
    }
    return new Promise((resolve) => {
      const AudioCtor = global.Audio || (typeof Audio === 'function' ? Audio : null);
      if (!AudioCtor) {
        resolve(false);
        return;
      }
      const audio = new AudioCtor(url);
      audio.volume = Math.max(0, Math.min(1, volume));
      audio.playbackRate = Math.max(0.75, Math.min(2.0, Number(playbackRate) || 1.0));
      if (slot === 'shout') activeShoutAudio = audio;
      else activeCommentaryAudio = audio;

      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        if (slot === 'shout' && activeShoutAudio === audio) activeShoutAudio = null;
        if (slot === 'commentary' && activeCommentaryAudio === audio) activeCommentaryAudio = null;
        if (activeVoiceResolver === done) activeVoiceResolver = null;
        resolve(ok);
      };
      activeVoiceResolver = done;
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      audio.play().catch(() => done(false));
    });
  }

  // ==================== SEQUENTIAL VOICE QUEUE ENGINE ====================

  function rememberVoiceId(id) {
    if (!id) return;
    lastPlayedVoiceId = id;
    lastPlayedAtById.set(id, Date.now());
    const idx = recentVoiceIds.indexOf(id);
    if (idx !== -1) recentVoiceIds.splice(idx, 1);
    recentVoiceIds.push(id);
    if (recentVoiceIds.length > 14) recentVoiceIds.shift();
  }

  function getFileUrl(id, kind = 'shouts') {
    const map = kind === 'samples' ? manifest.samples : manifest.shouts;
    return map?.[id]?.url || null;
  }

  function clearVoiceQueue(stopCurrent = false) {
    voiceQueue = [];
    if (voiceGapTimer) {
      clearTimeout(voiceGapTimer);
      voiceGapTimer = null;
    }
    if (stopCurrent) {
      voiceRunToken += 1;
      voicePlaying = false;
      setBgmDucking(false);
      stopShoutAudio();
      stopCommentaryAudio();
      stopBrowserSpeech();
    }
  }

  async function executeVoiceTask(task, token) {
    if (muted || token !== voiceRunToken) return;

    if (task.type === 'file') {
      const url = getFileUrl(task.id, task.kind);
      if (!url) return;
      rememberVoiceId(task.id);
      if (shoutListener && task.displayText) {
        try {
          shoutListener({ id: task.id, displayText: task.displayText }, true);
        } catch {}
      }
      task.onStart?.();
      await playAudioUrl(url, task.volume ?? VOICE_BOOST_GAIN, 'shout', token);
      if (token === voiceRunToken) task.onEnd?.();
      return;
    }

    if (task.type === 'tts') {
      await runCommentaryTTS(task.text, task.options || {}, token);
    }
  }

  function scheduleNextVoice() {
    if (muted || voicePlaying || voiceQueue.length === 0) return;
    if (voiceGapTimer) return;

    const elapsedSinceLast = Date.now() - lastVoiceEndedAt;
    const gapMs = Math.max(0, 150 - elapsedSinceLast);

    voiceGapTimer = setTimeout(async () => {
      voiceGapTimer = null;
      if (muted || voicePlaying || voiceQueue.length === 0) return;

      const task = voiceQueue.shift();
      const token = voiceRunToken;
      voicePlaying = true;
      setBgmDucking(true);
      try {
        await executeVoiceTask(task, token);
      } finally {
        if (token === voiceRunToken) {
          voicePlaying = false;
          lastVoiceEndedAt = Date.now();
          if (voiceQueue.length > 0 && !muted) {
            scheduleNextVoice();
          } else {
            setBgmDucking(false);
          }
        }
      }
    }, gapMs);
  }

  /**
   * Memasukkan audio suara ke antrean sekuensial.
   * ATURAN KETAT: tidak pernah memotong audio yang sedang berbunyi!
   * Audio baru selalu menunggu audio aktif selesai 100%, lalu langsung diputar berurutan.
   */
  function enqueueVoiceTask(task) {
    if (muted) return false;
    if (finishAudioLock && !task.bypassFinishLock) return false;
    const priority = Number(task.priority ?? 1);

    // Hindari memasukkan ID yang sama persis jika sudah ada di antrean atau baru saja diputar
    if (task.id && voiceQueue.some((q) => q.id === task.id)) {
      return false;
    }

    // Priority 0 (sorakan heboh latar/ambient): hanya masuk bila tidak ada antrean sama sekali
    if (priority === 0 && (voicePlaying || voiceQueue.length > 0)) {
      return false;
    }

    // Batasi antrean maksimal 2 item agar reaksi selalu segar mengikuti kondisi balapan terkini
    if (voiceQueue.length >= 2) {
      // Cari item berprioritas paling rendah di antrean untuk digantikan oleh event lebih penting
      let lowestIdx = -1;
      let lowestPrio = priority;
      for (let i = 0; i < voiceQueue.length; i += 1) {
        if ((voiceQueue[i].priority ?? 1) < lowestPrio) {
          lowestPrio = voiceQueue[i].priority ?? 1;
          lowestIdx = i;
        }
      }
      if (lowestIdx === -1) return false;
      voiceQueue.splice(lowestIdx, 1);
    }

    // Sisipkan secara stabil berdasarkan prioritas (prioritas lebih tinggi di depan, prioritas sama tetap urut FIFO!)
    let insertIdx = voiceQueue.length;
    for (let i = 0; i < voiceQueue.length; i += 1) {
      if (priority > (voiceQueue[i].priority ?? 1)) {
        insertIdx = i;
        break;
      }
    }
    voiceQueue.splice(insertIdx, 0, task);
    if (task.type === 'file' && task.id) {
      rememberVoiceId(task.id);
    }

    scheduleNextVoice();
    return true;
  }

  async function runCommentaryTTS(text, options = {}, token) {
    if (muted || !text || token !== voiceRunToken) return;

    const catalog = PacuItiak.AudioCatalog;
    const geminiText = options.raw
      ? String(text).trim()
      : catalog
        ? catalog.normalizeMinangForTTS(text, 'gemini')
        : String(text).trim();

    if (!manifestLoaded && isHttpOrigin()) {
      await refreshManifest();
    }
    if (token !== voiceRunToken) return;

    const canUseServerTTS =
      isHttpOrigin() &&
      !options.forceBrowser &&
      manifest.ttsMode &&
      manifest.ttsMode !== 'browser-tts';

    if (canUseServerTTS) {
      const cacheKey = `${geminiText}|${options.voice || 'Fenrir'}|${options.style || ''}`;
      let blobUrl = ttsBlobCache.get(cacheKey);
      if (!blobUrl) {
        options.onStatus?.({
          engine: manifest.ttsMode,
          state: 'loading',
          message: `Menghasilkan suara ${manifest.ttsModel}...`
        });
        try {
          const ctrl = new AbortController();
          activeCommentaryAbort = ctrl;
          const res = await fetch('/api/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: geminiText,
              voice: options.voice || 'Fenrir',
              style:
                options.style ||
                'speaking loudly, rapidly, and enthusiastically like an excited Indonesian Minangkabau race commentator broadcasting live over an outdoor loudspeaker',
              raw: true
            }),
            signal: ctrl.signal
          });
          activeCommentaryAbort = null;
          if (!res.ok) throw new Error('TTS HTTP ' + res.status);
          const blob = await res.blob();
          blobUrl = URL.createObjectURL(blob);
          ttsBlobCache.set(cacheKey, blobUrl);
        } catch (err) {
          activeCommentaryAbort = null;
          if (err?.name === 'AbortError' || token !== voiceRunToken) return;
          await speakWithBrowserTTS(text, options);
          return;
        }
      }
      if (token !== voiceRunToken) return;
      options.onStatus?.({
        engine: manifest.ttsMode,
        state: 'playing',
        voiceName: `${manifest.ttsModel} (${options.voice || 'Fenrir'})`,
        normalizedText: geminiText
      });
      await playAudioUrl(blobUrl, 1.0, 'commentary', token);
      if (token === voiceRunToken) {
        options.onStatus?.({ engine: manifest.ttsMode, state: 'ended' });
        options.onEnd?.();
      }
      return;
    }

    await speakWithBrowserTTS(text, options);
  }

  function pickFreshCandidate(pool, kind = 'shouts', opts = {}) {
    if (!pool || pool.length === 0) return null;
    // Prioritaskan item yang file audionya benar-benar tersedia
    const withFiles = pool.filter((item) => Boolean(getFileUrl(item.id, kind)));
    const base = withFiles.length > 0 ? withFiles : pool;
    const now = Date.now();
    const cooldownMs = Number.isFinite(opts.cooldownMs) ? opts.cooldownMs : VOICE_REPEAT_COOLDOWN_MS;
    const recentWindow = recentVoiceIds.slice(-10);

    // 1. Kandidat segar: tidak dalam daftar terbaru & melewati jeda anti-ulang
    const fresh = base.filter((item) => {
      if (recentWindow.includes(item.id)) return false;
      const lastTs = lastPlayedAtById.get(item.id) || 0;
      return now - lastTs >= cooldownMs;
    });
    if (fresh.length > 0) {
      return fresh[Math.floor(Math.random() * fresh.length)];
    }

    // Jika kategori 1 item dilarang diulang terlalu cepat (mis. pickup tunggal), skip saja
    if (opts.allowRepeat === false) {
      return null;
    }

    // 2. Jika semua pernah diputar baru-baru ini, hindari ID yang baru saja berbunyi & pilih acak dari yang paling lama
    const notImmediate = base.length > 1 ? base.filter((item) => item.id !== lastPlayedVoiceId) : base;
    const sortedOldest = [...notImmediate].sort(
      (a, b) => (lastPlayedAtById.get(a.id) || 0) - (lastPlayedAtById.get(b.id) || 0)
    );
    const halfCount = Math.max(1, Math.ceil(sortedOldest.length / 2));
    const oldestSlice = sortedOldest.slice(0, halfCount);
    return oldestSlice[Math.floor(Math.random() * oldestSlice.length)];
  }

  // ==================== PUBLIC API ====================

  PacuItiak.Audio = {
    createAudioEngine() {
      return PacuItiak.Audio;
    },

    getDefaultAudio() {
      return PacuItiak.Audio;
    },

    init() {
      return Boolean(ensureContext());
    },

    unlock() {
      const ac = ensureContext();
      refreshBrowserVoices();
      preloadMenuBgmBytes();
      preloadClickSfx();
      if (ac && ac.state === 'running' && !clickSfxBuffer) {
        decodeClickSfx(ac);
      }
      if (!manifestLoaded) {
        refreshManifest().then(() => preloadBgmBuffer());
      } else {
        preloadBgmBuffer();
      }
    },

    setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      if (masterGain && ctx) {
        masterGain.gain.setValueAtTime(muted ? 0 : masterVolume, ctx.currentTime);
      }
      if (muted) {
        stopBgm();
        stopMenuBgm(120);
        clearVoiceQueue(true);
      }
      return muted;
    },

    setVolume(vol) {
      const n = Number(vol);
      if (Number.isFinite(n)) {
        masterVolume = Math.max(0, Math.min(1, n));
        if (masterGain && ctx && !muted) {
          masterGain.gain.setValueAtTime(masterVolume, ctx.currentTime);
        }
      }
      return masterVolume;
    },

    setPaused(isPaused) {
      if (ctx) {
        if (isPaused && ctx.state === 'running') {
          ctx.suspend().catch(() => {});
        } else if (!isPaused && ctx.state === 'suspended' && !muted) {
          ctx.resume().catch(() => {});
        }
      }
      if (bgmAudioEl) {
        if (isPaused) bgmAudioEl.pause();
        else if (!muted) bgmAudioEl.play().catch(() => {});
      }
      if (menuBgmAudioEl) {
        if (isPaused) menuBgmAudioEl.pause();
        else if (!muted && menuBgmActive) menuBgmAudioEl.play().catch(() => {});
      }
    },

    refreshManifest,

    getManifest() {
      return manifest;
    },

    setShoutListener(fn) {
      shoutListener = typeof fn === 'function' ? fn : null;
    },

    isVoiceBusy() {
      return voicePlaying || voiceQueue.length > 0;
    },

    clearVoiceQueue,

    isMuted() {
      return muted;
    },

    toggleMute() {
      return PacuItiak.Audio.setMuted(!muted);
    },

    startBGM() {
      return PacuItiak.Audio.startRaceBgm();
    },

    stopBGM() {
      return PacuItiak.Audio.stopRaceBgm();
    },

    playLaunchTick(meterRatio) {
      const r = Math.max(0, Math.min(1, Number(meterRatio) || 0.5));
      tone(320 + r * 360, 0.045, 'triangle', 0.055);
    },

    playThrow(quality) {
      return PacuItiak.Audio.playLaunch(quality === 'perfect' || quality === true);
    },

    playRaceStart() {
      PacuItiak.Audio.playGongAccent();
    },

    playEmptyStamina() {
      tone(220, 0.09, 'triangle', 0.1, 170);
      tone(190, 0.1, 'triangle', 0.09, 145, 0.1);
    },

    playPickup(type = 'padi') {
      if (type === 'updraft') PacuItiak.Audio.playUpdraft();
      else if (type === 'chili') PacuItiak.Audio.playChili();
      else PacuItiak.Audio.playPadi();
    },

    playShieldBlock() {
      tone(587.33, 0.14, 'triangle', 0.13, 783.99);
      tone(880, 0.18, 'sine', 0.11, null, 0.03);
      playCrowdBurst('cheer');
    },

    playHit() {
      return PacuItiak.Audio.playBonk();
    },

    playEliminated() {
      [392, 329.63, 293.66, 196].forEach((n, idx) => tone(n, 0.17, 'triangle', 0.11, null, idx * 0.09));
      playCrowdBurst('bonk');
    },

    destroy() {
      stopMenuBgm(0);
      stopBgm();
      clearVoiceQueue(true);
    },

    _getDebugState() {
      return {
        muted,
        masterVolume,
        ctxState: ctx ? ctx.state : 'none',
        manifestLoaded,
        bgmAvailable: Boolean(manifest.bgm && manifest.bgm.available),
        bgmUrl: (manifest.bgm && manifest.bgm.url) || null,
        bgmPlayingCustom,
        bgmStarting,
        bgmDucked,
        bgmConfig: getActiveBgmConfig(),
        bgmSynthActive: Boolean(bgmTimer),
        bgmBoosted,
        menuBgmActive,
        menuBgmStarting,
        finishAudioLock,
        lastPlayedVoiceId,
        lastPlayedFinishId,
        recentVoiceIds: [...recentVoiceIds],
        shoutCount: Object.keys(manifest.shouts || {}).length,
        sampleCount: Object.keys(manifest.samples || {}).length,
        voicePlaying,
        voiceQueueLen: voiceQueue.length,
      };
    },

    MENU_BGM_CONFIG,
    CLICK_SFX_URL,
    computeMenuBgmEnvelope,
    startMenuBgm,
    stopMenuBgm,
    isMenuBgmPlaying() {
      return Boolean(menuBgmActive);
    },

    resetRaceAudioState() {
      finishAudioLock = false;
      bgmBoosted = false;
      clearVoiceQueue(true);
    },

    startRaceBgm() {
      finishAudioLock = false;
      stopMenuBgm(350);
      if ((bgmPlayingCustom || bgmStarting) && !muted) {
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        return;
      }
      bgmStep = 0;
      bgmBoosted = false;
      startBgm();
    },

    previewCustomBgm(overrideConfig = null) {
      bgmBoosted = false;
      return startCustomBgm(overrideConfig);
    },

    setRaceBgmBoost(active) {
      const next = Boolean(active);
      if (bgmBoosted === next) return;
      bgmBoosted = next;
      applyBgmRate();
    },

    startCutsceneBgm() {
      startCutsceneBgmLoop();
    },

    stopRaceBgm() {
      stopBgm();
    },

    playHarvestCheer() {
      playHarvestCheerSynth();
    },

    playCrowdRoar(mood = 'cheer') {
      playCrowdBurst(mood);
    },

    playGongAccent() {
      tone(196, 0.5, 'sine', 0.22, 180);
      tone(392, 0.34, 'triangle', 0.12, 370);
    },

    getRecordingAudioStream() {
      ensureContext();
      return recordDest ? recordDest.stream : null;
    },

    playClick() {
      if (muted) return;
      const nowMs = Date.now();
      if (nowMs - lastClickSfxAt < 35) return;
      lastClickSfxAt = nowMs;

      const ac = ensureContext();
      if (ac) {
        if (ac.state === 'running') {
          fireWebAudioClick(ac);
          return;
        }
        if (ac.state === 'suspended' && typeof ac.resume === 'function') {
          Promise.resolve(ac.resume())
            .then(() => {
              if (muted) return;
              if (ac.state === 'running') fireWebAudioClick(ac);
              else fireHtmlAudioClick();
            })
            .catch(() => {
              if (!muted) fireHtmlAudioClick();
            });
          return;
        }
      }
      fireHtmlAudioClick();
    },

    playQuack() {
      tone(460, 0.09, 'sawtooth', 0.055, 310);
      tone(430, 0.08, 'sawtooth', 0.045, 290, 0.08);
    },

    playFlap() {
      tone(210, 0.08, 'sine', 0.05, 360);
    },

    playLaunch(perfect) {
      if (perfect) {
        tone(523.25, 0.12, 'triangle', 0.09);
        tone(659.25, 0.14, 'triangle', 0.09, null, 0.08);
        tone(1046.5, 0.25, 'triangle', 0.1, null, 0.16);
        playCrowdBurst('cheer');
      } else {
        tone(392, 0.15, 'triangle', 0.07, 520);
      }
    },

    playChili() {
      tone(660, 0.1, 'square', 0.045, 990);
      tone(990, 0.14, 'triangle', 0.06, 1320, 0.06);
    },

    playPadi() {
      tone(523.25, 0.11, 'sine', 0.07);
      tone(659.25, 0.15, 'sine', 0.07, null, 0.07);
    },

    playUpdraft() {
      tone(320, 0.25, 'sine', 0.06, 760);
    },

    playTurbo() {
      tone(220, 0.35, 'sawtooth', 0.065, 880);
      tone(440, 0.35, 'triangle', 0.06, 1180, 0.05);
      playCrowdBurst('cheer');
    },

    playNearMiss() {
      tone(784, 0.09, 'triangle', 0.07, 1046);
    },

    playBonk() {
      tone(175, 0.22, 'sawtooth', 0.09, 65);
      playCrowdBurst('bonk');
    },

    playFinish(won) {
      const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [440, 523.25, 587.33];
      notes.forEach((n, idx) => tone(n, 0.22, 'triangle', 0.085, null, idx * 0.11));
      playCrowdBurst(won ? 'win' : 'lose');
    },

    /**
     * Hentikan SEMUA audio lain (BGM + antrean + suara aktif) dan putar HANYA SATU audio finish.
     * Mengunci antrean suara in-game sampai balapan berikutnya dimulai agar tidak pernah menumpuk.
     */
    playExclusiveFinishAudio(outcome = 'win') {
      bgmBoosted = false;
      stopCustomBgm(60, true);
      if (bgmTimer) {
        clearInterval(bgmTimer);
        bgmTimer = null;
      }
      clearVoiceQueue(true);
      finishAudioLock = true;
      if (muted) return null;

      const catalog = PacuItiak.AudioCatalog;
      const candidates =
        outcome === 'win'
          ? [
              { id: 'manang_juara', kind: 'shouts' },
              { id: 'komentator_juara1', kind: 'samples' },
            ]
          : outcome === 'eliminated'
            ? [
                { id: 'komentator_nabrak', kind: 'samples' },
                { id: 'itiak_lado_mudo', kind: 'shouts' },
              ]
            : [
                { id: 'kalah_kuali', kind: 'shouts' },
                { id: 'komentator_podium2', kind: 'samples' },
              ];

      const available = candidates.filter((c) => Boolean(getFileUrl(c.id, c.kind)));
      if (available.length === 0) {
        if (outcome === 'eliminated') PacuItiak.Audio.playEliminated();
        else PacuItiak.Audio.playFinish(outcome === 'win');
        return null;
      }

      const freshFinish = available.length > 1
        ? available.filter((c) => c.id !== lastPlayedFinishId)
        : available;
      const pickPool = freshFinish.length > 0 ? freshFinish : available;
      const chosen = pickPool[Math.floor(Math.random() * pickPool.length)];
      lastPlayedFinishId = chosen.id;

      const item = chosen.kind === 'samples'
        ? catalog?.findSampleById(chosen.id)
        : catalog?.findShoutById(chosen.id);

      enqueueVoiceTask({
        type: 'file',
        kind: chosen.kind,
        id: chosen.id,
        displayText: item?.displayText || item?.label || '',
        priority: 4,
        volume: 1.85,
        bypassFinishLock: true,
      });
      return chosen;
    },

    /**
     * Memasukkan teriakan situasional ke antrean sekuensial (selesai satu-satu, tidak pernah bentrok!).
     */
    playCrowdShout(category, opts = {}) {
      if (finishAudioLock && !opts.bypassFinishLock) return null;
      const catalog = PacuItiak.AudioCatalog;
      if (!catalog) return null;

      const pool = catalog.getShoutsByCategory(category);
      const chosen = pickFreshCandidate(pool, 'shouts', {
        cooldownMs: opts.cooldownMs,
        allowRepeat: opts.allowRepeat,
      });
      if (!chosen) return null;

      const prio =
        typeof opts.priority === 'number'
          ? opts.priority
          : opts.priority === 'critical'
            ? 3
            : opts.priority === 'high'
              ? 2
              : opts.priority === 'ambient'
                ? 0
                : 1;

      const hasFile = Boolean(getFileUrl(chosen.id, 'shouts'));
      if (hasFile && !muted) {
        enqueueVoiceTask({
          type: 'file',
          kind: 'shouts',
          id: chosen.id,
          displayText: chosen.displayText,
          priority: prio,
          bypassFinishLock: Boolean(opts.bypassFinishLock),
        });
      } else if (shoutListener && (!voicePlaying || prio >= 2)) {
        try {
          shoutListener(chosen, false);
        } catch {}
      }
      return chosen;
    },

    /**
     * Memasukkan 1 klip audio spesifik (dari shouts/ atau samples/) ke antrean sekuensial.
     * Gunakan opts.immediate = true HANYA di Studio Audio untuk tes klik manual.
     */
    enqueueClip(id, kind = 'shouts', opts = {}) {
      if (finishAudioLock && !opts.immediate && !opts.bypassFinishLock) return false;
      const catalog = PacuItiak.AudioCatalog;
      const item = kind === 'samples' ? catalog?.findSampleById(id) : catalog?.findShoutById(id);
      const url = getFileUrl(id, kind);
      if (!url) return false;

      if (opts.immediate) {
        finishAudioLock = false;
        clearVoiceQueue(true);
      }

      return enqueueVoiceTask({
        type: 'file',
        kind,
        id,
        displayText: opts.displayText || item?.displayText || item?.label || '',
        priority: opts.priority ?? 2,
        onStart: opts.onStart,
        onEnd: opts.onEnd,
        bypassFinishLock: Boolean(opts.immediate || opts.bypassFinishLock),
      });
    },

    /**
     * Komentator heboh & acak sepanjang lomba — selalu variasi tinggi (anti-spam/anti-ulang),
     * menyesuaikan peringkat, kecepatan & jarak, dan TIDAK PERNAH memutar audio khusus
     * makan lado (`pacah_samba_lado`), tabrakan (`tasangkuik`), atau finish.
     */
    enqueueAmbientRaceShout(raceState = {}) {
      if (muted || finishAudioLock || this.isVoiceBusy()) return null;
      const catalog = PacuItiak.AudioCatalog;
      if (!catalog) return null;

      const { rank = 2, speedKmh = 90, distM = 200, phase = 'racing' } = raceState;

      let candidateIds = [];
      if (phase === 'launching') {
        candidateIds = ['taruih', 'capek', 'mantab', 'launch_itu_nyo', 'launch_rancak_lemparan'];
      } else if (distM >= 720) {
        candidateIds = [
          'sangenek_lai', 'taruih', 'capek', 'kancang_bana', 'mantab',
          'babayo_itiak_den', 'indak_ado_lawan', 'leyak_itiak_ang',
          'ondeh_pasawat', 'tingga_balakang', 'sagiko_se_nyo'
        ];
      } else if (rank === 1) {
        candidateIds = [
          'mantab', 'kancang_bana', 'indak_ado_lawan', 'babayo_itiak_den',
          'leyak_itiak_ang', 'sagiko_se_nyo', 'tingga_balakang', 'ma_itiak_ang',
          'ondeh_pasawat', 'taruih', 'launch_rancak_lemparan', 'capek'
        ];
      } else if (speedKmh >= 106) {
        candidateIds = [
          'ondeh_pasawat', 'kancang_bana', 'babayo_itiak_den', 'mantab',
          'taruih', 'capek', 'leyak_itiak_ang', 'sagiko_se_nyo',
          'indak_ado_lawan', 'launch_itu_nyo', 'ma_itiak_ang'
        ];
      } else {
        candidateIds = [
          'taruih', 'capek', 'kancang_bana', 'mantab', 'launch_itu_nyo',
          'launch_rancak_lemparan', 'babayo_itiak_den', 'leyak_itiak_ang',
          'sagiko_se_nyo', 'tingga_balakang', 'ma_itiak_ang', 'ondeh_pasawat',
          'indak_ado_lawan'
        ];
      }

      const pool = candidateIds
        .map((id) => catalog.findShoutById(id))
        .filter((item) => item && Boolean(getFileUrl(item.id, 'shouts')));

      const chosen = pickFreshCandidate(pool, 'shouts', { cooldownMs: 20000 });
      if (!chosen) return null;

      enqueueVoiceTask({
        type: 'file',
        kind: 'shouts',
        id: chosen.id,
        displayText: chosen.displayText,
        priority: 0
      });
      return chosen;
    },

    // Dipakai oleh Cutscene Budaya untuk memutar 1 dialog penuh sampai selesai 100% tanpa pernah terpotong
    async playCutsceneClip(id, kind = 'shouts', opts = {}) {
      if (muted) return false;
      if (!manifestLoaded) {
        await refreshManifest();
      }
      const url = getFileUrl(id, kind);
      if (!url) return false;
      finishAudioLock = false;
      clearVoiceQueue(true);
      const token = voiceRunToken;
      voicePlaying = true;
      setBgmDucking(true);
      const rate = Math.max(0.75, Math.min(2.0, Number(opts.playbackRate) || 1.0));
      try {
        return await playAudioUrl(url, VOICE_BOOST_GAIN, 'shout', token, rate);
      } finally {
        if (token === voiceRunToken) {
          voicePlaying = false;
          lastVoiceEndedAt = Date.now();
          setBgmDucking(false);
        }
      }
    },

    setActiveVoicePlaybackRate(rate = 1.0) {
      const clamped = Math.max(0.75, Math.min(2.0, Number(rate) || 1.0));
      if (activeBufferSource && ctx) {
        try {
          activeBufferSource.playbackRate.setTargetAtTime(clamped, ctx.currentTime, 0.06);
        } catch {}
      }
      if (activeShoutAudio) {
        try { activeShoutAudio.playbackRate = clamped; } catch {}
      }
    },

    // Dipakai oleh Studio Audio & Cutscene untuk memutar 1 file langsung
    playShoutById(id, kind = 'shouts', opts = {}) {
      const url = getFileUrl(id, kind);
      if (!url) return Promise.resolve(false);
      if (opts.queued) {
        return Promise.resolve(this.enqueueClip(id, kind, opts));
      }
      clearVoiceQueue(true);
      const token = voiceRunToken;
      voicePlaying = true;
      setBgmDucking(true);
      return playAudioUrl(url, VOICE_BOOST_GAIN, 'shout', token).finally(() => {
        if (token === voiceRunToken) {
          voicePlaying = false;
          lastVoiceEndedAt = Date.now();
          setBgmDucking(false);
        }
      });
    },

    /**
     * Membacakan komentar Uda Komentator AI.
     * - Jika `options.queued === true`: menunggu suara sebelumnya selesai 100% (tidak bentrok!).
     * - Jika `options.queued !== true` (klik manual tombol Bacakan Suara / Studio Audio): langsung putar.
     */
    async speakCommentary(text, options = {}) {
      if (muted || !text) return;
      if (options.queued) {
        enqueueVoiceTask({
          type: 'tts',
          text,
          options,
          priority: options.priority ?? 3
        });
        return;
      }
      clearVoiceQueue(true);
      const token = voiceRunToken;
      voicePlaying = true;
      setBgmDucking(true);
      try {
        await runCommentaryTTS(text, options, token);
      } finally {
        if (token === voiceRunToken) {
          voicePlaying = false;
          lastVoiceEndedAt = Date.now();
          if (voiceQueue.length > 0 && !muted) {
            scheduleNextVoice();
          } else {
            setBgmDucking(false);
          }
        }
      }
    },

    listBrowserVoices() {
      return refreshBrowserVoices().map((v) => ({
        name: v.name,
        lang: v.lang,
        voiceURI: v.voiceURI,
        localService: v.localService,
        score: scoreVoice(v)
      }));
    },

    getVoiceStatus() {
      const best = pickBestIndonesianVoice();
      return {
        ttsMode: manifest.ttsMode,
        ttsModel: manifest.ttsModel,
        shoutFileCount: Object.keys(manifest.shouts || {}).length,
        sampleFileCount: Object.keys(manifest.samples || {}).length,
        bestBrowserVoice: best.voice ? `${best.voice.name} (${best.voice.lang})` : null,
        hasBrowserIndonesianVoice: Boolean(best.voice)
      };
    },

    stopSpeaking() {
      clearVoiceQueue(true);
    }
  };

  if (typeof module === 'object' && module && module.exports) {
    module.exports = PacuItiak.Audio;
  }

  if (global && typeof global.addEventListener === 'function') {
    global.addEventListener('DOMContentLoaded', () => {
      preloadMenuBgmBytes();
      preloadClickSfx();
      refreshManifest().then(() => preloadBgmBuffer());
      refreshBrowserVoices();
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
