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

  const COURSE_METERS = 1000;
  const METERS_TO_PX = 14;
  const GROUND_Y = 635;
  const CEILING_Y = 68;
  const PLAYER_SCREEN_X = 250;

  const PHASES = Object.freeze({
    LAUNCHING: 'launching',
    THROWING: 'throwing',
    RACING: 'racing',
    FINISHED: 'finished',
    ELIMINATED: 'eliminated',
  });

  const CONSTANTS = Object.freeze({
    COURSE_METERS,
    RACE_DISTANCE: COURSE_METERS,
    METERS_TO_PX,
    GROUND_Y,
    CEILING_Y,
    PLAYER_SCREEN_X,
    THROW_DURATION: 0.26,
    STUN_DURATION: 1.0,
    INVULN_DURATION: 1.6,
    FLAP_COST: 10,
    TURBO_COST: 50,
    SWEET_CENTER: 0.54,
    MAX_DT: 0.05,
    MIN_DT: 0.001,
  });

  const DEFAULT_DUCK_BUILD = Object.freeze({
    duckName: 'Si Kumbang Harau',
    playerName: 'Pajoki Kamu',
    recipeText: 'Lado hijau Payakumbuh, jahe merah hangat, dan madu hutan Lembah Harau',
    primaryColor: '#1f2937',
    accentColor: '#eab308',
    launchPower: 7,
    wingAgility: 6,
    stamina: 6,
    windResist: 6,
    turboSkillName: 'Kilek Lado Payakumbuh',
    turboEffect: 'speed',
    weatherName: 'Cerah Pagi Lembah Harau',
    weatherCondition: 'cerah',
    weatherWind: 0.25,
    nemesisName: 'Si Putiang Beliung',
    nemesisColor: '#9333ea',
  });

  function clamp(value, min, max, fallback) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(min, Math.min(max, num));
  }

  /** Clamp each stat integer strictly to 1..10 (fallback 6). */
  function clampStat(val, fallback = 6) {
    const n = Math.round(Number(val));
    return Number.isFinite(n) ? Math.max(1, Math.min(10, n)) : fallback;
  }

  /** Normalize the 4 AI stat budgets to integers in 1..10 with total sum in [minTotal, maxTotal]. */
  function normalizeStatsBudget(rawStats, minTotal = 25, maxTotal = 27) {
    const src = rawStats && typeof rawStats === 'object' ? rawStats : {};
    const keys = ['launchPower', 'wingAgility', 'stamina', 'windResist'];
    const safeMin = Math.max(4, Math.min(40, Math.round(Number(minTotal) || 25)));
    const safeMax = Math.max(safeMin, Math.min(40, Math.round(Number(maxTotal) || 27)));
    const stats = {
      launchPower: clampStat(src.launchPower, 6),
      wingAgility: clampStat(src.wingAgility, 6),
      stamina: clampStat(src.stamina, 6),
      windResist: clampStat(src.windResist, 6),
    };

    let sum = keys.reduce((acc, k) => acc + stats[k], 0);
    let cursor = 0;

    while (sum < safeMin) {
      let bestKey = null;
      let bestVal = 11;
      for (let i = 0; i < keys.length; i += 1) {
        const k = keys[(cursor + i) % keys.length];
        if (stats[k] < bestVal && stats[k] < 10) {
          bestVal = stats[k];
          bestKey = k;
        }
      }
      if (!bestKey) break;
      stats[bestKey] += 1;
      sum += 1;
      cursor = (cursor + 1) % keys.length;
    }

    while (sum > safeMax) {
      let bestKey = null;
      let bestVal = 0;
      for (let i = 0; i < keys.length; i += 1) {
        const k = keys[(cursor + i) % keys.length];
        if (stats[k] > bestVal && stats[k] > 1) {
          bestVal = stats[k];
          bestKey = k;
        }
      }
      if (!bestKey) break;
      stats[bestKey] -= 1;
      sum -= 1;
      cursor = (cursor + 1) % keys.length;
    }

    return stats;
  }

  function normalizeTurboEffect(effect) {
    const lower = String(effect || '').trim().toLowerCase();
    return lower === 'shield' || lower === 'lift' ? lower : 'speed';
  }

  function createSeededRng(seedInput) {
    if (seedInput === undefined || seedInput === null) {
      return Math.random;
    }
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

  function fallbackGetThrowerHandPos(baseX, baseY, scale = 1, swing = -0.45) {
    const s = clamp(swing, -1, 1, -0.45);
    const shoulderX = baseX + (4 + s * 6) * scale;
    const shoulderY = baseY - 76 * scale;
    const armAngle = s <= 0 ? 2.35 + (s + 1) * (0.25 - 2.35) : 0.25 + s * (-0.78 - 0.25);
    const armLen = 48 * scale;
    return {
      x: shoulderX + Math.cos(armAngle) * armLen,
      y: shoulderY + Math.sin(armAngle) * armLen,
    };
  }

  function deriveWeatherWind(weatherObj, rawBuild) {
    if (rawBuild && Number.isFinite(Number(rawBuild.weatherWind))) {
      return clamp(Number(rawBuild.weatherWind), -1, 1, 0.25);
    }
    if (weatherObj && Number.isFinite(Number(weatherObj.weatherWind))) {
      return clamp(Number(weatherObj.weatherWind), -1, 1, 0.25);
    }
    const cond = String((weatherObj && weatherObj.condition) || '').trim().toLowerCase();
    const strength = clamp(weatherObj && weatherObj.windStrength, 1, 10, 3);
    if (cond === 'berangin') return clamp(-(0.35 + strength * 0.055), -1, 1, -0.65);
    if (cond === 'gerimis') return clamp(-(0.25 + strength * 0.035), -1, 1, -0.4);
    if (cond === 'kabut') return 0.1;
    if (cond === 'cerah') return 0.25;
    return 0.25;
  }

  /** Normalize flat skill duckBuild OR nested server/UI raceConfig into one unified build object. */
  function normalizeDuckBuild(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const statsSrc = src.stats && typeof src.stats === 'object' ? src.stats : src;
    const turboSrc = src.turboSkill && typeof src.turboSkill === 'object' ? src.turboSkill : {};
    const appSrc = src.appearance && typeof src.appearance === 'object' ? src.appearance : {};
    const weatherSrc = src.weather && typeof src.weather === 'object' ? src.weather : {};
    const rivalSrc = src.rival && typeof src.rival === 'object' ? src.rival : {};

    const weatherCond = String(src.weatherCondition || weatherSrc.condition || 'cerah').trim().toLowerCase();

    return {
      duckName:
        (typeof src.duckName === 'string' && src.duckName.trim()) || DEFAULT_DUCK_BUILD.duckName,
      playerName:
        (typeof src.playerName === 'string' && src.playerName.trim()) || DEFAULT_DUCK_BUILD.playerName,
      recipeText:
        (typeof src.recipeText === 'string' && src.recipeText.trim()) ||
        (typeof src.recipe === 'string' && src.recipe.trim()) ||
        DEFAULT_DUCK_BUILD.recipeText,
      primaryColor: appSrc.primaryColor || src.primaryColor || DEFAULT_DUCK_BUILD.primaryColor,
      accentColor: appSrc.accentColor || src.accentColor || DEFAULT_DUCK_BUILD.accentColor,
      launchPower: clampStat(statsSrc.launchPower ?? src.launchPower, DEFAULT_DUCK_BUILD.launchPower),
      wingAgility: clampStat(statsSrc.wingAgility ?? src.wingAgility, DEFAULT_DUCK_BUILD.wingAgility),
      stamina: clampStat(statsSrc.stamina ?? src.stamina, DEFAULT_DUCK_BUILD.stamina),
      windResist: clampStat(statsSrc.windResist ?? src.windResist, DEFAULT_DUCK_BUILD.windResist),
      turboSkillName:
        (typeof src.turboSkillName === 'string' && src.turboSkillName.trim()) ||
        (typeof turboSrc.name === 'string' && turboSrc.name.trim()) ||
        DEFAULT_DUCK_BUILD.turboSkillName,
      turboEffect: normalizeTurboEffect(src.turboEffect ?? turboSrc.effect),
      weatherName:
        (typeof src.weatherName === 'string' && src.weatherName.trim()) ||
        (typeof weatherSrc.label === 'string' && weatherSrc.label.trim()) ||
        DEFAULT_DUCK_BUILD.weatherName,
      weatherCondition: ['cerah', 'berangin', 'gerimis', 'kabut'].includes(weatherCond) ? weatherCond : 'cerah',
      weatherWind: deriveWeatherWind(weatherSrc, src),
      nemesisName:
        (typeof src.nemesisName === 'string' && src.nemesisName.trim()) ||
        (typeof rivalSrc.name === 'string' && rivalSrc.name.trim()) ||
        DEFAULT_DUCK_BUILD.nemesisName,
      nemesisColor:
        src.nemesisColor ||
        (rivalSrc.appearance && rivalSrc.appearance.accentColor) ||
        DEFAULT_DUCK_BUILD.nemesisColor,
      nemesisStats:
        src.nemesisStats && typeof src.nemesisStats === 'object'
          ? {
              launchPower: clampStat(src.nemesisStats.launchPower, 7),
              wingAgility: clampStat(src.nemesisStats.wingAgility, 7),
              stamina: clampStat(src.nemesisStats.stamina, 6),
              windResist: clampStat(src.nemesisStats.windResist, 7),
            }
          : rivalSrc.stats && typeof rivalSrc.stats === 'object'
            ? {
                launchPower: clampStat(rivalSrc.stats.launchPower, 7),
                wingAgility: clampStat(rivalSrc.stats.wingAgility, 7),
                stamina: clampStat(rivalSrc.stats.stamina, 6),
                windResist: clampStat(rivalSrc.stats.windResist, 7),
              }
            : null,
      nemesisTurboEffect: normalizeTurboEffect(src.nemesisTurboEffect ?? rivalSrc.turboEffect ?? 'speed'),
    };
  }

  /**
   * Balanced computePhysicsProfile(build) deriving gameplay curves from the 4 AI stats
   * so both player and rivals remain competitive while keeping stat identity clear.
   */
  function computePhysicsProfile(buildOrStats, optionalSecondArg) {
    const raw = buildOrStats && typeof buildOrStats === 'object' ? buildOrStats : {};
    const statsSrc = raw.stats && typeof raw.stats === 'object' ? raw.stats : raw;
    const turboSrc = raw.turboSkill && typeof raw.turboSkill === 'object' ? raw.turboSkill : {};
    const turboEffect = normalizeTurboEffect(
      raw.turboEffect ?? turboSrc.effect ?? (optionalSecondArg && optionalSecondArg.turboEffect)
    );

    const launchPower = clampStat(statsSrc.launchPower, 6);
    const wingAgility = clampStat(statsSrc.wingAgility, 6);
    const stamina = clampStat(statsSrc.stamina, 6);
    const windResist = clampStat(statsSrc.windResist, 6);

    const lpDeficit = Math.max(0, 3 - launchPower);
    const waDeficit = Math.max(0, 3 - wingAgility);
    const stDeficit = Math.max(0, 3 - stamina);
    const wrDeficit = Math.max(0, 3 - windResist);

    const baseCruise = Number((23.5 + wingAgility * 0.75 - waDeficit * 3.2).toFixed(2));
    const stormResistPct = Math.round(windResist * 10);

    return {
      // 1. LEMPARAN
      launchSpeedBase: Number((22 + launchPower * 1.6 - lpDeficit * 3.5).toFixed(2)),
      launchVyBase: 330 + launchPower * 22,
      launchMomentumSec: Number((0.95 + launchPower * 0.15).toFixed(2)),
      sweetHalfWidth: Number((0.065 + launchPower * 0.0065).toFixed(3)),
      perfectTurboBonus: Math.round(12 + launchPower * 1.8),
      turboDuration: Number(Math.max(0.85, 1.55 + launchPower * 0.11 - lpDeficit * 0.35).toFixed(2)),
      turboSpeedAdd: Number(Math.max(2.0, (turboEffect === 'speed' ? 7.2 : 5.0) + launchPower * 0.45 - lpDeficit * 2.4).toFixed(2)),
      chiliTurboGain: Math.round(18 + launchPower * 1.0),

      // 2. SAYAP
      baseCruise,
      liftBoost: 205 + wingAgility * 22,
      gravity: 675 - wingAgility * 23,
      accelRate: Number((1.9 + wingAgility * 0.25).toFixed(2)),

      // 3. STAMINA (1 -> 3 kepak, ..., 10 -> 12 kepak)
      maxFlaps: stamina + 2,
      maxStamina: (stamina + 2) * 10,
      flapCost: 10,
      regenRate: Number(Math.max(0.85, 1.9 + stamina * 0.28 - stDeficit * 0.4).toFixed(2)),
      padiRestore: Math.round(20 + stamina * 1.5 - stDeficit * 3),
      updraftStaminaRate: Number((14 + stamina * 0.9).toFixed(1)),

      // 4. ANGIN
      headwindFactor: Number((8.2 - windResist * 0.62 + wrDeficit * 1.2).toFixed(2)),
      windTurbulence: Math.max(0, 10 - windResist) * 12,
      tailwindFactor: Number((2.0 + windResist * 0.42).toFixed(2)),
      updraftLift: -(215 + windResist * 12),
      updraftSpeed: Number((2.8 + windResist * 0.55).toFixed(2)),
      stunSpeedKeep: Number((0.40 + windResist * 0.03).toFixed(3)),
      stormResistPct,

      // Compatibility aliases for UI & stats display
      stats: { launchPower, wingAgility, stamina, windResist },
      baseSpeed: baseCruise,
      windStability: Number((stormResistPct / 100).toFixed(2)),
    };
  }

  /**
   * Core RaceEngine implementing the exact pacu-itiak-physics formulas & 5-phase state machine
   * while remaining 100% compatible with main.js & server.js contracts.
   */
  class RaceEngine {
    constructor(canvasOrOptions, duckBuildArg, callbacksArg) {
      let opts = {};
      if (canvasOrOptions && typeof canvasOrOptions.getContext === 'function') {
        opts = {
          canvas: canvasOrOptions,
          duckBuild: duckBuildArg,
          callbacks: callbacksArg,
        };
      } else if (canvasOrOptions && typeof canvasOrOptions === 'object') {
        opts = canvasOrOptions;
      }

      this.canvas = opts.canvas || null;
      this.ctx = this.canvas && typeof this.canvas.getContext === 'function' ? this.canvas.getContext('2d') : null;
      this._renderer = this._resolveRenderer(opts.renderer, this.canvas);
      this._audio = this._resolveAudio(opts.audio);

      const cbObj = opts.callbacks && typeof opts.callbacks === 'object' ? opts.callbacks : {};
      this.cb = {
        onHudUpdate: typeof opts.onHudUpdate === 'function' ? opts.onHudUpdate : cbObj.onHudUpdate,
        onFinish: typeof opts.onFinish === 'function' ? opts.onFinish : cbObj.onFinish,
        onLaunchDone: typeof opts.onLaunchDone === 'function' ? opts.onLaunchDone : cbObj.onLaunchDone,
        onTicker: typeof opts.onTicker === 'function' ? opts.onTicker : cbObj.onTicker,
      };
      this._onPhaseChange = typeof opts.onPhaseChange === 'function' ? opts.onPhaseChange : null;
      this._onStateUpdate = typeof opts.onStateUpdate === 'function' ? opts.onStateUpdate : null;
      this._onRaceEnd = typeof opts.onRaceEnd === 'function' ? opts.onRaceEnd : null;

      this._seed = opts.seed !== undefined ? opts.seed : null;
      this.raceDistance = COURSE_METERS;
      this.rafId = null;
      this.lastTs = 0;
      this.paused = false;
      this.destroyed = false;
      this._finishCbTimer = null;
      this._raceEndedEmitted = false;
      this._finalTelemetry = null;

      const initialBuild = opts.duckBuild || opts.raceConfig || opts.profile || DEFAULT_DUCK_BUILD;
      this.duckBuild = normalizeDuckBuild(initialBuild);
      this.resetState({ silent: true });

      if (opts.autoStart) {
        this.start();
      }
    }

    _resolveAudio(audioOption) {
      if (audioOption && typeof audioOption.playFlap === 'function') return audioOption;
      return resolveSiblingModule('Audio', './audio.js');
    }

    _resolveRenderer(rendererOption, canvasOption) {
      if (rendererOption && (typeof rendererOption.render === 'function' || typeof rendererOption.drawRace === 'function')) {
        return rendererOption;
      }
      const mod = resolveSiblingModule('Renderer', './renderer.js');
      if (mod && typeof mod.drawRace === 'function') return mod;
      if (mod && typeof mod.RaceRenderer === 'function' && canvasOption) {
        return new mod.RaceRenderer(canvasOption);
      }
      return null;
    }

    _getHandPos(baseX, baseY, scale, swing) {
      const mod = resolveSiblingModule('Renderer', './renderer.js');
      if (mod && typeof mod.getThrowerHandPos === 'function') {
        return mod.getThrowerHandPos(baseX, baseY, scale, swing);
      }
      return fallbackGetThrowerHandPos(baseX, baseY, scale, swing);
    }

    _playAudio(method, ...args) {
      const target = this._audio || resolveSiblingModule('Audio', './audio.js');
      if (target && typeof target[method] === 'function') {
        target[method](...args);
      }
    }

    _clearFinishTimer() {
      if (this._finishCbTimer !== null) {
        clearTimeout(this._finishCbTimer);
        this._finishCbTimer = null;
      }
    }

    resetState(opts = {}) {
      const prevPhase = this.phase || null;
      this._clearFinishTimer();
      this._playAudio('stopBGM');

      const b = this.duckBuild;
      this.phys = computePhysicsProfile(b);
      this._rng = createSeededRng(this._seed);
      this._raceEndedEmitted = false;
      this._finalTelemetry = null;
      this.paused = false;

      this.time = 0;
      this.raceElapsed = 0;
      this.phase = PHASES.LAUNCHING;
      this.phaseHistory = [PHASES.LAUNCHING];
      this.launchMeter = 0.2;
      this.launchDir = 1;
      this.launchQuality = 'good';
      this.launchPowerRatio = 0.2;
      this.throwTimer = 0;
      this.launchBoostTimer = 0;
      this.pendingLaunch = null;
      this.emptyWarnCooldown = 0;
      this.earlyLaunchWarnCooldown = 0;
      this.eliminated = false;
      this.leftAtStart = false;
      this.shakeTime = 0;
      // Aba-aba "Ciek... duo... tigo... LAPEH!" pada start_lapeh.wav berbunyi "LAPEH!" tepat di ~3.35 detik
      this.startSignalTime = 3.35;
      this.startSignalFired = false;
      this.raceClockStarted = false;
      this.allRivalsFinishedTimer = 0;

      this.playerThrower = {
        baseX: 318,
        baseY: 604,
        scale: 1.06,
        shirtColor: '#1c1917',
        isPlayer: true,
        swing: -0.45,
        released: false,
      };

      const startHand = this._getHandPos(
        this.playerThrower.baseX,
        this.playerThrower.baseY,
        this.playerThrower.scale,
        this.playerThrower.swing
      );

      this.player = {
        distM: 0,
        screenX: startHand.x,
        y: startHand.y,
        vy: 0,
        speedMps: 0,
        flapPhase: 0,
        flapBurstTimer: 0,
        stamina: this.phys.maxStamina,
        maxStamina: this.phys.maxStamina,
        turbo: 0,
        turboTimer: 0,
        stunTimer: 0,
        invulnTimer: 0,
      };

      const playerTotal = b.launchPower + b.wingAgility + b.stamina + b.windResist;
      this._playerHasPoorBuild = playerTotal < 18;
      const biruBudget = clamp(playerTotal - 1, 24, 29, 25);
      const hijauBudget = clamp(playerTotal, 25, 29, 26);
      const nemesisBudget = clamp(playerTotal, 25, 30, 26);

      const biruStats = normalizeStatsBudget({ launchPower: 7, wingAgility: 7, stamina: 5, windResist: 6 }, biruBudget, biruBudget);
      const hijauStats = normalizeStatsBudget({ launchPower: 5, wingAgility: 6, stamina: 7, windResist: 8 }, hijauBudget, hijauBudget);
      const nemesisStats = normalizeStatsBudget(
        b.nemesisStats || { launchPower: 7, wingAgility: 7, stamina: 6, windResist: 7 },
        nemesisBudget,
        nemesisBudget
      );
      const nemesisTurbo = b.nemesisTurboEffect || 'speed';

      this.rivals = [
        {
          name: 'Si Biru',
          distM: 0,
          y: 310,
          screenX: 160,
          vy: 0,
          stats: biruStats,
          turboEffect: 'speed',
          phys: computePhysicsProfile({ ...biruStats, turboEffect: 'speed' }),
          speedMps: 0,
          paceFactor: 0.925,
          launchQualityMin: 0.90,
          launchQualityMax: 1.02,
          launchBoostTimer: 0,
          boostCooldown: 9.5,
          boostCooldownMin: 12.5,
          boostCooldownSpread: 3.0,
          boostTimer: 0,
          finishTimeMs: null,
          bodyColor: '#b08968',
          bandColor: '#0284c7',
          flapPhase: 0.4,
          phaseSeed: 1.1,
          isNemesis: false,
          thrower: { baseX: 162, baseY: 568, scale: 0.93, shirtColor: '#0369a1', swing: -0.4, released: false },
        },
        {
          name: 'Si Hijau',
          distM: 0,
          y: 375,
          screenX: 186,
          vy: 0,
          stats: hijauStats,
          turboEffect: 'lift',
          phys: computePhysicsProfile({ ...hijauStats, turboEffect: 'lift' }),
          speedMps: 0,
          paceFactor: 0.968,
          launchQualityMin: 0.93,
          launchQualityMax: 1.05,
          launchBoostTimer: 0,
          boostCooldown: 8.8,
          boostCooldownMin: 11.8,
          boostCooldownSpread: 3.0,
          boostTimer: 0,
          finishTimeMs: null,
          bodyColor: '#a98467',
          bandColor: '#16a34a',
          flapPhase: 1.7,
          phaseSeed: 2.3,
          isNemesis: false,
          thrower: { baseX: 238, baseY: 584, scale: 0.98, shirtColor: '#15803d', swing: -0.35, released: false },
        },
        {
          name: b.nemesisName || 'Si Es Teh Talua',
          distM: 0,
          y: 245,
          screenX: 136,
          vy: 0,
          stats: nemesisStats,
          turboEffect: nemesisTurbo,
          phys: computePhysicsProfile({ ...nemesisStats, turboEffect: nemesisTurbo }),
          speedMps: 0,
          paceFactor: 0.965,
          launchQualityMin: 0.98,
          launchQualityMax: 1.09,
          launchBoostTimer: 0,
          boostCooldown: 7.8,
          boostCooldownMin: 11.0,
          boostCooldownSpread: 2.8,
          boostTimer: 0,
          finishTimeMs: null,
          bodyColor: '#bc8a5f',
          bandColor: b.nemesisColor || '#9333ea',
          flapPhase: 2.9,
          phaseSeed: 3.7,
          isNemesis: true,
          thrower: { baseX: 88, baseY: 552, scale: 0.88, shirtColor: b.nemesisColor || '#7c3aed', swing: -0.5, released: false },
        },
      ];

      for (let idx = 0; idx < this.rivals.length; idx += 1) {
        const r = this.rivals[idx];
        r.speedMps = r.phys.baseCruise;
        r.launchDelay = r.isNemesis ? 0.0 : idx === 1 ? 0.09 : 0.18;
        r.throwing = false;
        r.throwTimer = 0;
        r.startSwing = r.thrower.swing;
        r.finishAnnounced = false;
        const rh = this._getHandPos(r.thrower.baseX, r.thrower.baseY, r.thrower.scale, r.thrower.swing);
        r.screenX = rh.x;
        r.y = rh.y;
      }

      this.entities = this.generateCourseEntities();
      this.popups = [];
      this.particles = [];
      this.gustTimer = 4;
      this.currentWind = b.weatherWind * 0.6;
      this.prevRank = 4;
      this.finalStretchSent = false;
      this.nemesisOvertaken = false;
      this.ambientCommentTimer = 1.6 + this._rng() * 1.0;
      this.lowAltShoutCooldown = 0;
      this.chiliShoutCount = 0;
      this.maxChiliShouts = this._rng() < 0.5 ? 1 : 2;
      this.chiliShoutCooldown = 0;
      this.padiShoutCooldown = 0;
      this.updraftShoutCooldown = 0;
      this.nearMissShoutCooldown = 0;
      this.overtakeShoutCooldown = 0;
      this.bonkShoutCooldown = 0;

      this.telemetry = {
        maxSpeedKmh: 0,
        flapsUsed: 0,
        chilisCollected: 0,
        padiCollected: 0,
        updraftsUsed: 0,
        nearMisses: 0,
        obstaclesHit: 0,
        obstaclesDeflected: 0,
        turboUsed: 0,
      };

      if (!opts.silent && prevPhase && prevPhase !== PHASES.LAUNCHING && this._onPhaseChange) {
        this._onPhaseChange(prevPhase, PHASES.LAUNCHING, this.getSnapshot());
      }
      return this.getSnapshot();
    }

    reset(newConfig = null, opts = {}) {
      if (newConfig && typeof newConfig === 'object') {
        this.duckBuild = normalizeDuckBuild(newConfig);
      }
      return this.resetState(opts);
    }

    generateCourseEntities() {
      const list = [];
      const rand = () => this._rng();

      // 1. Main stream: chili, padi, updraft, scarecrow, kite (m = 85..955)
      let m = 85;
      while (m < COURSE_METERS - 45) {
        const roll = rand();
        if (roll < 0.3) {
          list.push({ type: 'chili', m, y: 150 + rand() * 340, r: 25, collected: false });
        } else if (roll < 0.44) {
          list.push({ type: 'padi', m, y: 175 + rand() * 275, r: 28, collected: false });
        } else if (roll < 0.62) {
          list.push({ type: 'updraft', m, y: 360, w: 66, h: 250, usedCooldown: 0 });
        } else if (roll < 0.81) {
          list.push({ type: 'scarecrow', m, y: GROUND_Y - 72, hw: 24, hh: 58, nearChecked: false, hitChecked: false });
        } else {
          list.push({ type: 'kite', m, y: 135 + rand() * 195, hw: 22, hh: 28, nearChecked: false, hitChecked: false });
        }
        m += 38 + rand() * 18;
      }

      // 2. Guaranteed Golden Padi track every 65-85m (m = 65..945) avoiding obstacle overlap
      const obstacles = list.filter((it) => it.type === 'scarecrow' || it.type === 'kite');
      let pm = 65;
      while (pm < COURSE_METERS - 55) {
        let py = 200 + rand() * 230;
        const clash = obstacles.find((obs) => Math.abs(obs.m - pm) < 14 && Math.abs(obs.y - py) < 70);
        if (clash) {
          py = clash.y < 280 ? 390 : 175;
        }
        list.push({ type: 'padi', m: pm, y: py, r: 28, collected: false });
        pm += 65 + rand() * 20;
      }

      list.sort((a, b) => a.m - b.m);
      return list;
    }

    _transitionPhase(nextPhase) {
      const prev = this.phase;
      if (prev === nextPhase) return;
      this.phase = nextPhase;
      this.phaseHistory.push(nextPhase);
      if (this._onPhaseChange) {
        this._onPhaseChange(prev, nextPhase, this.getSnapshot());
      }
    }

    _nowMs() {
      if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
        return performance.now();
      }
      return Date.now();
    }

    start() {
      if (this.destroyed || this.rafId !== null) return false;
      this.lastTs = this._nowMs();

      if (typeof globalScope.requestAnimationFrame !== 'function') {
        return true;
      }

      const tick = (now) => {
        if (this.destroyed || this.rafId === null) return;
        const elapsedSec = (now - this.lastTs) / 1000;
        this.lastTs = now;
        const dt = Math.min(0.05, Math.max(0.001, elapsedSec));
        if (!this.paused) {
          this.update(dt);
        }
        this.render();
        if (!this.destroyed && this.rafId !== null) {
          this.rafId = globalScope.requestAnimationFrame(tick);
        }
      };

      this.rafId = globalScope.requestAnimationFrame(tick);
      return true;
    }

    stop() {
      if (this.rafId !== null && typeof globalScope.cancelAnimationFrame === 'function') {
        globalScope.cancelAnimationFrame(this.rafId);
      }
      this.rafId = null;
    }

    pause() {
      if (this.phase === PHASES.FINISHED || this.phase === PHASES.ELIMINATED) return false;
      this.paused = true;
      return true;
    }

    resume() {
      this.paused = false;
      this.lastTs = this._nowMs();
      return true;
    }

    destroy() {
      this.stop();
      this.destroyed = true;
      this._clearFinishTimer();
      this._playAudio('stopBGM');
    }

    togglePause() {
      if (this.phase === PHASES.FINISHED || this.phase === PHASES.ELIMINATED) return this.paused;
      this.paused = !this.paused;
      if (!this.paused) {
        this.lastTs = this._nowMs();
      }
      return this.paused;
    }

    addPopup(text, x, y, color = '#fbbf24') {
      this.popups.push({ text, x, y, color, life: 0.95 });
    }

    spawnParticles(x, y, count, colors) {
      const rand = () => this._rng();
      for (let i = 0; i < count; i += 1) {
        const ang = rand() * Math.PI * 2;
        const spd = 40 + rand() * 160;
        this.particles.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 30,
          size: 3 + rand() * 4.5,
          color: colors[i % colors.length],
          life: 0.55 + rand() * 0.45,
          maxLife: 1,
        });
      }
    }

    triggerPrimaryAction() {
      if (this.paused || this.phase === PHASES.FINISHED || this.phase === PHASES.ELIMINATED || this.phase === PHASES.THROWING) {
        return { ok: false, reason: this.phase, phase: this.phase };
      }

      if (this.phase === PHASES.LAUNCHING) {
        // Kunci lemparan selama aba-aba "Ciek... duo... tigo..." belum sampai kata "LAPEH!"
        if (!this.startSignalFired) {
          const remainingSec = Math.max(0, Number((this.startSignalTime - this.time).toFixed(2)));
          if (this.earlyLaunchWarnCooldown <= 0) {
            this.earlyLaunchWarnCooldown = 0.55;
            this._playAudio('playEmptyStamina');
            this.addPopup(
              'TUNGGU LAPEH!',
              this.playerThrower.baseX + 18,
              this.playerThrower.baseY - 148,
              '#fbbf24'
            );
            if (this.cb.onTicker) {
              this.cb.onTicker('Tunggu aba-aba "LAPEH!" dulu, sanak! Belum boleh lempar!');
            }
          }
          return { ok: false, reason: 'countdown', phase: this.phase, remainingSec };
        }

        const distFromSweet = Math.abs(this.launchMeter - CONSTANTS.SWEET_CENTER);
        const perfect = distFromSweet <= this.phys.sweetHalfWidth;
        const good = distFromSweet <= this.phys.sweetHalfWidth + 0.13;
        const quality = perfect ? 1.15 : good ? 1.0 : 0.84;

        this.launchPowerRatio = this.launchMeter;
        this.launchQuality = perfect ? 'perfect' : good ? 'good' : 'weak';
        this.pendingLaunch = { perfect, good, quality, startSwing: this.playerThrower.swing };
        this.throwTimer = 0;
        this.startSignalFired = true;
        this.raceClockStarted = true;
        for (const r of this.rivals) {
          if (!r.thrower.released && !r.throwing) {
            this._startRivalThrow(r);
          }
        }
        this._playAudio('unlock');
        this._playAudio('playFlap', Math.floor(this.player.stamina / this.phys.flapCost), this.phys.maxFlaps);
        this._transitionPhase(PHASES.THROWING);
        if (this.cb.onLaunchDone) this.cb.onLaunchDone();
        if (this.cb.onTicker) this.cb.onTicker('HUUP! Pajoki mengayunkan lengan dan melempar itiakmu ke udara!');
        return { ok: true, quality: this.launchQuality, ratio: this.launchPowerRatio, phase: this.phase };
      }

      // Racing phase: blocked while stunned or stamina < flapCost (10)
      if (this.player.stunTimer > 0) {
        return { ok: false, reason: 'stunned', stunTimer: this.player.stunTimer };
      }

      if (this.player.stamina < this.phys.flapCost) {
        if (this.emptyWarnCooldown <= 0) {
          this.emptyWarnCooldown = 0.65;
          this._playAudio('playEmptyStamina');
          this.addPopup('STAMINA HABIS!', 260, this.player.y - 38, '#f87171');
          if (this.cb.onTicker) this.cb.onTicker('Stamina habis! Kejar Padi Emas atau Pusaran Angin!');
        }
        return { ok: false, reason: 'no_stamina', flapsRemaining: 0 };
      }

      this.player.vy = -this.phys.liftBoost;
      this.player.stamina = Math.max(0, this.player.stamina - this.phys.flapCost);
      this.player.flapBurstTimer = 0.30;
      this.player.flapPhase = Math.PI * 0.72;
      this.telemetry.flapsUsed += 1;
      this._playAudio('playFlap', Math.floor(this.player.stamina / this.phys.flapCost), this.phys.maxFlaps);
      return {
        ok: true,
        flapsRemaining: Math.floor(this.player.stamina / this.phys.flapCost),
        maxFlaps: this.phys.maxFlaps,
      };
    }

    handlePrimaryInput() {
      return this.triggerPrimaryAction();
    }

    triggerLaunch() {
      if (this.phase !== PHASES.LAUNCHING) {
        return { ok: false, reason: 'invalid_phase', phase: this.phase };
      }
      return this.triggerPrimaryAction();
    }

    flap() {
      if (this.phase !== PHASES.RACING) {
        return { ok: false, reason: this.phase, phase: this.phase };
      }
      return this.triggerPrimaryAction();
    }

    triggerTurbo() {
      if (this.paused || this.phase !== PHASES.RACING) return false;
      if (this.player.stunTimer > 0 || this.player.turbo < CONSTANTS.TURBO_COST || this.player.turboTimer > 0) {
        return false;
      }

      this.player.turboTimer = this.phys.turboDuration;
      this.player.turbo = Math.max(0, this.player.turbo - CONSTANTS.TURBO_COST);
      this.telemetry.turboUsed += 1;
      this.shakeTime = 0.22;

      const skill = this.duckBuild.turboSkillName || 'TURBO!';
      this.addPopup(`🔥 ${skill.toUpperCase()}!`, 320, this.player.y - 60, '#fb923c');
      this.spawnParticles(240, this.player.y, 20, ['#dc2626', '#f97316', '#facc15']);
      this._playAudio('playTurbo', this.duckBuild.turboEffect);
      this._playAudio('playCrowdShout', 'turbo', { priority: 'high' });
      if (this.cb.onTicker) this.cb.onTicker(`ONDAAI! ${this.duckBuild.duckName} meledak dengan ${skill}!`);
      return true;
    }

    activateTurbo() {
      if (this.paused || this.phase !== PHASES.RACING) {
        return { ok: false, reason: this.phase, phase: this.phase };
      }
      if (this.player.stunTimer > 0) {
        return { ok: false, reason: 'stunned', stunTimer: this.player.stunTimer };
      }
      if (this.player.turboTimer > 0) {
        return { ok: false, reason: 'already_active' };
      }
      if (this.player.turbo < CONSTANTS.TURBO_COST) {
        return { ok: false, reason: 'charging', turboCharge: Math.round(this.player.turbo) };
      }
      const ok = this.triggerTurbo();
      return { ok, effect: this.duckBuild.turboEffect, turboUsed: this.telemetry.turboUsed };
    }

    _startRivalThrow(r) {
      if (!r || r.thrower.released || r.throwing) return;
      r.throwing = true;
      r.throwTimer = 0;
      r.startSwing = r.thrower.swing;
    }

    _releaseRival(r) {
      if (!r || r.thrower.released) return;
      r.thrower.released = true;
      r.thrower.swing = 1.0;
      r.throwing = false;
      r.distM = (r.screenX - PLAYER_SCREEN_X) / METERS_TO_PX;
      const rQual = r.launchQualityMin + this._rng() * (r.launchQualityMax - r.launchQualityMin);
      r.speedMps = r.phys.launchSpeedBase * rQual;
      r.launchBoostTimer = r.phys.launchMomentumSec * (rQual >= 1.08 ? 1.05 : 0.9);
      r.vy = -(r.phys.launchVyBase * Math.min(1.06, rQual));
      this.spawnParticles(r.screenX, r.y, 7, ['#fef3c7', r.bandColor || '#38bdf8']);
    }

    _updateRivalFlight(r, dt, allowRubberBand = true) {
      if (!r || !r.thrower.released) return;
      if (r.launchBoostTimer > 0) {
        r.launchBoostTimer = Math.max(0, r.launchBoostTimer - dt);
      }
      if (r.boostTimer > 0) {
        r.boostTimer = Math.max(0, r.boostTimer - dt);
      } else if (r.finishTimeMs === null) {
        r.boostCooldown -= dt;
        if (r.boostCooldown <= 0) {
          r.boostTimer = r.phys.turboDuration;
          r.boostCooldown = r.boostCooldownMin + this._rng() * r.boostCooldownSpread;
        }
      }
      const rWindEffect =
        this.currentWind < 0 ? this.currentWind * r.phys.headwindFactor : this.currentWind * r.phys.tailwindFactor;
      const boostBonus = r.boostTimer > 0 ? r.phys.turboSpeedAdd * 0.80 : 0;
      const gap = this.player.distM - r.distM;
      const rubber = allowRubberBand
        ? gap > 0
          ? Math.min(2.0, gap * 0.03)
          : this._playerHasPoorBuild
            ? 0
            : Math.max(-1.2, gap * 0.02)
        : 0;
      const wave = Math.sin(this.time * 2.1 + r.phaseSeed) * 1.1;
      const rTargetSpeed = (r.phys.baseCruise + rWindEffect) * r.paceFactor + boostBonus + rubber + wave;
      const rDragLerp = r.launchBoostTimer > 0 && r.speedMps > rTargetSpeed ? 1.15 : r.phys.accelRate;
      r.speedMps = Math.max(12, r.speedMps + (rTargetSpeed - r.speedMps) * Math.min(1, dt * rDragLerp));

      if (r.finishTimeMs === null) {
        r.distM += r.speedMps * dt;
        if (r.distM >= COURSE_METERS) {
          r.finishTimeMs = Math.round(this.raceElapsed * 1000);
          r.distM = COURSE_METERS;
          if (!r.finishAnnounced) {
            r.finishAnnounced = true;
            if (this.cb.onTicker) {
              this.cb.onTicker(`🏁 ${r.name} sudah melewati garis finis (${(r.finishTimeMs / 1000).toFixed(2)} dtk)!`);
            }
          }
        }
      } else if (r.distM < COURSE_METERS + 36) {
        // Meluncur halus melewati garis finis agar visual tidak berhenti mendadak
        r.distM += Math.min(r.speedMps, 18) * dt;
      }

      const targetY = 230 + Math.sin(this.time * 1.8 + r.phaseSeed * 2) * 115;
      r.vy += (targetY - r.y) * 5.2 * dt;
      r.vy *= Math.pow(0.18, dt);
      r.y += r.vy * dt;
      r.flapPhase += dt * (r.boostTimer > 0 ? 18 : 13);
    }

    _updateRivalsDuringStart(dt) {
      for (const r of this.rivals) {
        if (r.thrower.released) {
          this._updateRivalFlight(r, dt, false);
          continue;
        }
        if (this.startSignalFired && !r.throwing && this.time >= this.startSignalTime + r.launchDelay) {
          this._startRivalThrow(r);
        }
        if (r.throwing) {
          r.throwTimer = Math.min(1, r.throwTimer + dt / 0.24);
          const eased = 1 - Math.pow(1 - r.throwTimer, 3);
          r.thrower.swing = r.startSwing + (1.0 - r.startSwing) * eased;
          const rHand = this._getHandPos(r.thrower.baseX, r.thrower.baseY, r.thrower.scale, r.thrower.swing);
          r.screenX = rHand.x;
          r.y = rHand.y;
          r.flapPhase += dt * 15;
          if (r.throwTimer >= 1) {
            this._releaseRival(r);
          }
        } else {
          r.thrower.swing = -0.45 + Math.sin(this.time * 3.2 + r.phaseSeed) * 0.25;
          const rHand = this._getHandPos(r.thrower.baseX, r.thrower.baseY, r.thrower.scale, r.thrower.swing);
          r.screenX = rHand.x;
          r.y = rHand.y;
          r.flapPhase += dt * 6;
        }
      }
    }

    finishLeftAtStart() {
      if (this._raceEndedEmitted) return;
      this.eliminated = true;
      this.leftAtStart = true;
      this.player.speedMps = 0;
      this.player.vy = 0;
      this.addPopup('TERTINGGAL DI GARIS START!', 340, 220, '#ef4444');
      this._playAudio('setRaceBgmBoost', false);
      if (this._audio && typeof this._audio.playExclusiveFinishAudio === 'function') {
        this._audio.playExclusiveFinishAudio('lose');
      } else {
        this._playAudio('stopBGM');
        this._playAudio('clearVoiceQueue', true);
        this._playAudio('playFinish', false);
      }
      if (this.cb.onTicker) {
        this.cb.onTicker(`Semua itiak lawan sudah finis duluan! ${this.duckBuild.duckName} tertinggal di garis start.`);
      }
      this._transitionPhase(PHASES.ELIMINATED);
      this._emitEndTelemetry(950);
    }

    getPlayerRank() {
      if (this.eliminated || this.phase === PHASES.ELIMINATED) return 4;
      let rank = 1;
      for (const r of this.rivals) {
        if (r.finishTimeMs !== null || r.distM > this.player.distM) rank += 1;
      }
      return rank;
    }

    step(rawDt) {
      const n = Number(rawDt);
      if (!Number.isFinite(n) || n <= 0 || this.paused || this.destroyed) {
        return this.getSnapshot();
      }
      const dt = Math.min(0.05, Math.max(0.001, n));
      this.update(dt);
      return this.getSnapshot();
    }

    update(rawDt) {
      const dt = Math.min(0.05, Math.max(0.001, Number(rawDt) || 0.016));
      if (this.paused || this.destroyed) return;

      this.time += dt;
      if (this.shakeTime > 0) this.shakeTime = Math.max(0, this.shakeTime - dt);
      if (this.emptyWarnCooldown > 0) this.emptyWarnCooldown = Math.max(0, this.emptyWarnCooldown - dt);
      if (this.earlyLaunchWarnCooldown > 0) this.earlyLaunchWarnCooldown = Math.max(0, this.earlyLaunchWarnCooldown - dt);

      // Update knocked-out obstacles, particles, and popups
      for (const item of this.entities) {
        if (!item.knockedOut) continue;
        item.kx += item.kvx * dt;
        item.ky += item.kvy * dt;
        item.kvy += 680 * dt;
        item.krot += 11 * dt;
      }
      this.particles = this.particles.filter((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 180 * dt;
        p.life -= dt;
        return p.life > 0;
      });
      this.popups = this.popups.filter((pop) => {
        pop.y -= 36 * dt;
        pop.life -= dt;
        return pop.life > 0;
      });

      if (this.phase === PHASES.LAUNCHING) {
        this.launchMeter += this.launchDir * dt * 1.45;
        if (this.launchMeter >= 1) {
          this.launchMeter = 1;
          this.launchDir = -1;
        } else if (this.launchMeter <= 0) {
          this.launchMeter = 0;
          this.launchDir = 1;
        }

        // Begitu aba-aba "1... 2... 3... LAPEH!" lewat, itiak lawan langsung terbang duluan tanpa menunggu pemain!
        if (!this.startSignalFired && this.time >= this.startSignalTime) {
          this.startSignalFired = true;
          this.raceClockStarted = true;
          this.addPopup('LAPEH! LAWAN SUDAH TERBANG!', 360, 230, '#fde047');
          this._playAudio('playQuack');
          this._playAudio('startBGM');
          if (this.cb.onTicker) {
            this.cb.onTicker('LAPEH! Itiak lawan sudah terbang duluan — tekan SPASI sekarang untuk menyusul!');
          }
        }

        if (this.raceClockStarted) {
          this.raceElapsed += dt;
        }

        this.playerThrower.swing = -0.85 + this.launchMeter * 0.75;
        const pHand = this._getHandPos(
          this.playerThrower.baseX,
          this.playerThrower.baseY,
          this.playerThrower.scale,
          this.playerThrower.swing
        );
        this.player.screenX = pHand.x;
        this.player.y = pHand.y;
        this.player.flapPhase += dt * 7;

        this._updateRivalsDuringStart(dt);

        // Jika pemain terlalu lama di garis start sampai semua AI menyelesaikan 1000m, akhiri balapan secara alami
        if (this.rivals.every((r) => r.finishTimeMs !== null)) {
          this.allRivalsFinishedTimer += dt;
          if (this.allRivalsFinishedTimer >= 1.2) {
            this.finishLeftAtStart();
            return;
          }
        }

        this.emitHud();
        return;
      }

      if (this.phase === PHASES.THROWING) {
        if (this.raceClockStarted) {
          this.raceElapsed += dt;
        }
        this.throwTimer = Math.min(1, this.throwTimer + dt / 0.26);
        const eased = 1 - Math.pow(1 - this.throwTimer, 3);
        const startSwing = (this.pendingLaunch && this.pendingLaunch.startSwing) ?? -0.5;
        this.playerThrower.swing = startSwing + (1.0 - startSwing) * eased;

        const pHand = this._getHandPos(
          this.playerThrower.baseX,
          this.playerThrower.baseY,
          this.playerThrower.scale,
          this.playerThrower.swing
        );
        this.player.screenX = pHand.x;
        this.player.y = pHand.y;
        this.player.flapPhase += dt * 16;

        // Rival yang sudah terbang duluan tetap melaju (TIDAK di-reset kembali ke tangan pajoki!)
        this._updateRivalsDuringStart(dt);

        if (this.throwTimer >= 1) {
          const { perfect, good, quality } = this.pendingLaunch;
          this.playerThrower.released = true;
          this.player.distM = 0;
          this.player.screenX = PLAYER_SCREEN_X;
          this.player.speedMps = this.phys.launchSpeedBase * quality;
          this.player.vy = -this.phys.launchVyBase * quality;
          this.player.flapBurstTimer = 0.35;
          this.launchBoostTimer = this.phys.launchMomentumSec * (perfect ? 1.15 : 0.9);
          this.raceClockStarted = true;

          for (const r of this.rivals) {
            if (!r.thrower.released) {
              this._releaseRival(r);
            }
          }

          if (perfect) {
            this.player.turbo = this.phys.perfectTurboBonus;
            this.addPopup(`LEMPARAN SEMPURNA! +${this.phys.perfectTurboBonus}% TURBO`, 320, this.player.y - 50, '#fde047');
            this.spawnParticles(250, this.player.y, 18, ['#fbbf24', '#ef4444', '#fef3c7']);
            if (this.cb.onTicker) this.cb.onTicker('Mantap! Lemparan zona emas melesatkan itikmu, sanak!');
          } else {
            this.addPopup(good ? 'LEMPARAN BAGUS!' : 'AYO KEJAR!', 300, this.player.y - 46, '#fef3c7');
            if (this.cb.onTicker) this.cb.onTicker('Itik sudah dilempar ke udara! Jaga ketinggian & kejar cabai!');
          }

          this._transitionPhase(PHASES.RACING);
          this._playAudio('playLaunch', perfect);
          this._playAudio('playQuack');
          this._playAudio('startBGM');
          this._playAudio('playCrowdShout', perfect ? 'launch_perfect' : 'cheer', { priority: 'high' });
        }
        this.emitHud();
        return;
      }

      if (this.phase === PHASES.FINISHED) {
        this.player.flapPhase += dt * 7;
        return;
      }

      if (this.phase === PHASES.ELIMINATED) {
        for (const r of this.rivals) {
          if (r.thrower.released) {
            this._updateRivalFlight(r, dt, false);
          }
        }
        return;
      }

      // Phase: RACING
      this.raceElapsed += dt;
      const b = this.duckBuild;
      const phys = this.phys;
      const p = this.player;

      if (p.stunTimer > 0) p.stunTimer = Math.max(0, p.stunTimer - dt);
      if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);
      if (this.launchBoostTimer > 0) this.launchBoostTimer = Math.max(0, this.launchBoostTimer - dt);

      // Dynamic wind
      this.gustTimer -= dt;
      if (this.gustTimer <= 0) {
        this.gustTimer = 3.8 + this._rng() * 3.2;
        const rawWind = b.weatherWind * 0.75 + (this._rng() - 0.5) * 0.7;
        this.currentWind = Math.max(-1, Math.min(1, rawWind));
      }

      // Passive stamina regeneration
      p.stamina = Math.min(p.maxStamina, p.stamina + phys.regenRate * dt);

      // Horizontal physics
      const windEffect =
        this.currentWind < 0 ? this.currentWind * phys.headwindFactor : this.currentWind * phys.tailwindFactor;

      let targetSpeed = phys.baseCruise + windEffect;
      if (p.turboTimer > 0) {
        p.turboTimer = Math.max(0, p.turboTimer - dt);
        targetSpeed += phys.turboSpeedAdd;
        if (b.turboEffect === 'lift') {
          p.vy -= 260 * dt;
        }
        if (this._rng() < 0.65) {
          const liftColors = b.turboEffect === 'lift' ? ['#38bdf8', '#fde047'] : ['#ef4444', '#facc15'];
          this.particles.push({
            x: 205,
            y: p.y + (this._rng() - 0.5) * 16,
            vx: -140 - this._rng() * 80,
            vy: (this._rng() - 0.5) * 40,
            size: 4 + this._rng() * 4,
            color: this._rng() < 0.5 ? liftColors[0] : liftColors[1],
            life: 0.35,
            maxLife: 0.35,
          });
        }
      }
      if (p.stunTimer > 0) {
        targetSpeed *= phys.stunSpeedKeep;
      }

      const dragLerp = this.launchBoostTimer > 0 && p.speedMps > targetSpeed ? 1.15 : phys.accelRate;
      p.speedMps += (targetSpeed - p.speedMps) * Math.min(1, dt * dragLerp);
      p.distM += p.speedMps * dt;

      const kmh = Math.round(p.speedMps * 3.8);
      if (kmh > this.telemetry.maxSpeedKmh) this.telemetry.maxSpeedKmh = kmh;

      // Vertical physics (Y-down pixels)
      const headwindPush = this.currentWind < -0.2 ? Math.abs(this.currentWind) * phys.windTurbulence : 0;
      p.vy += (phys.gravity + headwindPush) * dt;
      p.y += p.vy * dt;

      if (p.y < CEILING_Y) {
        p.y = CEILING_Y;
        p.vy = Math.max(0, p.vy);
      }
      if (p.y >= GROUND_Y - 18) {
        if (this.raceElapsed > 0.35) {
          this.eliminatePlayer();
          return;
        }
        p.y = GROUND_Y - 18;
        p.vy = -180;
      }

      if (p.flapBurstTimer > 0) p.flapBurstTimer = Math.max(0, p.flapBurstTimer - dt);
      const flapSpeed = p.flapBurstTimer > 0 ? 22 : p.vy < 0 ? 16 : 9.5;
      p.flapPhase += dt * flapSpeed;

      // Update 3 Stat-Driven Rival AI Ducks (physics, wind parity, tactical turbo & subtle rubber-banding)
      for (const r of this.rivals) {
        if (!r.thrower.released) this._releaseRival(r);
        this._updateRivalFlight(r, dt, true);
      }

      // Check entities & collisions
      this.handleEntities(dt);

      // Ticker & Situational Minang Crowd Audio events
      if (this.lowAltShoutCooldown > 0) this.lowAltShoutCooldown = Math.max(0, this.lowAltShoutCooldown - dt);
      if (this.chiliShoutCooldown > 0) this.chiliShoutCooldown = Math.max(0, this.chiliShoutCooldown - dt);
      if (this.padiShoutCooldown > 0) this.padiShoutCooldown = Math.max(0, this.padiShoutCooldown - dt);
      if (this.updraftShoutCooldown > 0) this.updraftShoutCooldown = Math.max(0, this.updraftShoutCooldown - dt);
      if (this.nearMissShoutCooldown > 0) this.nearMissShoutCooldown = Math.max(0, this.nearMissShoutCooldown - dt);
      if (this.overtakeShoutCooldown > 0) this.overtakeShoutCooldown = Math.max(0, this.overtakeShoutCooldown - dt);
      if (this.bonkShoutCooldown > 0) this.bonkShoutCooldown = Math.max(0, this.bonkShoutCooldown - dt);

      if (p.y > GROUND_Y - 78 && this.lowAltShoutCooldown <= 0 && this.raceElapsed > 1.5) {
        this.lowAltShoutCooldown = 7.0;
        this._playAudio('playCrowdShout', 'fall_ground', { priority: 'high' });
      }

      const nemesis = this.rivals[2];
      const rank = this.getPlayerRank();
      if (!this.nemesisOvertaken && this.raceElapsed > 3 && p.distM > nemesis.distM + 8) {
        this.nemesisOvertaken = true;
        this.overtakeShoutCooldown = 6.5;
        if (this.cb.onTicker) this.cb.onTicker(`ONDAAI! ${nemesis.name} disalip telak! Biar tahu rasa!`);
        const okNem = this._audio && typeof this._audio.enqueueClip === 'function'
          ? this._audio.enqueueClip('komentator_nemesis', 'samples', {
              priority: 2,
              displayText: 'BABAYO ITIAK DEN DANG, lambek itiak ang ma!',
            })
          : false;
        if (!okNem) this._playAudio('playCrowdShout', 'overtake', { priority: 'high' });
      } else {
        if (rank < this.prevRank && this.raceElapsed > 2.5) {
          if (this.cb.onTicker) {
            this.cb.onTicker(rank === 1 ? 'MENYALIP! Kamu sekarang memimpin di posisi #1!' : `Mantap! Naik ke posisi #${rank}!`);
          }
          if (this.overtakeShoutCooldown <= 0) {
            this.overtakeShoutCooldown = 6.5;
            this._playAudio('playCrowdShout', 'overtake', { priority: 'high' });
          }
        }
        this.prevRank = rank;
      }

      if (!this.finalStretchSent && p.distM >= COURSE_METERS - 200) {
        this.finalStretchSent = true;
        this._playAudio('setRaceBgmBoost', true);
        this._playAudio('playCrowdShout', 'final_stretch', { priority: 'high' });
        if (this.cb.onTicker) this.cb.onTicker('200m TERAKHIR! Gerbang Marawa sudah di depan mata!');
      }

      // Sorakan penonton Minang acak & variatif dengan jeda alami agar Gandang Tambua tetap terdengar sebagai pelengkap
      const voiceBusy = this._audio && typeof this._audio.isVoiceBusy === 'function' ? this._audio.isVoiceBusy() : false;
      if (voiceBusy) {
        this.ambientCommentTimer = Math.max(this.ambientCommentTimer, 2.0 + this._rng() * 1.4);
      } else {
        this.ambientCommentTimer -= dt;
        if (this.ambientCommentTimer <= 0 && this.raceElapsed > 1.4 && p.distM < COURSE_METERS - 45) {
          this.ambientCommentTimer = 2.4 + this._rng() * 1.8;
          this._playAudio('enqueueAmbientRaceShout', {
            phase: 'racing',
            rank,
            speedKmh: kmh,
            distM: p.distM,
          });
        }
      }

      this.emitHud();

      if (p.distM >= COURSE_METERS) {
        this.finishRace();
      }
    }

    handleEntities(dt) {
      const p = this.player;
      const b = this.duckBuild;
      const shieldActive = p.turboTimer > 0 && b.turboEffect === 'shield';

      for (const item of this.entities) {
        if (item.collected) continue;
        if (item.usedCooldown > 0) item.usedCooldown = Math.max(0, item.usedCooldown - dt);

        const dxPx = (item.m - p.distM) * METERS_TO_PX;
        const dyPx = item.y - p.y;

        if (item.type === 'chili' || item.type === 'padi') {
          if (Math.hypot(dxPx, dyPx) < item.r + 24) {
            item.collected = true;
            if (item.type === 'chili') {
              p.turbo = Math.min(100, p.turbo + this.phys.chiliTurboGain);
              p.speedMps += 1.2;
              this.telemetry.chilisCollected += 1;
              this.addPopup('+CABAI TURBO!', 260, p.y - 38, '#f87171');
              this.spawnParticles(250, p.y, 10, ['#ef4444', '#fbbf24']);
              this._playAudio('playChili');
              // Audio makan lado hanya keluar maksimal 1-2 kali per ronde agar tidak di-spam
              if (this.chiliShoutCount < this.maxChiliShouts && this.chiliShoutCooldown <= 0) {
                const triggerLado = this.chiliShoutCount === 0 || this._rng() < 0.5;
                if (triggerLado) {
                  this.chiliShoutCount += 1;
                  this.chiliShoutCooldown = 9.0;
                  this._playAudio('playCrowdShout', 'chili_eat', { priority: 'high', allowRepeat: true });
                }
              }
            } else {
              p.stamina = Math.min(p.maxStamina, p.stamina + this.phys.padiRestore);
              this.telemetry.padiCollected += 1;
              const gainFlaps = (this.phys.padiRestore / this.phys.flapCost).toFixed(1).replace(/\.0$/, '');
              this.addPopup(`+${gainFlaps} KEPAK!`, 260, p.y - 38, '#4ade80');
              this.spawnParticles(250, p.y, 10, ['#facc15', '#4ade80']);
              this._playAudio('playPadi');
              if (this.padiShoutCooldown <= 0 && this._rng() < 0.55) {
                this.padiShoutCooldown = 9.5;
                this._playAudio('playCrowdShout', 'padi_eat', { priority: 'normal', allowRepeat: false });
              }
            }
          }
          continue;
        }

        if (item.type === 'updraft') {
          if (Math.abs(dxPx) < item.w * 0.55 && Math.abs(dyPx) < item.h * 0.5) {
            p.vy = Math.min(p.vy, this.phys.updraftLift);
            p.stamina = Math.min(p.maxStamina, p.stamina + this.phys.updraftStaminaRate * dt);
            p.speedMps += this.phys.updraftSpeed * dt;
            if (item.usedCooldown <= 0) {
              item.usedCooldown = 1.4;
              this.telemetry.updraftsUsed += 1;
              this.addPopup('ARUS ANGIN +', 260, p.y - 38, '#7dd3fc');
              this._playAudio('playUpdraft');
              if (this.updraftShoutCooldown <= 0 && this._rng() < 0.6) {
                this.updraftShoutCooldown = 10.0;
                this._playAudio('playCrowdShout', 'updraft', { priority: 'normal', allowRepeat: false });
              }
            }
          }
          continue;
        }

        // Obstacles: scarecrow / kite
        if (!item.hitChecked && Math.abs(dxPx) < item.hw + 20 && Math.abs(dyPx) < item.hh + 14) {
          item.hitChecked = true;
          item.nearChecked = true;

          if (shieldActive) {
            item.knockedOut = true;
            item.kx = 250 + dxPx;
            item.ky = item.y;
            item.kvx = 520;
            item.kvy = -340;
            item.krot = 0;
            this.telemetry.obstaclesDeflected += 1;
            this.addPopup('MENTAL! TAMENG!', 275, p.y - 44, '#fde047');
            this.spawnParticles(260, p.y, 16, ['#fbbf24', '#fef3c7', '#f59e0b']);
            this._playAudio('playShieldBlock');
            continue;
          }

          if (p.invulnTimer > 0) {
            this.addPopup('KEBAL!', 265, p.y - 40, '#fde047');
            this.spawnParticles(260, p.y, 12, ['#fbbf24', '#fef3c7']);
            continue;
          }

          this.telemetry.obstaclesHit += 1;
          p.stunTimer = 1.0;
          p.invulnTimer = 1.6;
          p.speedMps *= this.phys.stunSpeedKeep;
          p.vy = -45;
          this.shakeTime = 0.35;
          this.addPopup('BONK! STUN 1s!', 265, p.y - 42, '#f87171');
          this.spawnParticles(250, p.y, 12, ['#ef4444', '#fef3c7']);
          this._playAudio('playBonk');
          if (this.bonkShoutCooldown <= 0) {
            this.bonkShoutCooldown = 5.5;
            if (item.type === 'kite' && this._audio && typeof this._audio.enqueueClip === 'function') {
              const okKite = this._audio.enqueueClip('ondeh_tasangkuik', 'shouts', { priority: 2 });
              if (!okKite) this._playAudio('playCrowdShout', 'tasangkuik', { priority: 'high' });
            } else {
              this._playAudio('playCrowdShout', 'tasangkuik', { priority: 'high' });
            }
          }
          if (this.cb.onTicker) this.cb.onTicker('Aduh! Kena stun 1 detik—awas jatuh ke sawah!');
        } else if (!item.nearChecked && !item.hitChecked && dxPx < -28 && dxPx > -75 && Math.abs(dyPx) < item.hh + 56) {
          item.nearChecked = true;
          this.telemetry.nearMisses += 1;
          p.turbo = Math.min(100, p.turbo + 12);
          this.addPopup('NYARIS! +12 TURBO', 265, p.y - 42, '#fde047');
          this._playAudio('playNearMiss');
          if (this.nearMissShoutCooldown <= 0) {
            this.nearMissShoutCooldown = 8.5;
            this._playAudio('playCrowdShout', 'near_miss', { allowRepeat: false });
          }
        }
      }
    }

    eliminatePlayer() {
      if (this._raceEndedEmitted) return;
      const p = this.player;
      this.eliminated = true;
      p.y = GROUND_Y - 16;
      p.vy = 0;
      p.speedMps = 0;
      p.stunTimer = 2.0;
      p.turboTimer = 0;
      this.shakeTime = 0.45;

      this.spawnParticles(250, GROUND_Y - 10, 26, ['#78350f', '#a16207', '#4d7c0f', '#fef3c7']);
      this.addPopup('TERELIMINASI! JATUH KE SAWAH!', 310, GROUND_Y - 68, '#ef4444');
      this._playAudio('setRaceBgmBoost', false);
      if (this._audio && typeof this._audio.playExclusiveFinishAudio === 'function') {
        this._audio.playExclusiveFinishAudio('eliminated');
      } else {
        this._playAudio('stopBGM');
        this._playAudio('clearVoiceQueue', true);
        this._playAudio('playEliminated');
      }
      if (this.cb.onTicker) {
        this.cb.onTicker(`WADUH SANAK! ${this.duckBuild.duckName} jatuh ke sawah — TERELIMINASI!`);
      }

      this._transitionPhase(PHASES.ELIMINATED);
      this._emitEndTelemetry(1100);
    }

    finishRace() {
      if (this._raceEndedEmitted) return;
      const rank = this.getPlayerRank();
      const won = rank === 1;
      this.player.distM = COURSE_METERS;
      this.spawnParticles(280, this.player.y, 35, ['#fbbf24', '#ef4444', '#4ade80', '#38bdf8']);
      this._playAudio('setRaceBgmBoost', false);
      if (this._audio && typeof this._audio.playExclusiveFinishAudio === 'function') {
        this._audio.playExclusiveFinishAudio(won ? 'win' : 'lose');
      } else {
        this._playAudio('stopBGM');
        this._playAudio('clearVoiceQueue', true);
        this._playAudio('playFinish', won);
      }

      this._transitionPhase(PHASES.FINISHED);
      this._emitEndTelemetry(900);
    }

    _emitEndTelemetry(onFinishDelayMs) {
      this._raceEndedEmitted = true;
      const telemetry = this._computeTelemetrySnapshot();
      this._finalTelemetry = telemetry;
      this.emitHud();

      if (this._onRaceEnd) {
        this._onRaceEnd(this.buildTelemetry());
      }
      if (this.cb.onFinish) {
        this._clearFinishTimer();
        this._finishCbTimer = setTimeout(() => {
          this._finishCbTimer = null;
          if (!this.destroyed) {
            this.cb.onFinish(this.buildTelemetry());
          }
        }, onFinishDelayMs);
      }
    }

    _computeStandings() {
      const pDist = Math.min(COURSE_METERS, Math.round(this.player.distM));
      const all = [
        {
          slot: 0,
          id: 'player',
          isPlayer: true,
          isRival: false,
          duckName: this.duckBuild.duckName,
          distM: this.player.distM,
          distance: pDist,
          status: this.eliminated ? 'eliminated' : this.phase === PHASES.FINISHED ? 'finished' : 'racing',
          finishTimeMs: this.phase === PHASES.FINISHED ? Math.round(this.raceElapsed * 1000) : null,
        },
        ...this.rivals.map((r, idx) => ({
          slot: idx + 1,
          id: r.isNemesis ? 'rival' : `npc-${idx + 1}`,
          isPlayer: false,
          isRival: Boolean(r.isNemesis),
          duckName: r.name,
          distM: r.distM,
          distance: Math.min(COURSE_METERS, Math.max(0, Math.round(r.distM))),
          status: r.distM >= COURSE_METERS ? 'finished' : 'racing',
          finishTimeMs: r.finishTimeMs !== null && r.finishTimeMs !== undefined ? r.finishTimeMs : null,
        })),
      ];

      all.sort((a, b) => {
        if (a.status === 'eliminated' && b.status !== 'eliminated') return 1;
        if (b.status === 'eliminated' && a.status !== 'eliminated') return -1;
        if (a.status === 'finished' && b.status === 'finished') {
          if (a.finishTimeMs !== null && b.finishTimeMs !== null && a.finishTimeMs !== b.finishTimeMs) {
            return a.finishTimeMs - b.finishTimeMs;
          }
        }
        if (b.distM !== a.distM) return b.distM - a.distM;
        return a.slot - b.slot;
      });

      return all.map((row, idx) => ({
        slot: row.slot,
        id: row.id,
        isPlayer: row.isPlayer,
        isRival: row.isRival,
        duckName: row.duckName,
        rank: row.status === 'eliminated' ? 4 : idx + 1,
        status: row.status,
        distance: row.distance,
        finishTimeMs: row.finishTimeMs,
      }));
    }

    _computeTelemetrySnapshot() {
      const p = this.player;
      const b = this.duckBuild;
      const isEliminated = Boolean(this.eliminated || this.phase === PHASES.ELIMINATED);
      const rank = isEliminated ? 4 : this.getPlayerRank();
      const won = !isEliminated && rank === 1;
      const distM = isEliminated ? Math.min(COURSE_METERS, Math.round(p.distM)) : COURSE_METERS;
      const finishTimeSec = Number(this.raceElapsed.toFixed(1));
      const timeMs = Math.round(this.raceElapsed * 1000);
      const timeSeconds = Number(this.raceElapsed.toFixed(2));
      const standings = this._computeStandings();

      return {
        // Skill contract fields
        duckName: b.duckName,
        recipeText: b.recipeText,
        turboSkillName: b.turboSkillName,
        weatherName: b.weatherName,
        position: rank,
        totalRacers: 4,
        distanceM: distM,
        finishTimeSec,
        maxSpeedKmh: this.telemetry.maxSpeedKmh,
        chilisCollected: this.telemetry.chilisCollected,
        padiCollected: this.telemetry.padiCollected,
        updraftsUsed: this.telemetry.updraftsUsed,
        nearMisses: this.telemetry.nearMisses,
        obstaclesHit: this.telemetry.obstaclesHit,
        obstaclesDeflected: this.telemetry.obstaclesDeflected,
        turboUsed: this.telemetry.turboUsed,
        eliminated: isEliminated,
        leftAtStart: Boolean(this.leftAtStart),
        won,

        // Server / UI compatibility fields
        playerName: b.playerName,
        recipe: b.recipeText,
        turboName: b.turboSkillName,
        status: isEliminated ? 'eliminated' : 'finished',
        rank,
        timeMs,
        timeSeconds,
        distance: distM,
        raceDistance: COURSE_METERS,
        flapsUsed: this.telemetry.flapsUsed,
        maxFlaps: this.phys.maxFlaps,
        launchQuality: this.launchQuality,
        launchPowerRatio: Number(this.launchPowerRatio.toFixed(3)),
        weather: b.weatherName,
        rivalName: b.nemesisName,
        standings,
      };
    }

    buildTelemetry() {
      if (this._finalTelemetry) {
        return {
          ...this._finalTelemetry,
          standings: this._finalTelemetry.standings.map((row) => ({ ...row })),
        };
      }
      return this._computeTelemetrySnapshot();
    }

    getSnapshot() {
      const p = this.player;
      const flapsLeft = Math.floor(p.stamina / this.phys.flapCost);
      const distM = Math.min(COURSE_METERS, Math.max(0, Math.round(p.distM)));
      const altitudeM = Math.max(0, Math.round((GROUND_Y - p.y) / METERS_TO_PX));
      return {
        phase: this.phase,
        phaseHistory: [...this.phaseHistory],
        raceTimeMs: Math.round(this.raceElapsed * 1000),
        raceDistance: COURSE_METERS,
        launchMeter: this.launchMeter,
        launchQuality: this.launchQuality,
        startSignalFired: this.startSignalFired,
        rivalsFinishedCount: this.rivals.filter((r) => r.finishTimeMs !== null).length,
        throwProgress: this.throwTimer,
        rank: this.getPlayerRank(),
        distance: distM,
        altitude: altitudeM,
        flapsRemaining: flapsLeft,
        maxFlaps: this.phys.maxFlaps,
        stamina: Number(p.stamina.toFixed(1)),
        maxStamina: p.maxStamina,
        staminaPct: Math.round((p.stamina / p.maxStamina) * 100),
        turboCharge: Math.round(p.turbo),
        turboActive: p.turboTimer > 0,
        turboTimer: Number(p.turboTimer.toFixed(2)),
        turboEffect: this.duckBuild.turboEffect,
        stunTimer: Number(p.stunTimer.toFixed(2)),
        speed: Number(p.speedMps.toFixed(1)),
        speedKmh: Math.round(p.speedMps * 3.8),
        wind: this.currentWind,
        stats: { ...this.phys.stats },
        status: this.eliminated ? 'eliminated' : this.phase === PHASES.FINISHED ? 'finished' : this.phase === PHASES.RACING ? 'racing' : 'ready',
        standings: this._computeStandings(),
      };
    }

    getState() {
      return {
        width: this.canvas ? this.canvas.width : 1280,
        height: this.canvas ? this.canvas.height : 720,
        time: this.time,
        cameraX: this.player.distM * METERS_TO_PX,
        shakeTime: this.shakeTime,
        player: this.player,
        playerThrower: this.playerThrower,
        rivals: this.rivals,
        entities: this.entities,
        popups: this.popups,
        particles: this.particles,
        phase: this.phase,
        rank: this.getPlayerRank(),
        startSignalFired: this.startSignalFired,
        launchMeter: this.launchMeter,
        sweetHalfWidth: this.phys.sweetHalfWidth,
        currentWind: this.currentWind,
        startWorldX: 0,
        finishWorldX: COURSE_METERS,
        metersToPx: METERS_TO_PX,
        duckBuild: this.duckBuild,
      };
    }

    emitHud() {
      const p = this.player;
      const flapsLeft = Math.floor(p.stamina / this.phys.flapCost);
      if (this.cb.onHudUpdate) {
        this.cb.onHudUpdate({
          staminaPct: Math.round((p.stamina / p.maxStamina) * 100),
          flapsLeft,
          maxFlaps: this.phys.maxFlaps,
          staminaEmpty: p.stamina < this.phys.flapCost,
          staminaLow: flapsLeft <= 2,
          stunned: p.stunTimer > 0,
          turboPct: Math.round(p.turbo),
          turboActive: p.turboTimer > 0,
          distM: Math.min(COURSE_METERS, Math.round(p.distM)),
          courseM: COURSE_METERS,
          rank: this.getPlayerRank(),
          speedKmh: Math.round(p.speedMps * 3.8),
          wind: this.currentWind,
          rivalsPct: this.rivals.map((r) => Math.min(100, (r.distM / COURSE_METERS) * 100)),
        });
      }
      if (this._onStateUpdate) {
        this._onStateUpdate(this.getSnapshot());
      }
    }

    render() {
      const state = this.getState();
      if (this._renderer && typeof this._renderer.drawRace === 'function' && this.ctx) {
        return this._renderer.drawRace(this.ctx, state);
      }
      if (this._renderer && typeof this._renderer.render === 'function') {
        return this._renderer.render(state);
      }
      return false;
    }
  }

  return {
    COURSE_METERS,
    METERS_TO_PX,
    GROUND_Y,
    CEILING_Y,
    PHASES,
    CONSTANTS,
    clampStat,
    normalizeStatsBudget,
    normalizeDuckBuild,
    computePhysicsProfile,
    RaceEngine,
  };
});
