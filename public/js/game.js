(function attachGameModule(rootFactory) {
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
    globalScope.PacuItiak.Game = exported;
  }
})(function createGameNamespace(globalScope) {
  'use strict';

  const PHASES = Object.freeze({
    LAUNCHING: 'launching',
    THROWING: 'throwing',
    RACING: 'racing',
    FINISHED: 'finished',
    ELIMINATED: 'eliminated',
  });

  const VALID_TRANSITIONS = Object.freeze({
    launching: Object.freeze(['throwing']),
    throwing: Object.freeze(['racing']),
    racing: Object.freeze(['finished', 'eliminated']),
    finished: Object.freeze([]),
    eliminated: Object.freeze([]),
  });

  const CONSTANTS = Object.freeze({
    RACE_DISTANCE: 800,
    THROW_DURATION: 0.65,
    THROW_RELEASE_RATIO: 0.45,
    STUN_DURATION: 1.0,
    STUN_GRACE_DURATION: 0.45,
    START_ALTITUDE: 215,
    MAX_ALTITUDE: 420,
    MAX_DT: 0.05,
    SWEET_SPOT_MIN: 0.78,
    SWEET_SPOT_MAX: 0.94,
  });

  const LAUNCH_MULTIPLIERS = Object.freeze({
    perfect: Object.freeze({ speedMult: 1.25, liftBonus: 34, vyMult: 1.22, distMult: 1.18 }),
    great: Object.freeze({ speedMult: 1.05, liftBonus: 18, vyMult: 1.06, distMult: 1.06 }),
    good: Object.freeze({ speedMult: 0.85, liftBonus: 4, vyMult: 0.9, distMult: 0.95 }),
    weak: Object.freeze({ speedMult: 0.55, liftBonus: -18, vyMult: 0.65, distMult: 0.78 }),
  });

  const WEATHER_PHYSICS = Object.freeze({
    cerah: Object.freeze({ headwindFactor: 0.42, gustFactor: 0.25, rainWeight: 0 }),
    berangin: Object.freeze({ headwindFactor: 0.85, gustFactor: 1.0, rainWeight: 2 }),
    gerimis: Object.freeze({ headwindFactor: 0.6, gustFactor: 0.55, rainWeight: 18 }),
    kabut: Object.freeze({ headwindFactor: 0.48, gustFactor: 0.35, rainWeight: 4 }),
  });

  const DEFAULT_RACE_CONFIG = Object.freeze({
    duckName: 'Si Kumbang Harau',
    playerName: 'Pajoki Kamu',
    recipe: 'Dedak padi emas Payakumbuh, jahe merah, dan madu lembah Harau',
    appearance: {
      primaryColor: '#1f2937',
      accentColor: '#eab308',
      accessory: 'Syal Marawa Tiga Warna',
    },
    stats: {
      launchPower: 7,
      wingAgility: 6,
      stamina: 6,
      windResist: 6,
    },
    turboSkill: {
      name: 'Kilek Lado Payakumbuh',
      effect: 'speed',
      description: 'Melejitkan kecepatan terbang seketika di atas pematang sawah.',
    },
    weather: {
      condition: 'cerah',
      label: 'Cerah Pagi Lembah Harau',
      windStrength: 3,
      description: 'Langit biru jernih dengan angin tipis yang ramah untuk sprint lurus.',
    },
    rival: {
      name: 'Si Putiang Beliung',
      title: 'Juara Bertahan Balai Panjang',
      stats: {
        launchPower: 7,
        wingAgility: 6,
        stamina: 6,
        windResist: 6,
      },
      turboEffect: 'speed',
    },
  });

  const EXTRA_NPC_TEMPLATES = Object.freeze([
    {
      name: 'Si Rimbo Harau',
      title: 'Penjelajah Ngalau',
      appearance: { primaryColor: '#065f46', accentColor: '#fbbf24' },
      stats: { launchPower: 6, wingAgility: 7, stamina: 6, windResist: 6 },
      turboEffect: 'lift',
    },
    {
      name: 'Si Aia Angek',
      title: 'Kilat Pematang Sawah',
      appearance: { primaryColor: '#991b1b', accentColor: '#f59e0b' },
      stats: { launchPower: 6, wingAgility: 6, stamina: 7, windResist: 6 },
      turboEffect: 'shield',
    },
  ]);

  function clamp(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, num));
  }

  function clampStat(value, fallback = 6) {
    return Math.round(clamp(value, 3, 10, fallback));
  }

  function normalizeStats(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    return {
      launchPower: clampStat(src.launchPower, 6),
      wingAgility: clampStat(src.wingAgility, 6),
      stamina: clampStat(src.stamina, 6),
      windResist: clampStat(src.windResist, 6),
    };
  }

  function normalizeTurboEffect(effect) {
    const lower = String(effect || '').trim().toLowerCase();
    return lower === 'shield' || lower === 'lift' ? lower : 'speed';
  }

  function normalizeWeather(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const condRaw = String(src.condition || 'cerah').trim().toLowerCase();
    const condition = ['cerah', 'berangin', 'gerimis', 'kabut'].includes(condRaw) ? condRaw : 'cerah';
    return {
      condition,
      label: typeof src.label === 'string' && src.label.trim() ? src.label.trim() : 'Cerah Pagi Lembah Harau',
      windStrength: clamp(src.windStrength, 1, 10, 3),
      description: typeof src.description === 'string' ? src.description : '',
    };
  }

  function createSeededRng(seedInput) {
    let state = (Number.isFinite(Number(seedInput)) ? Math.floor(Number(seedInput)) : 20261219) >>> 0;
    if (state === 0) state = 1337;
    return function nextRandom() {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  function resolveSiblingModule(browserKey, nodeRelPath) {
    if (globalScope && globalScope.PacuItiak && globalScope.PacuItiak[browserKey]) {
      return globalScope.PacuItiak[browserKey];
    }
    if (typeof require === 'function') {
      try {
        return require(nodeRelPath);
      } catch {
        return null;
      }
    }
    return null;
  }

  /**
   * Compute calibrated gameplay physics parameters from the 4 core duck stats and weather.
   * Enforces maxFlaps = stamina + 2 and maps launchPower, wingAgility, stamina, and windResist
   * onto distinct aerodynamic, launch, endurance, and weather-mitigation mechanics.
   */
  function computePhysicsProfile(rawStats, rawWeather) {
    const stats = normalizeStats(rawStats);
    const weather = normalizeWeather(rawWeather);
    const cond = WEATHER_PHYSICS[weather.condition] || WEATHER_PHYSICS.cerah;

    const scale = (stat) => (stat - 3) / 7;
    const lp = scale(stats.launchPower);
    const wa = scale(stats.wingAgility);
    const st = scale(stats.stamina);
    const wr = scale(stats.windResist);

    // Core rule: flap capacity is strictly stamina + 2
    const maxFlaps = stats.stamina + 2;

    // 1. launchPower: initial throw distance, starting altitude, launch velocity & momentum retention
    const baseSpeed = 27.0 + lp * 5.2 + wa * 2.2 + st * 1.0;
    const launchSpeed = 6.0 + lp * 14.0;
    const launchDistance = 7.0 + lp * 9.0;
    const launchLift = 170 + lp * 95;
    const launchVy = 55 + lp * 75;
    const launchDecayRate = 3.4 - lp * 1.1;

    // 2. wingAgility: flap vertical burst, horizontal speed burst, quick flap recovery & glide efficiency
    const flapImpulse = 128 + wa * 46;
    const flapBoostX = 2.5 + wa * 5.0;
    const flapCooldown = Number((0.24 - wa * 0.12).toFixed(3));
    const baseGravity = 96 - wa * 24;
    const glideDrag = 0.14 + wa * 0.44;
    const maxSinkSpeed = 165 - wa * 55;

    // 3. stamina: maxFlaps, Turbo duration & recharge, Padi recharge bonus & low-stamina fatigue drag
    const turboDuration = 1.8 + st * 1.6;
    const turboChargeRate = 8.5 + st * 9.5;
    const fatiguePenalty = 4.2 - st * 2.8;
    const padiBonusCharge = 24 + st * 12;

    // 4. windResist: reduces steady headwind, canyon gust turbulence & wet-feather rain weight
    const windMitigation = 1 - wr * 0.74;
    const windStability = Number((0.26 + wr * 0.74).toFixed(2));
    const windPenalty = Math.max(0.25, weather.windStrength * cond.headwindFactor * windMitigation);
    const windGustAmplitude = weather.windStrength * cond.gustFactor * 4.2 * windMitigation;
    const windGustSpeed = weather.windStrength * cond.gustFactor * 0.38 * windMitigation;
    const weatherGravityPenalty = cond.rainWeight * windMitigation;
    const gravity = baseGravity + weatherGravityPenalty;

    return {
      stats,
      weather,
      maxFlaps,
      baseSpeed,
      launchSpeed,
      launchDistance,
      launchLift,
      launchVy,
      launchDecayRate,
      flapImpulse,
      flapBoostX,
      flapCooldown,
      baseGravity,
      weatherGravityPenalty,
      gravity,
      glideDrag,
      maxSinkSpeed,
      turboDuration,
      turboChargeRate,
      fatiguePenalty,
      padiBonusCharge,
      windMitigation,
      windStability,
      windPenalty,
      windGustAmplitude,
      windGustSpeed,
    };
  }

  /** Classify the captured launch meter ratio [0, 1] into a quality tier. */
  function classifyLaunchQuality(ratio) {
    const r = clamp(ratio, 0, 1, 0.5);
    if (r >= CONSTANTS.SWEET_SPOT_MIN && r <= CONSTANTS.SWEET_SPOT_MAX) return 'perfect';
    if (r >= 0.6 || r > CONSTANTS.SWEET_SPOT_MAX) return 'great';
    if (r >= 0.35) return 'good';
    return 'weak';
  }

  /**
   * Core 60 FPS race state machine and physics simulator for Pacu Itiak Turbo.
   */
  class RaceEngine {
    constructor(options = {}) {
      this._options = options;
      this._onPhaseChange = typeof options.onPhaseChange === 'function' ? options.onPhaseChange : null;
      this._onRaceEnd = typeof options.onRaceEnd === 'function' ? options.onRaceEnd : null;
      this._onStateUpdate = typeof options.onStateUpdate === 'function' ? options.onStateUpdate : null;

      this._audio = this._resolveAudio(options.audio);
      this._renderer = this._resolveRenderer(options.renderer, options.canvas);

      this._rafId = null;
      this._lastFrameMs = null;
      this._running = false;
      this._paused = false;
      this._destroyed = false;

      this.raceDistance = Math.max(200, clamp(options.raceDistance, 200, 3000, CONSTANTS.RACE_DISTANCE));
      this._seed = options.seed ?? 20261219;

      this.reset(options.raceConfig || options.profile || DEFAULT_RACE_CONFIG, { silent: true });
      if (options.autoStart) {
        this.start();
      }
    }

    _resolveAudio(audioOption) {
      const noop = () => {};
      const fallback = {
        unlock: noop,
        playLaunchTick: noop,
        playThrow: noop,
        playRaceStart: noop,
        playFlap: noop,
        playPickup: noop,
        playTurbo: noop,
        playHit: noop,
        playShieldBlock: noop,
        playEliminated: noop,
        playFinish: noop,
        startBGM: noop,
        stopBGM: noop,
      };
      if (audioOption && typeof audioOption.playThrow === 'function') {
        return audioOption;
      }
      const audioMod = resolveSiblingModule('Audio', './audio.js');
      if (audioMod && typeof audioMod.createAudioEngine === 'function') {
        return audioMod.createAudioEngine();
      }
      return fallback;
    }

    _playAudio(method, ...args) {
      if (this._audio && typeof this._audio[method] === 'function') {
        this._audio[method](...args);
      }
    }

    _resolveRenderer(rendererOption, canvasOption) {
      if (rendererOption && typeof rendererOption.render === 'function') return rendererOption;
      if (!canvasOption) return null;
      const rendererMod = resolveSiblingModule('Renderer', './renderer.js');
      if (rendererMod && typeof rendererMod.RaceRenderer === 'function') {
        return new rendererMod.RaceRenderer(canvasOption);
      }
      return null;
    }

    setRenderer(rendererOrCanvas) {
      if (!rendererOrCanvas) return;
      if (typeof rendererOrCanvas.render === 'function') {
        this._renderer = rendererOrCanvas;
        return;
      }
      this._renderer = this._resolveRenderer(null, rendererOrCanvas);
    }

    /** Reset the race cleanly to the initial 'launching' phase. */
    reset(newConfig = null, opts = {}) {
      const prevPhase = this.phase || null;
      if (newConfig && typeof newConfig === 'object') {
        this._config = this._normalizeRaceConfig(newConfig);
      } else if (!this._config) {
        this._config = this._normalizeRaceConfig(DEFAULT_RACE_CONFIG);
      }

      this._playAudio('stopBGM');
      this._rng = createSeededRng(this._seed);
      this._raceEndedEmitted = false;
      this._finalTelemetry = null;
      this._paused = false;

      this.phase = PHASES.LAUNCHING;
      this.phaseHistory = [PHASES.LAUNCHING];
      this.animTime = 0;
      this.phaseTime = 0;
      this.raceTimeMs = 0;
      this.cameraX = 0;
      this.launchMeter = 0.5;
      this.launchPowerRatio = 0.5;
      this.launchQuality = 'good';
      this.throwProgress = 0;
      this.weather = { ...this._config.weather };

      this.racers = this.initRacers();
      this.obstacles = this._generateObstacles();
      this.pickups = this._generatePickups();
      this.particles = [];
      this.feedbackPopups = [];
      this.screenShakeTimer = 0;
      this.screenShakeIntensity = 0;
      this.standings = this._computeStandings();

      if (!opts.silent && prevPhase && prevPhase !== PHASES.LAUNCHING && this._onPhaseChange) {
        this._onPhaseChange(prevPhase, PHASES.LAUNCHING, this.getSnapshot());
      }
      return this.getSnapshot();
    }

    _normalizeRaceConfig(raw) {
      const src = raw && typeof raw === 'object' ? raw : {};
      const rivalSrc = src.rival && typeof src.rival === 'object' ? src.rival : {};
      const turboSrc = src.turboSkill && typeof src.turboSkill === 'object' ? src.turboSkill : {};
      const appSrc = src.appearance && typeof src.appearance === 'object' ? src.appearance : {};

      return {
        duckName: typeof src.duckName === 'string' && src.duckName.trim() ? src.duckName.trim() : DEFAULT_RACE_CONFIG.duckName,
        playerName:
          typeof src.playerName === 'string' && src.playerName.trim() ? src.playerName.trim() : DEFAULT_RACE_CONFIG.playerName,
        recipe: typeof src.recipe === 'string' && src.recipe.trim() ? src.recipe.trim() : DEFAULT_RACE_CONFIG.recipe,
        appearance: {
          primaryColor: appSrc.primaryColor || DEFAULT_RACE_CONFIG.appearance.primaryColor,
          accentColor: appSrc.accentColor || DEFAULT_RACE_CONFIG.appearance.accentColor,
          accessory: appSrc.accessory || DEFAULT_RACE_CONFIG.appearance.accessory,
        },
        stats: normalizeStats(src.stats),
        turboSkill: {
          name: turboSrc.name || DEFAULT_RACE_CONFIG.turboSkill.name,
          effect: normalizeTurboEffect(turboSrc.effect),
          description: turboSrc.description || DEFAULT_RACE_CONFIG.turboSkill.description,
        },
        weather: normalizeWeather(src.weather),
        rival: {
          name: rivalSrc.name || DEFAULT_RACE_CONFIG.rival.name,
          title: rivalSrc.title || DEFAULT_RACE_CONFIG.rival.title,
          stats: normalizeStats(rivalSrc.stats || src.stats),
          turboEffect: normalizeTurboEffect(rivalSrc.turboEffect),
        },
      };
    }

    /** Initialize all 4 ducks and their 4 pajoki on the start platform. */
    initRacers() {
      const cfg = this._config;
      const entries = [
        {
          slot: 0,
          id: 'player',
          isPlayer: true,
          isRival: false,
          pajokiLabel: 'PAJOKI KAMU',
          duckName: cfg.duckName,
          appearance: { ...cfg.appearance },
          stats: cfg.stats,
          turboName: cfg.turboSkill.name,
          turboEffect: cfg.turboSkill.effect,
        },
        {
          slot: 1,
          id: 'rival',
          isPlayer: false,
          isRival: true,
          pajokiLabel: 'PAJOKI RIVAL',
          duckName: cfg.rival.name,
          appearance: { primaryColor: '#1e3a8a', accentColor: '#ef4444' },
          stats: cfg.rival.stats,
          turboName: 'Jurus Rival',
          turboEffect: cfg.rival.turboEffect,
        },
        {
          slot: 2,
          id: 'npc-1',
          isPlayer: false,
          isRival: false,
          pajokiLabel: 'PAJOKI 3',
          duckName: EXTRA_NPC_TEMPLATES[0].name,
          appearance: { ...EXTRA_NPC_TEMPLATES[0].appearance },
          stats: EXTRA_NPC_TEMPLATES[0].stats,
          turboName: 'Angin Ngalau',
          turboEffect: EXTRA_NPC_TEMPLATES[0].turboEffect,
        },
        {
          slot: 3,
          id: 'npc-2',
          isPlayer: false,
          isRival: false,
          pajokiLabel: 'PAJOKI 4',
          duckName: EXTRA_NPC_TEMPLATES[1].name,
          appearance: { ...EXTRA_NPC_TEMPLATES[1].appearance },
          stats: EXTRA_NPC_TEMPLATES[1].stats,
          turboName: 'Benteng Sawah',
          turboEffect: EXTRA_NPC_TEMPLATES[1].turboEffect,
        },
      ];

      return entries.map((entry) => {
        const profile = computePhysicsProfile(entry.stats, this.weather);
        return {
          ...entry,
          profile,
          x: -2.2 + entry.slot * 0.7,
          altitude: 42,
          vx: 0,
          vy: 0,
          flapBoostVx: 0,
          launchBoostVx: 0,
          flapsRemaining: profile.maxFlaps,
          maxFlaps: profile.maxFlaps,
          flapsUsed: 0,
          turboCharge: 100,
          turboActive: false,
          turboTimer: 0,
          turboUsed: 0,
          stunTimer: 0,
          stunGraceTimer: 0,
          flapAnimTimer: 0,
          flapCooldownTimer: 0,
          updraftBoostTimer: 0,
          currentWindGust: 0,
          obstaclesHit: 0,
          obstaclesDeflected: 0,
          padiCollected: 0,
          updraftsUsed: 0,
          status: 'ready',
          rank: entry.slot + 1,
          finishTimeMs: null,
          aiCooldown: 0.4 + entry.slot * 0.15,
        };
      });
    }

    _generateObstacles() {
      const obstacles = [];
      for (let x = 95; x <= this.raceDistance - 45; x += 68) {
        const jitter = (this._rng() - 0.5) * 16;
        const idx = obstacles.length;
        const isKite = idx % 3 === 0 ? true : idx % 3 === 1 ? false : this._rng() > 0.45;
        const altitude = isKite ? 215 + Math.round(this._rng() * 110) : 72 + Math.round(this._rng() * 48);
        obstacles.push({
          id: `obs-${idx}`,
          type: isKite ? 'kite' : 'scarecrow',
          x: Math.round(x + jitter),
          altitude,
          topAltitude: isKite ? altitude + 28 : altitude + 26,
          hitHalfWidth: isKite ? 2.1 : 2.0,
          hitHalfHeight: isKite ? 28 : 34,
          deflected: false,
          triggeredBy: new Set(),
        });
      }
      return obstacles;
    }

    _generatePickups() {
      const pickups = [];
      const updraftThreshold = this.weather && this.weather.condition === 'kabut' ? 0.5 : 0.65;
      const obstacles = Array.isArray(this.obstacles) ? this.obstacles : [];
      const isNearObstacle = (px) => obstacles.some((obs) => Math.abs(obs.x - px) < 14);

      for (let x = 80; x <= this.raceDistance - 60; x += 72) {
        let px = Math.round(x + (this._rng() - 0.5) * 14);
        if (isNearObstacle(px)) {
          const nearObs = obstacles.find((obs) => Math.abs(obs.x - px) < 14);
          if (nearObs) {
            const candidateRight = Math.min(this.raceDistance - 45, nearObs.x + 18);
            const candidateLeft = Math.max(65, nearObs.x - 18);
            px = !isNearObstacle(candidateRight) ? candidateRight : candidateLeft;
          }
        }

        const isUpdraft = this._rng() > updraftThreshold;
        pickups.push({
          id: `pck-${pickups.length}`,
          type: isUpdraft ? 'updraft' : 'padi',
          x: px,
          altitude: isUpdraft ? 135 : 135 + Math.round(this._rng() * 155),
          baseAltitude: isUpdraft ? 25 : undefined,
          topAltitude: isUpdraft ? 245 : undefined,
          collected: false,
          usedByPlayer: false,
          triggeredBy: new Set(),
        });
      }
      return pickups;
    }

    /** Validate and apply a phase transition according to VALID_TRANSITIONS. */
    setPhase(nextPhase, meta = {}) {
      const allowed = VALID_TRANSITIONS[this.phase] || [];
      if (!allowed.includes(nextPhase)) {
        return false;
      }

      const prevPhase = this.phase;
      this.phase = nextPhase;
      this.phaseTime = 0;
      this.phaseHistory.push(nextPhase);

      if (meta && typeof meta.launchQuality === 'string') {
        this.launchQuality = meta.launchQuality;
      }
      if (meta && Number.isFinite(meta.launchPowerRatio)) {
        this.launchPowerRatio = clamp(meta.launchPowerRatio, 0, 1, 0.5);
      }

      if (this._onPhaseChange) {
        this._onPhaseChange(prevPhase, nextPhase, this.getSnapshot());
      }
      return true;
    }

    /** Capture the launch meter during 'launching' and begin the 'throwing' animation. */
    triggerLaunch() {
      if (this.phase !== PHASES.LAUNCHING) {
        return { ok: false, reason: 'invalid_phase', phase: this.phase };
      }

      const ratio = clamp(this.launchMeter, 0, 1, 0.5);
      const quality = classifyLaunchQuality(ratio);
      this.throwProgress = 0;
      this._playAudio('unlock');
      this._playAudio('playThrow', quality);

      const changed = this.setPhase(PHASES.THROWING, {
        launchQuality: quality,
        launchPowerRatio: ratio,
      });

      return { ok: changed, quality, ratio, phase: this.phase };
    }

    /** Perform one wing flap during 'racing' if not stunned and flaps remain. */
    flap() {
      if (this.phase !== PHASES.RACING) {
        return { ok: false, reason: this.phase, phase: this.phase };
      }
      const player = this.getPlayer();
      if (!player || player.status !== 'racing') {
        return { ok: false, reason: 'not_racing', phase: this.phase };
      }
      if (player.stunTimer > 0) {
        return { ok: false, reason: 'stunned', stunTimer: player.stunTimer };
      }
      if (player.flapCooldownTimer > 0) {
        return { ok: false, reason: 'cooldown', cooldown: player.flapCooldownTimer };
      }
      const freeLiftFlap = player.turboActive && player.turboEffect === 'lift';
      if (player.flapsRemaining <= 0 && !freeLiftFlap) {
        return { ok: false, reason: 'no_stamina', flapsRemaining: 0 };
      }

      this._applyFlapToRacer(player);
      this._playAudio('playFlap', player.flapsRemaining, player.maxFlaps);

      return {
        ok: true,
        flapsRemaining: player.flapsRemaining,
        maxFlaps: player.maxFlaps,
      };
    }

    /** Activate the duck's AI-crafted Turbo skill during 'racing'. */
    activateTurbo() {
      if (this.phase !== PHASES.RACING) {
        return { ok: false, reason: this.phase, phase: this.phase };
      }
      const player = this.getPlayer();
      if (!player || player.status !== 'racing') {
        return { ok: false, reason: 'not_racing', phase: this.phase };
      }
      if (player.stunTimer > 0) {
        return { ok: false, reason: 'stunned', stunTimer: player.stunTimer };
      }
      if (player.turboActive) {
        return { ok: false, reason: 'already_active' };
      }
      if (player.turboCharge < 100) {
        return { ok: false, reason: 'charging', turboCharge: player.turboCharge };
      }

      this._activateTurboForRacer(player);
      this._playAudio('playTurbo', player.turboEffect);
      return { ok: true, effect: player.turboEffect, turboUsed: player.turboUsed };
    }

    /** Convenience input router for Space/Click/Touch primary button. */
    handlePrimaryInput() {
      if (this.phase === PHASES.LAUNCHING) return this.triggerLaunch();
      if (this.phase === PHASES.RACING) return this.flap();
      return { ok: false, reason: this.phase, phase: this.phase };
    }

    _applyFlapToRacer(racer) {
      if (!(racer.turboActive && racer.turboEffect === 'lift')) {
        racer.flapsRemaining = Math.max(0, racer.flapsRemaining - 1);
      }
      racer.flapsUsed += 1;
      racer.vy = Math.max(racer.vy * 0.35 + racer.profile.flapImpulse, racer.profile.flapImpulse * 0.9);
      racer.flapBoostVx = Math.min(16, racer.flapBoostVx + racer.profile.flapBoostX);
      racer.flapAnimTimer = 0.28;
      racer.flapCooldownTimer = racer.profile.flapCooldown;
      this._spawnParticles(racer.x - 0.8, racer.altitude - 4, 4, '#fef3c7', 3.5, 0.42);
    }

    _activateTurboForRacer(racer) {
      racer.turboActive = true;
      racer.turboTimer = racer.profile.turboDuration;
      racer.turboCharge = 0;
      racer.turboUsed += 1;

      if (racer.turboEffect === 'speed') {
        racer.flapBoostVx = Math.min(16, racer.flapBoostVx + 6.5);
        this._spawnParticles(racer.x - 1, racer.altitude, 12, '#ef4444', 5, 0.58);
        if (racer.isPlayer) {
          this._spawnFeedback('TURBO KILAT!', racer.x, racer.altitude + 28, '#f97316');
        }
      } else if (racer.turboEffect === 'shield') {
        this._spawnParticles(racer.x, racer.altitude, 12, '#fde047', 4.8, 0.6);
        if (racer.isPlayer) {
          this._spawnFeedback('TAMENG MARAWA!', racer.x, racer.altitude + 28, '#fde047');
        }
      } else if (racer.turboEffect === 'lift') {
        racer.vy = Math.max(racer.vy, 185);
        racer.flapsRemaining = Math.min(racer.maxFlaps, racer.flapsRemaining + 1);
        this._spawnParticles(racer.x, racer.altitude - 6, 12, '#38bdf8', 4.6, 0.6);
        if (racer.isPlayer) {
          this._spawnFeedback('SAYAP TERBANG! +1 KEPAK', racer.x, racer.altitude + 28, '#38bdf8');
        }
      }
    }

    _spawnFeedback(text, x, altitude, color = '#fde047') {
      this.feedbackPopups.push({
        text: String(text || ''),
        x,
        altitude,
        color,
        life: 0.95,
        maxLife: 0.95,
      });
      if (this.feedbackPopups.length > 16) {
        this.feedbackPopups.splice(0, this.feedbackPopups.length - 16);
      }
    }

    _triggerScreenShake(duration, intensity) {
      this.screenShakeTimer = Math.max(this.screenShakeTimer, duration);
      this.screenShakeIntensity = Math.max(this.screenShakeIntensity, intensity);
    }

    _spawnParticles(x, altitude, count, color, size, life) {
      for (let i = 0; i < count; i += 1) {
        this.particles.push({
          x: x + (this._rng() - 0.5) * 2.4,
          altitude: Math.max(2, altitude + (this._rng() - 0.5) * 22),
          vx: (this._rng() - 0.5) * 9,
          vy: (this._rng() - 0.2) * 55,
          color,
          size,
          life,
          maxLife: life,
          screenSpace: false,
        });
      }
      if (this.particles.length > 140) {
        this.particles.splice(0, this.particles.length - 140);
      }
    }

    /** Advance simulation by rawDt seconds (clamped to MAX_DT). */
    step(rawDt) {
      const dt = Math.min(Math.max(0, Number(rawDt) || 0), CONSTANTS.MAX_DT);
      if (dt <= 0 || this._paused || this._destroyed) {
        return this.getSnapshot();
      }

      this.animTime += dt;
      this.phaseTime += dt;
      this.screenShakeTimer = Math.max(0, this.screenShakeTimer - dt);
      if (this.screenShakeTimer <= 0) {
        this.screenShakeIntensity = 0;
      }
      this._updateParticles(dt);
      this._updateFeedbackPopups(dt);

      if (this.phase === PHASES.LAUNCHING) {
        this._stepLaunching();
      } else if (this.phase === PHASES.THROWING) {
        this._stepThrowing(dt);
      } else if (this.phase === PHASES.RACING) {
        this._stepRacing(dt);
      } else {
        this._stepPostRace(dt);
      }

      if (this._onStateUpdate) {
        this._onStateUpdate(this.getSnapshot());
      }
      return this.getSnapshot();
    }

    update(rawDt) {
      return this.step(rawDt);
    }

    _updateParticles(dt) {
      for (let i = this.particles.length - 1; i >= 0; i -= 1) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.altitude = Math.max(0, p.altitude + p.vy * dt);
        p.vy -= 90 * dt;
      }
    }

    _updateFeedbackPopups(dt) {
      for (let i = this.feedbackPopups.length - 1; i >= 0; i -= 1) {
        const pop = this.feedbackPopups[i];
        pop.life -= dt;
        if (pop.life <= 0) {
          this.feedbackPopups.splice(i, 1);
          continue;
        }
        pop.altitude += 26 * dt;
      }
    }

    _stepLaunching() {
      const period = 1.35;
      const cycle = (this.phaseTime % period) / period;
      this.launchMeter = cycle < 0.5 ? cycle * 2 : 2 - cycle * 2;
      this.cameraX = 0;
    }

    _stepThrowing() {
      const progress = clamp(this.phaseTime / CONSTANTS.THROW_DURATION, 0, 1, 0);
      this.throwProgress = progress;

      const mult = LAUNCH_MULTIPLIERS[this.launchQuality] || LAUNCH_MULTIPLIERS.good;
      const release = CONSTANTS.THROW_RELEASE_RATIO;

      for (const racer of this.racers) {
        if (progress < release) {
          racer.x = -2.2 + racer.slot * 0.7;
          racer.altitude = 42;
        } else {
          const arcT = (progress - release) / (1 - release);
          const eased = 1 - Math.pow(1 - arcT, 2);
          const rawTargetAlt = racer.isPlayer
            ? racer.profile.launchLift + mult.liftBonus
            : racer.profile.launchLift + (racer.isRival ? 14 : 4);
          const targetAlt = clamp(rawTargetAlt, 80, CONSTANTS.MAX_ALTITUDE, CONSTANTS.START_ALTITUDE);
          const targetX = racer.isPlayer
            ? racer.profile.launchDistance * mult.distMult
            : racer.profile.launchDistance * (racer.isRival ? 1.02 : 0.92);
          racer.x = targetX * eased;
          racer.altitude = 42 + (targetAlt - 42) * eased;
        }
      }

      const player = this.getPlayer();
      if (player && progress >= release) {
        this.cameraX = Math.max(0, player.x - 10);
      }

      if (this.phaseTime >= CONSTANTS.THROW_DURATION) {
        this._beginRacingFromThrow();
      }
    }

    _beginRacingFromThrow() {
      const mult = LAUNCH_MULTIPLIERS[this.launchQuality] || LAUNCH_MULTIPLIERS.good;

      for (const racer of this.racers) {
        racer.status = 'racing';
        if (racer.isPlayer) {
          racer.launchBoostVx = racer.profile.launchSpeed * mult.speedMult;
          racer.vy = racer.profile.launchVy * mult.vyMult;
        } else {
          const npcFactor = racer.isRival ? 0.95 : 0.85;
          racer.launchBoostVx = racer.profile.launchSpeed * npcFactor;
          racer.vy = racer.profile.launchVy * npcFactor;
        }
        racer.vx = racer.profile.baseSpeed + racer.launchBoostVx;
      }

      this.setPhase(PHASES.RACING);
      this._playAudio('playRaceStart');
      this._playAudio('startBGM');
    }

    _stepRacing(dt) {
      const prevRaceTimeMs = this.raceTimeMs;
      this.raceTimeMs += dt * 1000;

      for (const racer of this.racers) {
        if (racer.status !== 'racing') continue;

        if (!racer.isPlayer) {
          this._runAiDecision(racer, dt);
        }

        this._advanceRacerPhysics(racer, dt, prevRaceTimeMs);
        if (racer.isPlayer && racer.status === 'eliminated') {
          this._handlePlayerEliminated(racer);
          return;
        }
      }

      this.standings = this._computeStandings();
      const player = this.getPlayer();
      if (player) {
        this.cameraX = clamp(player.x - 16, 0, Math.max(0, this.raceDistance - 40), 0);
        if (player.status === 'finished') {
          this._handlePlayerFinished(player);
        }
      }
    }

    _stepPostRace(dt) {
      for (const racer of this.racers) {
        if (racer.status !== 'racing') continue;
        if (!racer.isPlayer) {
          this._runAiDecision(racer, dt);
        }
        this._advanceRacerPhysics(racer, dt, this.raceTimeMs);
      }
      this.standings = this._computeStandings();
    }

    _runAiDecision(racer, dt) {
      racer.aiCooldown = Math.max(0, racer.aiCooldown - dt);
      if (racer.stunTimer > 0) return;

      const upcomingObs = this.obstacles.find(
        (obs) => obs.x > racer.x && obs.x - racer.x < 24 && Math.abs(obs.altitude - racer.altitude) < 38
      );
      const targetAlt = racer.isRival ? 185 : 165;
      const lowAlt = (racer.altitude < targetAlt && racer.vy < 45) || racer.altitude < 110;
      const shouldDodge = Boolean(upcomingObs && upcomingObs.altitude < racer.altitude + 24 && racer.altitude < 300);

      if ((lowAlt || shouldDodge) && racer.flapsRemaining > 0 && racer.flapCooldownTimer <= 0 && racer.aiCooldown <= 0) {
        this._applyFlapToRacer(racer);
        racer.aiCooldown = Math.max(racer.profile.flapCooldown, racer.isRival ? 0.45 : 0.6);
      }

      if (!racer.turboActive && racer.turboCharge >= 100 && racer.x > this.raceDistance * 0.35) {
        this._activateTurboForRacer(racer);
      }
    }

    _advanceRacerPhysics(racer, dt, prevRaceTimeMs) {
      racer.stunTimer = Math.max(0, racer.stunTimer - dt);
      racer.stunGraceTimer = Math.max(0, racer.stunGraceTimer - dt);
      racer.flapAnimTimer = Math.max(0, racer.flapAnimTimer - dt);
      racer.flapCooldownTimer = Math.max(0, racer.flapCooldownTimer - dt);
      racer.updraftBoostTimer = Math.max(0, racer.updraftBoostTimer - dt);

      if (racer.turboActive) {
        racer.turboTimer -= dt;
        if (racer.turboTimer <= 0) {
          racer.turboActive = false;
          racer.turboTimer = 0;
        } else if (racer.isPlayer && Math.floor(this.animTime * 30) !== Math.floor((this.animTime - dt) * 30)) {
          const trailColor =
            racer.turboEffect === 'shield' ? '#fde047' : racer.turboEffect === 'lift' ? '#38bdf8' : '#f97316';
          this._spawnParticles(racer.x - 1.2, racer.altitude, 1, trailColor, 3.6, 0.35);
        }
      } else {
        racer.turboCharge = Math.min(100, racer.turboCharge + racer.profile.turboChargeRate * dt);
      }

      racer.launchBoostVx = Math.max(0, racer.launchBoostVx - racer.profile.launchDecayRate * dt);
      racer.flapBoostVx = Math.max(0, racer.flapBoostVx - 5.2 * dt);

      // Deterministic canyon wind gust modulated by windResist and Turbo
      const gustWave = Math.sin(this.animTime * 2.3 + racer.x * 0.045 + racer.slot * 0.9);
      let effectiveWindPenalty = racer.profile.windPenalty;
      let gustDragX = Math.max(0, gustWave) * racer.profile.windGustSpeed;
      let gustForceY = Math.cos(this.animTime * 2.9 + racer.x * 0.03) * racer.profile.windGustAmplitude;
      if (racer.turboActive && racer.turboEffect === 'shield') {
        gustDragX = 0;
        gustForceY = 0;
      } else if (racer.turboActive && racer.turboEffect === 'speed') {
        effectiveWindPenalty *= 0.5;
        gustDragX *= 0.5;
      }
      racer.currentWindGust = gustDragX;

      const fatigue = racer.flapsRemaining <= 0 && !racer.turboActive ? racer.profile.fatiguePenalty : 0;

      let speed =
        racer.profile.baseSpeed +
        racer.launchBoostVx +
        racer.flapBoostVx -
        effectiveWindPenalty -
        gustDragX -
        fatigue;
      if (racer.turboActive) {
        const mult = racer.turboEffect === 'speed' ? 1.42 : racer.turboEffect === 'lift' ? 1.16 : 1.12;
        speed *= mult;
      }
      if (racer.stunTimer > 0) {
        speed *= 0.28;
      }
      racer.vx = Math.max(6, speed);

      let gravity = racer.profile.gravity;
      let liftAccel = 0;
      if (racer.turboActive && racer.turboEffect === 'lift') {
        gravity *= 0.32;
        liftAccel += 65;
      }
      if (racer.updraftBoostTimer > 0) {
        gravity *= 0.5;
        liftAccel += 38;
      }
      let nextVy = racer.vy - gravity * dt + liftAccel * dt + gustForceY * dt;
      if (nextVy < 0) {
        nextVy += -nextVy * racer.profile.glideDrag * dt;
      }
      racer.vy = clamp(nextVy, -racer.profile.maxSinkSpeed, 340, 0);

      const prevX = racer.x;
      racer.x += racer.vx * dt;
      racer.altitude += racer.vy * dt;

      if (racer.altitude > CONSTANTS.MAX_ALTITUDE) {
        racer.altitude = CONSTANTS.MAX_ALTITUDE;
        racer.vy = Math.min(0, racer.vy);
      }

      this._checkPickupsForRacer(racer, prevX);
      this._checkObstaclesForRacer(racer, prevX);

      if (racer.altitude <= 0) {
        racer.altitude = 0;
        racer.vy = 0;
        racer.vx = 0;
        racer.stunTimer = 0;
        racer.turboActive = false;
        racer.turboTimer = 0;
        racer.updraftBoostTimer = 0;
        racer.status = 'eliminated';
        racer.rank = 4;
        this._spawnParticles(racer.x, 6, 14, '#78716c', 5, 0.7);
        if (racer.isPlayer) {
          this._triggerScreenShake(0.4, 9);
          this._spawnFeedback('JATUH KE SAWAH!', racer.x, 42, '#ef4444');
        }
        return;
      }

      if (racer.x >= this.raceDistance) {
        const over = racer.x - this.raceDistance;
        const stepDist = Math.max(0.0001, racer.x - prevX);
        const frac = 1 - clamp(over / stepDist, 0, 1, 0);
        const exactTimeMs = Math.round(prevRaceTimeMs + (this.raceTimeMs - prevRaceTimeMs) * frac);
        racer.x = this.raceDistance;
        racer.status = 'finished';
        racer.finishTimeMs = Math.max(1, exactTimeMs);
      }
    }

    _checkPickupsForRacer(racer, prevX = racer.x) {
      const segMin = Math.min(prevX, racer.x);
      const segMax = Math.max(prevX, racer.x);

      for (const item of this.pickups) {
        if (!item || item.collected) continue;
        if (!item.triggeredBy) item.triggeredBy = new Set();
        if (item.triggeredBy.has(racer.id)) continue;

        const halfW = item.type === 'updraft' ? 3.0 : 2.6;
        const hitX = item.x >= segMin - halfW && item.x <= segMax + halfW;
        if (!hitX) continue;

        let hitY = false;
        if (item.type === 'updraft') {
          const baseAlt = Number.isFinite(item.baseAltitude) ? item.baseAltitude : item.altitude - 70;
          const topAlt = Number.isFinite(item.topAltitude) ? item.topAltitude : item.altitude + 70;
          hitY = racer.altitude >= baseAlt && racer.altitude <= topAlt;
        } else {
          hitY = Math.abs(racer.altitude - item.altitude) <= 40;
        }

        if (!hitY) continue;

        item.triggeredBy.add(racer.id);
        if (item.type === 'updraft') {
          racer.vy = Math.max(racer.vy + 145, 195);
          racer.updraftBoostTimer = 0.55;
          racer.flapsRemaining = Math.min(racer.maxFlaps, racer.flapsRemaining + 1);
          racer.turboCharge = Math.min(100, racer.turboCharge + 10);
          racer.updraftsUsed += 1;
          if (racer.isPlayer) {
            item.usedByPlayer = true;
            this._playAudio('playPickup', 'updraft');
            this._spawnParticles(item.x, racer.altitude, 8, '#bae6fd', 4, 0.5);
            this._spawnFeedback('UPDRAFT! +1 KEPAK', item.x, racer.altitude + 28, '#38bdf8');
          }
        } else {
          racer.flapsRemaining = Math.min(racer.maxFlaps, racer.flapsRemaining + 2);
          racer.turboCharge = Math.min(100, racer.turboCharge + racer.profile.padiBonusCharge);
          racer.flapBoostVx = Math.min(16, racer.flapBoostVx + 2.2);
          racer.padiCollected += 1;
          if (racer.isPlayer) {
            item.collected = true;
            this._playAudio('playPickup', 'padi');
            this._spawnParticles(item.x, item.altitude, 10, '#facc15', 4.2, 0.55);
            this._spawnFeedback('+2 KEPAK • PADI EMAS', item.x, item.altitude + 24, '#facc15');
          }
        }
      }
    }

    _checkObstaclesForRacer(racer, prevX = racer.x) {
      if (racer.stunTimer > 0 || racer.stunGraceTimer > 0) return;

      const segMin = Math.min(prevX, racer.x);
      const segMax = Math.max(prevX, racer.x);

      for (const obs of this.obstacles) {
        if (!obs || obs.deflected) continue;
        if (!obs.triggeredBy) obs.triggeredBy = new Set();
        if (obs.triggeredBy.has(racer.id)) continue;

        const halfW = Number.isFinite(obs.hitHalfWidth) ? obs.hitHalfWidth : 2.0;
        const hitX = obs.x >= segMin - halfW && obs.x <= segMax + halfW;
        if (!hitX) continue;

        let hitY = false;
        if (obs.type === 'scarecrow') {
          const topAlt = Number.isFinite(obs.topAltitude) ? obs.topAltitude : obs.altitude + (obs.hitHalfHeight || 30);
          hitY = racer.altitude <= topAlt;
        } else {
          const halfH = Number.isFinite(obs.hitHalfHeight) ? obs.hitHalfHeight : 28;
          hitY = Math.abs(racer.altitude - obs.altitude) <= halfH;
        }

        if (!hitY) continue;

        obs.triggeredBy.add(racer.id);
        if (racer.turboActive && racer.turboEffect === 'shield') {
          obs.deflected = true;
          racer.obstaclesDeflected += 1;
          racer.flapBoostVx = Math.min(16, racer.flapBoostVx + 3.5);
          racer.vx = Math.min(60, racer.vx + 3.5);
          this._spawnParticles(racer.x, racer.altitude, 12, '#fde047', 4.5, 0.55);
          if (racer.isPlayer) {
            this._playAudio('playShieldBlock');
            this._spawnFeedback('TAMENG MENEPIS!', racer.x, racer.altitude + 28, '#fde047');
          }
          return;
        }

        racer.stunTimer = CONSTANTS.STUN_DURATION;
        racer.stunGraceTimer = CONSTANTS.STUN_DURATION + CONSTANTS.STUN_GRACE_DURATION;
        racer.obstaclesHit += 1;
        racer.flapBoostVx = 0;
        racer.vx = Math.max(6, racer.vx * 0.28);
        racer.vy = Math.min(racer.vy, -35);
        this._spawnParticles(racer.x, racer.altitude + 14, 10, '#ef4444', 4.2, 0.65);
        if (racer.isPlayer) {
          this._playAudio('playHit');
          this._triggerScreenShake(0.32, 7);
          this._spawnFeedback('STUN 1.0s!', racer.x, racer.altitude + 30, '#ef4444');
        }
        return;
      }
    }

    _handlePlayerEliminated(player) {
      this.standings = this._computeStandings();
      player.rank = 4;
      this._playAudio('stopBGM');
      this._playAudio('playEliminated');
      this.setPhase(PHASES.ELIMINATED);
      this._emitRaceEndOnce();
    }

    _handlePlayerFinished(player) {
      this.raceTimeMs = player.finishTimeMs || this.raceTimeMs;
      this._playAudio('stopBGM');
      this._playAudio('playFinish', player.rank);
      this._spawnParticles(player.x, player.altitude + 20, 24, '#eab308', 5, 1.1);
      this._spawnParticles(player.x, player.altitude + 20, 18, '#dc2626', 5, 1.1);
      this.setPhase(PHASES.FINISHED);
      this._emitRaceEndOnce();
    }

    _emitRaceEndOnce() {
      if (this._raceEndedEmitted) return;
      this._raceEndedEmitted = true;
      const snapshot = this._computeTelemetrySnapshot();
      this._finalTelemetry = snapshot;
      if (this._onRaceEnd) {
        this._onRaceEnd(this.buildTelemetry());
      }
    }

    _computeStandings() {
      const sorted = [...this.racers].sort((a, b) => {
        if (a.status === 'eliminated' && b.status !== 'eliminated') return 1;
        if (b.status === 'eliminated' && a.status !== 'eliminated') return -1;
        if (a.status === 'finished' && b.status === 'finished') {
          return (a.finishTimeMs || Infinity) - (b.finishTimeMs || Infinity);
        }
        if (a.status === 'finished') return -1;
        if (b.status === 'finished') return 1;
        if (b.x !== a.x) return b.x - a.x;
        return a.slot - b.slot;
      });

      sorted.forEach((racer, idx) => {
        racer.rank = racer.status === 'eliminated' ? 4 : idx + 1;
      });

      return sorted.map((racer) => ({
        slot: racer.slot,
        id: racer.id,
        isPlayer: racer.isPlayer,
        isRival: racer.isRival,
        duckName: racer.duckName,
        rank: racer.rank,
        status: racer.status,
        distance: Math.round(racer.x),
        finishTimeMs: racer.finishTimeMs,
      }));
    }

    getPlayer() {
      return this.racers.find((r) => r.isPlayer) || this.racers[0] || null;
    }

    getState() {
      return {
        phase: this.phase,
        phaseHistory: [...this.phaseHistory],
        animTime: this.animTime,
        phaseTime: this.phaseTime,
        raceTimeMs: Math.round(this.raceTimeMs),
        raceDistance: this.raceDistance,
        cameraX: this.cameraX,
        launchMeter: this.launchMeter,
        launchPowerRatio: this.launchPowerRatio,
        launchQuality: this.launchQuality,
        throwProgress: this.throwProgress,
        weather: this.weather,
        racers: this.racers,
        obstacles: this.obstacles,
        pickups: this.pickups,
        particles: this.particles,
        feedbackPopups: this.feedbackPopups,
        screenShakeTimer: this.screenShakeTimer,
        screenShakeIntensity: this.screenShakeIntensity,
        standings: this.standings,
      };
    }

    getSnapshot() {
      const player = this.getPlayer();
      return {
        phase: this.phase,
        phaseHistory: [...this.phaseHistory],
        raceTimeMs: Math.round(this.raceTimeMs),
        raceDistance: this.raceDistance,
        launchMeter: this.launchMeter,
        launchQuality: this.launchQuality,
        throwProgress: this.throwProgress,
        rank: player ? player.rank : 1,
        distance: player ? Math.round(player.x) : 0,
        altitude: player ? Math.round(player.altitude) : 0,
        flapsRemaining: player ? player.flapsRemaining : 0,
        maxFlaps: player ? player.maxFlaps : 0,
        turboCharge: player ? Math.round(player.turboCharge) : 0,
        turboActive: player ? player.turboActive : false,
        turboTimer: player ? Number(player.turboTimer.toFixed(2)) : 0,
        turboEffect: player ? player.turboEffect : 'speed',
        updraftActive: player ? player.updraftBoostTimer > 0 : false,
        stunTimer: player ? player.stunTimer : 0,
        obstaclesDeflected: player ? player.obstaclesDeflected : 0,
        speed: player ? Number(player.vx.toFixed(1)) : 0,
        flapCooldown: player ? Number(player.flapCooldownTimer.toFixed(2)) : 0,
        stats: player ? { ...player.stats } : null,
        status: player ? player.status : 'ready',
        standings: this.standings,
      };
    }

    /** Build end-of-race telemetry matching POST /api/komentator & /api/leaderboard contracts. */
    buildTelemetry() {
      if (this._finalTelemetry) {
        return {
          ...this._finalTelemetry,
          standings: this._finalTelemetry.standings.map((row) => ({ ...row })),
        };
      }
      return this._computeTelemetrySnapshot();
    }

    _computeTelemetrySnapshot() {
      const player = this.getPlayer();
      const rival = this.racers.find((r) => r.isRival);
      const isEliminated = this.phase === PHASES.ELIMINATED || (player && player.status === 'eliminated');
      const finalTimeMs = isEliminated
        ? Math.round(this.raceTimeMs)
        : Math.round((player && player.finishTimeMs) || this.raceTimeMs);

      return {
        duckName: player ? player.duckName : this._config.duckName,
        playerName: this._config.playerName,
        recipe: this._config.recipe,
        turboName: player ? player.turboName : this._config.turboSkill.name,
        status: isEliminated ? 'eliminated' : 'finished',
        eliminated: Boolean(isEliminated),
        rank: isEliminated ? 4 : player ? player.rank : 1,
        timeMs: finalTimeMs,
        timeSeconds: Number((finalTimeMs / 1000).toFixed(2)),
        distance: player ? Math.round(player.x) : 0,
        raceDistance: this.raceDistance,
        flapsUsed: player ? player.flapsUsed : 0,
        maxFlaps: player ? player.maxFlaps : 8,
        turboUsed: player ? player.turboUsed : 0,
        obstaclesHit: player ? player.obstaclesHit : 0,
        obstaclesDeflected: player ? player.obstaclesDeflected : 0,
        padiCollected: player ? player.padiCollected : 0,
        updraftsUsed: player ? player.updraftsUsed : 0,
        launchQuality: this.launchQuality,
        launchPowerRatio: Number(this.launchPowerRatio.toFixed(3)),
        weather: this.weather.label,
        rivalName: rival ? rival.duckName : this._config.rival.name,
        standings: this.standings.map((row) => ({ ...row })),
      };
    }

    render() {
      if (!this._renderer) return false;
      return this._renderer.render(this.getState());
    }

    start() {
      if (this._destroyed || this._running) return false;
      this._running = true;
      this._paused = false;
      this._lastFrameMs = null;

      if (typeof globalScope.requestAnimationFrame !== 'function') {
        return true;
      }

      const tick = (nowMs) => {
        if (!this._running || this._destroyed) return;
        const dt = this._lastFrameMs === null ? 1 / 60 : (nowMs - this._lastFrameMs) / 1000;
        this._lastFrameMs = nowMs;
        this.step(dt);
        this.render();
        this._rafId = globalScope.requestAnimationFrame(tick);
      };

      this._rafId = globalScope.requestAnimationFrame(tick);
      return true;
    }

    stop() {
      this._running = false;
      if (this._rafId !== null && typeof globalScope.cancelAnimationFrame === 'function') {
        globalScope.cancelAnimationFrame(this._rafId);
      }
      this._rafId = null;
      this._lastFrameMs = null;
    }

    pause() {
      this._paused = true;
    }

    resume() {
      this._paused = false;
      this._lastFrameMs = null;
    }

    destroy() {
      this.stop();
      this._destroyed = true;
      this._playAudio('stopBGM');
    }
  }

  return {
    PHASES,
    VALID_TRANSITIONS,
    CONSTANTS,
    computePhysicsProfile,
    classifyLaunchQuality,
    RaceEngine,
  };
});
