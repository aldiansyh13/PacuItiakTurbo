(function attachRendererModule(rootFactory) {
  'use strict';

  const globalScope =
    typeof window !== 'undefined'
      ? window
      : typeof globalThis !== 'undefined'
        ? globalThis
        : this;

  const exported = rootFactory();

  if (typeof module === 'object' && module && module.exports) {
    module.exports = exported;
  }
  if (globalScope && typeof globalScope === 'object') {
    globalScope.PacuItiak = globalScope.PacuItiak || {};
    globalScope.PacuItiak.Renderer = exported;
  }
})(function createRendererNamespace() {
  'use strict';

  const VIEWPORT = Object.freeze({
    width: 1280,
    height: 720,
    groundY: 545,
    ceilingY: 125,
    pixelsPerMeter: 12,
  });

  const MARAWA_COLORS = Object.freeze({
    black: '#18181b',
    red: '#dc2626',
    yellow: '#eab308',
  });

  const WEATHER_PALETTES = Object.freeze({
    cerah: {
      skyTop: '#1d4ed8',
      skyMid: '#38bdf8',
      skyBottom: '#bae6fd',
      sunColor: '#fde047',
      cliffBack: '#335c67',
      cliffFront: '#284b54',
    },
    berangin: {
      skyTop: '#1e3a5f',
      skyMid: '#60a5fa',
      skyBottom: '#cbd5e1',
      sunColor: '#fef08a',
      cliffBack: '#3b4d5e',
      cliffFront: '#2b3a4a',
    },
    gerimis: {
      skyTop: '#334155',
      skyMid: '#64748b',
      skyBottom: '#94a3b8',
      sunColor: '#e2e8f0',
      cliffBack: '#2f3e46',
      cliffFront: '#1f2d35',
    },
    kabut: {
      skyTop: '#475569',
      skyMid: '#94a3b8',
      skyBottom: '#e2e8f0',
      sunColor: '#fef9c3',
      cliffBack: '#475569',
      cliffFront: '#334155',
    },
  });

  const SPECTATOR_TEMPLATES = Object.freeze([
    { role: 'deta-flag', shirt: '#dc2626', accent: '#eab308', hat: '#18181b', skin: '#d97706', hasFlag: true, phaseOffset: 0.0, scale: 1.0, jumpAmp: 7 },
    { role: 'tikuluak', shirt: '#7c2d12', accent: '#facc15', hat: '#b91c1c', skin: '#e09f5a', hasFlag: false, phaseOffset: 1.1, scale: 0.96, jumpAmp: 5 },
    { role: 'kid', shirt: '#eab308', accent: '#18181b', hat: '#18181b', skin: '#d97706', hasFlag: true, phaseOffset: 2.1, scale: 0.78, jumpAmp: 10 },
    { role: 'gandang', shirt: '#18181b', accent: '#dc2626', hat: '#eab308', skin: '#c27029', hasFlag: false, phaseOffset: 3.0, scale: 1.03, jumpAmp: 5 },
    { role: 'songket-flag', shirt: '#047857', accent: '#fbbf24', hat: '#18181b', skin: '#d97706', hasFlag: true, phaseOffset: 3.9, scale: 0.98, jumpAmp: 8 },
    { role: 'uni-selendang', shirt: '#991b1b', accent: '#fde047', hat: '#18181b', skin: '#e09f5a', hasFlag: false, phaseOffset: 4.7, scale: 0.95, jumpAmp: 6 },
    { role: 'tuo-itiak', shirt: '#1f2937', accent: '#eab308', hat: '#18181b', skin: '#d48c46', hasFlag: false, phaseOffset: 5.4, scale: 1.06, jumpAmp: 4 },
    { role: 'youth-flag', shirt: '#1d4ed8', accent: '#facc15', hat: '#18181b', skin: '#d97706', hasFlag: true, phaseOffset: 6.1, scale: 0.93, jumpAmp: 9 },
  ]);

  function num(val, fallback = 0) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function clamp(val, min, max, fallback = min) {
    const n = num(val, fallback);
    return Math.max(min, Math.min(max, n));
  }

  function safeColor(color, fallback) {
    if (typeof color !== 'string') return fallback;
    const trimmed = color.trim();
    return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(trimmed) ? trimmed : fallback;
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    const sx = num(x);
    const sy = num(y);
    const sw = Math.max(0, num(w));
    const sh = Math.max(0, num(h));
    const sr = Math.min(Math.max(0, num(r)), sw * 0.5, sh * 0.5);
    ctx.beginPath();
    ctx.moveTo(sx + sr, sy);
    ctx.lineTo(sx + sw - sr, sy);
    ctx.quadraticCurveTo(sx + sw, sy, sx + sw, sy + sr);
    ctx.lineTo(sx + sw, sy + sh - sr);
    ctx.quadraticCurveTo(sx + sw, sy + sh, sx + sw - sr, sy + sh);
    ctx.lineTo(sx + sr, sy + sh);
    ctx.quadraticCurveTo(sx, sy + sh, sx, sy + sh - sr);
    ctx.lineTo(sx, sy + sr);
    ctx.quadraticCurveTo(sx, sy, sx + sr, sy);
    ctx.closePath();
  }

  function drawMarawaBanner(ctx, x, y, width, height) {
    const sx = num(x);
    const sy = num(y);
    const sw = Math.max(0, num(width));
    const sh = Math.max(0, num(height));
    const stripeW = sw / 3;
    ctx.fillStyle = MARAWA_COLORS.black;
    ctx.fillRect(sx, sy, stripeW, sh);
    ctx.fillStyle = MARAWA_COLORS.red;
    ctx.fillRect(sx + stripeW, sy, stripeW, sh);
    ctx.fillStyle = MARAWA_COLORS.yellow;
    ctx.fillRect(sx + stripeW * 2, sy, stripeW, sh);
  }

  /** Draw a rippling vertical 3-color Marawa flag (Hitam - Merah - Kuning). */
  function drawWavingMarawaFlag(ctx, x, y, width, height, animTime, phaseOffset = 0) {
    const sx = num(x);
    const sy = num(y);
    const sw = Math.max(3, num(width));
    const sh = Math.max(3, num(height));
    const t = num(animTime, 0);
    const phase = num(phaseOffset, 0);
    const stripeW = sw / 3;
    const colors = [MARAWA_COLORS.black, MARAWA_COLORS.red, MARAWA_COLORS.yellow];

    for (let i = 0; i < 3; i += 1) {
      const waveY = Math.sin(t * 7.5 + phase + i * 0.95) * Math.max(1.2, sh * 0.08);
      ctx.fillStyle = colors[i];
      ctx.fillRect(sx + i * stripeW, sy + waveY, stripeW + 0.5, sh);
    }
  }

  /** Draw repeating triangular Pucuak Rabuang bamboo-shoot motif trim. */
  function drawPucuakRabuangTrim(ctx, x, y, width, height, color = '#eab308') {
    const sx = num(x);
    const sy = num(y);
    const sw = Math.max(8, num(width));
    const sh = Math.max(4, num(height));
    const step = Math.max(8, sh * 1.35);
    const count = Math.max(1, Math.floor(sw / step));
    const triW = sw / count;

    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < count; i += 1) {
      const tx = sx + i * triW;
      ctx.moveTo(tx, sy + sh);
      ctx.lineTo(tx + triW * 0.5, sy);
      ctx.lineTo(tx + triW, sy + sh);
    }
    ctx.closePath();
    ctx.fill();
  }

  /** Draw asymmetric angled Minangkabau deta/saluak headdress (never round blangkon). */
  function drawMinangDeta(ctx, cx, cy, scale = 1, primaryColor = '#18181b', trimColor = '#eab308') {
    const s = Math.max(0.4, num(scale, 1));
    ctx.save();
    ctx.translate(num(cx), num(cy));
    ctx.scale(s, s);

    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.moveTo(-11, 2);
    ctx.lineTo(-9, -6);
    ctx.lineTo(-4, -14);
    ctx.lineTo(12, -9);
    ctx.lineTo(10, 2);
    ctx.closePath();
    ctx.fill();

    // Angled fold ridge & gold songket accent stripe
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-9, -2);
    ctx.lineTo(10, -7);
    ctx.moveTo(-5, -10);
    ctx.lineTo(6, -10);
    ctx.stroke();
    ctx.restore();
  }

  /** Draw curved horned Minangkabau tikuluak tanduak headdress. */
  function drawTikuluak(ctx, cx, cy, scale = 1, primaryColor = '#b91c1c', trimColor = '#facc15') {
    const s = Math.max(0.4, num(scale, 1));
    ctx.save();
    ctx.translate(num(cx), num(cy));
    ctx.scale(s, s);

    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    ctx.moveTo(-13, -7);
    ctx.quadraticCurveTo(-5, -1, 0, -4);
    ctx.quadraticCurveTo(5, -1, 13, -7);
    ctx.lineTo(9, 2);
    ctx.lineTo(-9, 2);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-11, -5);
    ctx.quadraticCurveTo(0, 0, 11, -5);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * 1280x720 Canvas 2D renderer for Pacu Itiak Turbo (Payakumbuh & Lembah Harau).
   */
  class RaceRenderer {
    constructor(canvasOrCtx, options = {}) {
      this._canvas = null;
      this._ctx = null;

      if (canvasOrCtx) {
        if (typeof canvasOrCtx.getContext === 'function') {
          this._canvas = canvasOrCtx;
          this._ctx = canvasOrCtx.getContext('2d');
        } else if (typeof canvasOrCtx.fillRect === 'function') {
          this._ctx = canvasOrCtx;
        }
      }

      this.viewport = {
        width: num(options.width, VIEWPORT.width),
        height: num(options.height, VIEWPORT.height),
        groundY: num(options.groundY, VIEWPORT.groundY),
        ceilingY: num(options.ceilingY, VIEWPORT.ceilingY),
        pixelsPerMeter: num(options.pixelsPerMeter, VIEWPORT.pixelsPerMeter),
      };
    }

    setContext(canvasOrCtx) {
      if (!canvasOrCtx) return;
      if (typeof canvasOrCtx.getContext === 'function') {
        this._canvas = canvasOrCtx;
        this._ctx = canvasOrCtx.getContext('2d');
      } else if (typeof canvasOrCtx.fillRect === 'function') {
        this._ctx = canvasOrCtx;
      }
    }

    /** Convert world meter coordinate to screen X pixel. */
    worldToScreenX(worldMeters, cameraX) {
      return 220 + (num(worldMeters) - num(cameraX)) * this.viewport.pixelsPerMeter;
    }

    /** Convert altitude above ground (px) to screen Y pixel. */
    altitudeToScreenY(altitudePx) {
      return this.viewport.groundY - clamp(altitudePx, 0, this.viewport.groundY - 40, 0);
    }

    /** Render a full frame of the race state safely across all 5 phases. */
    render(state) {
      const ctx = this._ctx;
      if (!ctx) return false;

      const safeState = state && typeof state === 'object' ? state : {};
      const phase = typeof safeState.phase === 'string' ? safeState.phase : 'launching';
      const animTime = num(safeState.animTime, 0);
      const cameraX = num(safeState.cameraX, 0);
      const raceDistance = Math.max(100, num(safeState.raceDistance, 800));
      const weather = safeState.weather && typeof safeState.weather === 'object' ? safeState.weather : { condition: 'cerah' };
      const shakeTimer = num(safeState.screenShakeTimer, 0);
      const shakeIntensity = clamp(safeState.screenShakeIntensity, 0, 18, 0);

      const stageX = this.worldToScreenX(0, cameraX);
      ctx.save();
      if (shakeTimer > 0 && shakeIntensity > 0) {
        const shakeX = Math.sin(animTime * 68) * shakeIntensity * clamp(shakeTimer * 3, 0, 1, 1);
        const shakeY = Math.cos(animTime * 82) * shakeIntensity * 0.7 * clamp(shakeTimer * 3, 0, 1, 1);
        ctx.translate(shakeX, shakeY);
      }
      this._drawSkyAndSun(ctx, weather, animTime);
      this._drawHarauCliffs(ctx, cameraX, animTime, weather);
      this._drawRumahGadang(ctx, cameraX);
      this._drawSawahAndSpectators(ctx, cameraX, animTime, phase, stageX);
      this._drawStartStageAndPajoki(ctx, safeState, cameraX);
      this._drawFinishGate(ctx, raceDistance, cameraX, animTime);
      this._drawPickups(ctx, safeState.pickups, cameraX, animTime);
      this._drawObstacles(ctx, safeState.obstacles, cameraX, animTime);
      this._drawRacers(ctx, safeState, cameraX, animTime);
      this._drawParticles(ctx, safeState.particles, cameraX);
      this._drawFeedbackPopups(ctx, safeState.feedbackPopups, cameraX);
      this._drawWeatherOverlay(ctx, weather, animTime);
      this._drawPhaseHUD(ctx, { ...safeState, phase, animTime, raceDistance });
      ctx.restore();
      return true;
    }

    _drawSkyAndSun(ctx, weather, animTime) {
      const w = this.viewport.width;
      const h = this.viewport.height;
      const cond = WEATHER_PALETTES[weather.condition] ? weather.condition : 'cerah';
      const pal = WEATHER_PALETTES[cond];

      const grad = ctx.createLinearGradient(0, 0, 0, this.viewport.groundY);
      grad.addColorStop(0, pal.skyTop);
      grad.addColorStop(0.55, pal.skyMid);
      grad.addColorStop(1, pal.skyBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Sun / misty disc
      const sunX = 1040;
      const sunY = 105;
      ctx.save();
      ctx.globalAlpha = cond === 'gerimis' ? 0.32 : cond === 'kabut' ? 0.48 : 0.92;
      ctx.fillStyle = pal.sunColor;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.2;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 68 + Math.sin(animTime * 2) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Soft drifting clouds
      ctx.save();
      ctx.fillStyle = cond === 'gerimis' ? 'rgba(203,213,225,0.45)' : 'rgba(255,255,255,0.68)';
      for (let i = 0; i < 6; i += 1) {
        const cx = ((i * 270 - animTime * (12 + i * 2)) % (w + 220) + (w + 220)) % (w + 220) - 110;
        const cy = 65 + (i % 3) * 42;
        ctx.beginPath();
        ctx.arc(cx, cy, 26, 0, Math.PI * 2);
        ctx.arc(cx + 26, cy - 8, 32, 0, Math.PI * 2);
        ctx.arc(cx + 56, cy + 2, 24, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawHarauCliffs(ctx, cameraX, animTime, weather) {
      const w = this.viewport.width;
      const baseHorizonY = this.viewport.groundY - 45;
      const cond = WEATHER_PALETTES[weather.condition] ? weather.condition : 'cerah';
      const pal = WEATHER_PALETTES[cond];

      // Layer 1: Distant Bukit Barisan misty ridge (parallax 0.06)
      const mistStep = 420;
      const mistOffset = -((cameraX * this.viewport.pixelsPerMeter * 0.06) % mistStep + mistStep) % mistStep;
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      for (let x = mistOffset - mistStep; x < w + mistStep; x += mistStep) {
        ctx.beginPath();
        ctx.moveTo(x, baseHorizonY);
        ctx.quadraticCurveTo(x + 110, baseHorizonY - 290, x + 215, baseHorizonY - 240);
        ctx.quadraticCurveTo(x + 320, baseHorizonY - 305, x + 425, baseHorizonY);
        ctx.closePath();
        ctx.fill();
      }

      // Layer 2: Iconic Lembah Harau steep granite cliff blocks & Sarasah waterfalls (parallax 0.14)
      const backStep = 360;
      const backOffset = -((cameraX * this.viewport.pixelsPerMeter * 0.14) % backStep + backStep) % backStep;
      for (let x = backOffset - backStep; x < w + backStep; x += backStep) {
        const idx = Math.round((x - backOffset) / backStep);
        const cliffH = 225 + (Math.abs(idx) % 2) * 48;
        const topY = baseHorizonY - cliffH;

        ctx.fillStyle = pal.cliffBack;
        ctx.beginPath();
        ctx.moveTo(x, baseHorizonY);
        ctx.lineTo(x + 24, topY + 6);
        ctx.lineTo(x + 160, topY - 16);
        ctx.lineTo(x + 305, topY + 18);
        ctx.lineTo(x + 345, baseHorizonY);
        ctx.closePath();
        ctx.fill();

        // Vertical granite striations & shadow crevices
        ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
        ctx.fillRect(x + 48, topY + 16, 18, cliffH - 16);
        ctx.fillRect(x + 215, topY + 14, 24, cliffH - 14);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.fillRect(x + 106, topY + 6, 12, cliffH - 6);
        ctx.fillRect(x + 266, topY + 20, 14, cliffH - 20);

        // Tropical forest crown atop cliff plateau
        ctx.fillStyle = '#14532d';
        for (let c = 0; c < 6; c += 1) {
          ctx.beginPath();
          ctx.arc(x + 42 + c * 48, topY + 6, 22, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#15803d';
        for (let c = 0; c < 5; c += 1) {
          ctx.beginPath();
          ctx.arc(x + 62 + c * 48, topY + 2, 16, 0, Math.PI * 2);
          ctx.fill();
        }

        // Animated multi-stream Sarasah Harau waterfall + base mist
        const fallX = x + 164;
        const shimmer = Math.sin(animTime * 6 + x * 0.02) * 2;
        ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
        ctx.fillRect(fallX + shimmer, topY + 2, 9, cliffH - 2);
        ctx.fillRect(fallX + 13 + shimmer * 0.6, topY + 10, 5, cliffH - 10);
        ctx.fillStyle = 'rgba(240, 249, 255, 0.72)';
        for (let s = 0; s < 4; s += 1) {
          const dropY = topY + 12 + ((animTime * 115 + s * 46) % Math.max(40, cliffH - 24));
          ctx.fillRect(fallX + 2 + shimmer, dropY, 4, 16);
        }
        ctx.fillStyle = 'rgba(224, 242, 254, 0.38)';
        ctx.beginPath();
        ctx.arc(fallX + 6, baseHorizonY - 2, 22 + Math.sin(animTime * 4) * 3, 0, Math.PI * 2);
        ctx.fill();
      }

      // Layer 3: Nearer lush valley hills (parallax 0.26)
      const frontStep = 280;
      const frontOffset = -((cameraX * this.viewport.pixelsPerMeter * 0.26) % frontStep + frontStep) % frontStep;
      ctx.fillStyle = pal.cliffFront;
      for (let x = frontOffset - frontStep; x < w + frontStep; x += frontStep) {
        ctx.beginPath();
        ctx.moveTo(x, baseHorizonY + 12);
        ctx.quadraticCurveTo(x + 70, baseHorizonY - 96, x + 155, baseHorizonY - 62);
        ctx.quadraticCurveTo(x + 225, baseHorizonY - 106, x + 285, baseHorizonY + 12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawRumahGadang(ctx, cameraX) {
      const w = this.viewport.width;
      const baseY = this.viewport.groundY - 38;
      const spacing = 560;
      const offset = -((cameraX * this.viewport.pixelsPerMeter * 0.42) % spacing + spacing) % spacing;

      ctx.save();
      for (let x = offset - spacing; x < w + spacing; x += spacing) {
        const rx = x + 180;

        // Elevated wooden stilts (tiang) & entry steps (janjang)
        ctx.fillStyle = '#292524';
        for (const px of [-40, -14, 14, 40]) {
          ctx.fillRect(rx + px - 3, baseY - 8, 6, 14);
        }
        ctx.fillStyle = '#78350f';
        ctx.fillRect(rx - 7, baseY - 6, 14, 4);
        ctx.fillRect(rx - 9, baseY - 1, 18, 4);

        // Outward-leaning mahogany walls
        ctx.fillStyle = '#451a03';
        ctx.beginPath();
        ctx.moveTo(rx - 52, baseY - 40);
        ctx.lineTo(rx + 52, baseY - 40);
        ctx.lineTo(rx + 44, baseY - 6);
        ctx.lineTo(rx - 44, baseY - 6);
        ctx.closePath();
        ctx.fill();

        // Golden Pucuak Rabuang frieze across facade
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(rx - 49, baseY - 40, 98, 8);
        drawPucuakRabuangTrim(ctx, rx - 48, baseY - 39, 96, 6, '#eab308');

        // 4-peak curved gonjong horn roof
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.moveTo(rx - 72, baseY - 68);
        ctx.quadraticCurveTo(rx - 34, baseY - 36, rx - 16, baseY - 62);
        ctx.quadraticCurveTo(rx, baseY - 40, rx + 16, baseY - 62);
        ctx.quadraticCurveTo(rx + 34, baseY - 36, rx + 72, baseY - 68);
        ctx.lineTo(rx + 55, baseY - 36);
        ctx.lineTo(rx - 55, baseY - 36);
        ctx.closePath();
        ctx.fill();

        // Silver-gold gonjong finials
        ctx.fillStyle = '#fde047';
        for (const [tx, ty] of [
          [rx - 72, baseY - 68],
          [rx - 16, baseY - 62],
          [rx + 16, baseY - 62],
          [rx + 72, baseY - 68],
        ]) {
          ctx.beginPath();
          ctx.arc(tx, ty, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }

        // Warm glowing lattice windows
        for (const wx of [-28, -5, 18]) {
          ctx.fillStyle = '#fde047';
          ctx.fillRect(rx + wx, baseY - 27, 10, 14);
          ctx.fillStyle = '#451a03';
          ctx.fillRect(rx + wx + 4, baseY - 27, 2, 14);
        }

        // Companion traditional Rangkiang rice granary beside the Rumah Gadang
        const gx = rx + 78;
        ctx.fillStyle = '#292524';
        ctx.fillRect(gx - 12, baseY - 8, 4, 12);
        ctx.fillRect(gx + 8, baseY - 8, 4, 12);
        ctx.fillStyle = '#78350f';
        ctx.fillRect(gx - 14, baseY - 25, 28, 18);
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.moveTo(gx - 22, baseY - 39);
        ctx.quadraticCurveTo(gx, baseY - 24, gx + 22, baseY - 39);
        ctx.lineTo(gx + 16, baseY - 24);
        ctx.lineTo(gx - 16, baseY - 24);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawSawahAndSpectators(ctx, cameraX, animTime, phase = 'launching', stageX = -9999) {
      const w = this.viewport.width;
      const h = this.viewport.height;
      const gY = this.viewport.groundY;

      // Upper sawah terrace behind embankment
      ctx.fillStyle = '#4d7c0f';
      ctx.fillRect(0, gY - 40, w, 40);
      ctx.fillStyle = '#65a30d';
      ctx.fillRect(0, gY - 24, w, 12);

      // Rice stalks swaying in upper terrace
      const stalkSpacing = 36;
      const stalkOffset = -((cameraX * this.viewport.pixelsPerMeter * 0.72) % stalkSpacing + stalkSpacing) % stalkSpacing;
      ctx.strokeStyle = '#a3e635';
      ctx.lineWidth = 2;
      for (let x = stalkOffset; x < w + stalkSpacing; x += stalkSpacing) {
        const sway = Math.sin(animTime * 4 + x * 0.05) * 4;
        ctx.beginPath();
        ctx.moveTo(x, gY - 6);
        ctx.lineTo(x + sway, gY - 26);
        ctx.stroke();
      }

      // Pematang sawah embankment (spectator walkway)
      ctx.fillStyle = '#78350f';
      ctx.fillRect(0, gY - 12, w, 16);
      ctx.fillStyle = '#65a30d';
      ctx.fillRect(0, gY - 15, w, 5);

      // Animated Minangkabau spectators along the pematang sawah
      const specSpacing = 82;
      const worldParallax = cameraX * this.viewport.pixelsPerMeter * 0.85;
      const firstIndex = Math.floor((worldParallax - 120) / specSpacing);
      const lastIndex = Math.ceil((worldParallax + w + 120) / specSpacing);
      const energy = phase === 'finished' ? 1.45 : phase === 'racing' || phase === 'throwing' ? 1.2 : 0.95;

      for (let idx = firstIndex; idx <= lastIndex; idx += 1) {
        const screenX = idx * specSpacing - worldParallax;
        // Clear the start platform area so spectators never overlap the 4 pajoki
        if (screenX > stageX - 175 && screenX < stageX + 55) continue;

        const tpl = SPECTATOR_TEMPLATES[((idx % SPECTATOR_TEMPLATES.length) + SPECTATOR_TEMPLATES.length) % SPECTATOR_TEMPLATES.length];
        const bob = Math.abs(Math.sin(animTime * 6.4 * energy + tpl.phaseOffset + idx * 0.7)) * tpl.jumpAmp * energy;
        const cheerArm = Math.sin(animTime * 8.5 * energy + tpl.phaseOffset + idx) * 10;
        const baseY = gY - 14 - bob;

        ctx.save();
        ctx.translate(screenX, baseY);
        ctx.scale(tpl.scale, tpl.scale);

        // Legs
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(-6, -6, 5, 8);
        ctx.fillRect(1, -6, 5, 8);

        // Torso (Taluak Balango / Baju Kurung) + Gold songket waist band
        ctx.fillStyle = tpl.shirt;
        roundedRectPath(ctx, -8, -28, 16, 22, 4);
        ctx.fill();
        ctx.fillStyle = tpl.accent;
        ctx.fillRect(-8, -13, 16, 4);

        // Selendang sash for Uni / Tikuluak archetypes
        if (tpl.role === 'tikuluak' || tpl.role === 'uni-selendang') {
          ctx.strokeStyle = tpl.accent;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(-7, -27);
          ctx.lineTo(7, -11);
          ctx.stroke();
        }

        // Gandang drum percussionist animation
        if (tpl.role === 'gandang') {
          ctx.fillStyle = '#78350f';
          roundedRectPath(ctx, -10, -18, 20, 10, 3);
          ctx.fill();
          ctx.fillStyle = '#fef3c7';
          ctx.fillRect(-10, -18, 3, 10);
          ctx.fillRect(7, -18, 3, 10);
        }

        // Cheering arms
        ctx.strokeStyle = tpl.skin;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-7, -23);
        ctx.lineTo(-14, -34 + cheerArm * 0.45);
        ctx.moveTo(7, -23);
        ctx.lineTo(14, -36 - cheerArm * 0.55);
        ctx.stroke();

        // Head
        ctx.fillStyle = tpl.skin;
        ctx.beginPath();
        ctx.arc(0, -35, 6.5, 0, Math.PI * 2);
        ctx.fill();

        // Minangkabau headwear (Tikuluak for Bundo/Uni, Deta/Saluak for men & youth)
        if (tpl.role === 'tikuluak' || tpl.role === 'uni-selendang') {
          drawTikuluak(ctx, 0, -39, 0.85, tpl.hat, tpl.accent);
        } else {
          drawMinangDeta(ctx, 0, -40, 0.72, tpl.hat, tpl.accent);
        }

        // Waving vertical 3-color Marawa flag
        if (tpl.hasFlag) {
          ctx.strokeStyle = '#fef3c7';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(14, -36 - cheerArm * 0.55);
          ctx.lineTo(18, -58 - cheerArm * 0.4);
          ctx.stroke();
          drawWavingMarawaFlag(ctx, 17, -58 - cheerArm * 0.4, 16, 11, animTime, tpl.phaseOffset + idx);
        }

        ctx.restore();
      }

      // Main foreground sawah water & mud field below groundY
      const fieldGrad = ctx.createLinearGradient(0, gY + 4, 0, h);
      fieldGrad.addColorStop(0, '#3f6212');
      fieldGrad.addColorStop(0.28, '#365314');
      fieldGrad.addColorStop(1, '#1c1917');
      ctx.fillStyle = fieldGrad;
      ctx.fillRect(0, gY + 4, w, h - (gY + 4));

      // Shimmering water ripples & rice rows in foreground
      const rowStep = 110;
      const rowOffset = -((cameraX * this.viewport.pixelsPerMeter) % rowStep + rowStep) % rowStep;
      ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
      for (let x = rowOffset; x < w + rowStep; x += rowStep) {
        ctx.fillRect(x, gY + 34, 54, 4);
        ctx.fillRect(x + 28, gY + 78, 66, 4);
        ctx.fillRect(x + 10, gY + 122, 48, 5);
      }

      // Distance meter markers every 100m on the embankment
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      for (let m = 0; m <= 900; m += 100) {
        const mx = this.worldToScreenX(m, cameraX);
        if (mx < -60 || mx > w + 60) continue;
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(mx - 1, gY - 12, 2, 16);
        ctx.fillStyle = '#fde68a';
        ctx.fillText(`${m}m`, mx, gY + 18);
      }
    }

    _getHeldDuckCoords(slot, stageX, phase, throwProgress, animTime) {
      const gY = this.viewport.groundY;
      const px = stageX - 126 + slot * 40;
      const py = gY - 22 + (slot % 2) * 3;
      let armAngle = -0.35 + Math.sin(animTime * 4 + slot) * 0.08;
      if (phase === 'throwing') {
        if (throwProgress < 0.45) {
          armAngle = -0.5 - (throwProgress / 0.45) * 1.6;
        } else {
          const releaseRatio = (throwProgress - 0.45) / 0.55;
          armAngle = -2.1 + releaseRatio * 2.55;
        }
      } else if (phase !== 'launching') {
        armAngle = 0.55 + Math.sin(animTime * 9 + slot) * 0.25;
      }
      const handX = px + 4 + Math.cos(armAngle) * 21;
      const handY = py - 48 + Math.sin(armAngle) * 21;
      return { px, py, handX, handY, armAngle };
    }

    _drawStartStageAndPajoki(ctx, state, cameraX) {
      const stageX = this.worldToScreenX(0, cameraX);
      if (stageX < -340 || stageX > this.viewport.width + 280) return;

      const gY = this.viewport.groundY;
      const phase = state.phase || 'launching';
      const throwProgress = clamp(state.throwProgress, 0, 1, 0);
      const animTime = num(state.animTime, 0);

      // Woven bamboo start platform with Pucuak Rabuang front trim
      ctx.save();
      ctx.fillStyle = '#78350f';
      roundedRectPath(ctx, stageX - 165, gY - 22, 210, 26, 5);
      ctx.fill();
      ctx.fillStyle = '#b45309';
      ctx.fillRect(stageX - 165, gY - 22, 210, 6);
      drawPucuakRabuangTrim(ctx, stageX - 158, gY - 12, 196, 8, '#eab308');

      // Bamboo support stilts & cross-braces
      ctx.fillStyle = '#451a03';
      for (const bx of [-152, -92, -32, 26]) {
        ctx.fillRect(stageX + bx, gY + 4, 10, 28);
      }

      // Start arch & twin vertical Marawa flags
      ctx.fillStyle = '#18181b';
      ctx.fillRect(stageX - 142, gY - 168, 7, 146);
      ctx.fillRect(stageX + 26, gY - 178, 8, 156);
      drawWavingMarawaFlag(ctx, stageX - 170, gY - 168, 28, 18, animTime, 0.5);
      drawWavingMarawaFlag(ctx, stageX + 34, gY - 178, 36, 22, animTime, 1.4);

      ctx.fillStyle = '#991b1b';
      roundedRectPath(ctx, stageX - 16, gY - 172, 48, 20, 4);
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('START', stageX + 8, gY - 158);

      const racers = Array.isArray(state.racers) && state.racers.length === 4 ? state.racers : [null, null, null, null];

      // Draw all 4 pajoki on the start line (back-to-front so player pajoki stands cleanly in front)
      const drawOrder = [3, 2, 1, 0];
      for (const slot of drawOrder) {
        const racer = racers[slot];
        const isPlayer = racer ? Boolean(racer.isPlayer) : slot === 0;
        const coords = this._getHeldDuckCoords(slot, stageX, phase, throwProgress, animTime);
        const px = coords.px;
        const py = coords.py;
        const armAngle = coords.armAngle;

        const tunicColor = isPlayer
          ? '#dc2626'
          : slot === 1
            ? '#1d4ed8'
            : slot === 2
              ? '#047857'
              : '#7c2d12';

        // Warm stage spotlight glow behind player's pajoki
        if (isPlayer) {
          ctx.save();
          ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
          ctx.beginPath();
          ctx.ellipse(px, py - 44, 30, 52, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        ctx.save();
        ctx.translate(px, py);

        // Subtle wind-up crouch during throwing
        if (phase === 'throwing' && throwProgress < 0.45) {
          ctx.rotate(-0.14 * (throwProgress / 0.45));
        } else if (phase === 'throwing' && throwProgress >= 0.45) {
          ctx.rotate(0.18 * (1 - (throwProgress - 0.45) / 0.55));
        }

        // Legs
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-7, -22, 6, 22);
        ctx.fillRect(2, -22, 6, 22);

        // Taluak Balango shirt + golden songket waist wrap
        ctx.fillStyle = tunicColor;
        roundedRectPath(ctx, -11, -54, 22, 34, 5);
        ctx.fill();
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-11, -28, 22, 6);
        drawPucuakRabuangTrim(ctx, -10, -28, 20, 5, '#18181b');

        // Head
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(0, -64, 9, 0, Math.PI * 2);
        ctx.fill();

        // Minangkabau angled deta/saluak (NOT Javanese blangkon)
        drawMinangDeta(ctx, 0, -68, 1.0, '#18181b', '#eab308');

        // Throwing arm
        ctx.save();
        ctx.translate(4, -48);
        ctx.rotate(armAngle);
        ctx.fillStyle = tunicColor;
        roundedRectPath(ctx, -3, -3, 22, 7, 3);
        ctx.fill();
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(20, 0.5, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Prominent marker on Player's Pajoki vs compact markers on rivals
        if (isPlayer) {
          const bounceY = Math.sin(animTime * 6) * 3;
          ctx.fillStyle = '#eab308';
          roundedRectPath(ctx, -48, -110 + bounceY, 96, 22, 6);
          ctx.fill();
          ctx.strokeStyle = '#18181b';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Downward pointer arrow
          ctx.fillStyle = '#eab308';
          ctx.beginPath();
          ctx.moveTo(-6, -88 + bounceY);
          ctx.lineTo(6, -88 + bounceY);
          ctx.lineTo(0, -81 + bounceY);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#18181b';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('PAJOKI KAMU', 0, -95 + bounceY);
        } else {
          const roleTag = racer && racer.isRival ? 'RIVAL' : `P${slot + 1}`;
          ctx.fillStyle = 'rgba(24, 24, 27, 0.72)';
          roundedRectPath(ctx, -20, -96, 40, 14, 4);
          ctx.fill();
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(roleTag, 0, -86);
        }

        ctx.restore();
      }

      ctx.restore();
    }

    _drawFinishGate(ctx, raceDistance, cameraX, animTime) {
      const fx = this.worldToScreenX(raceDistance, cameraX);
      if (fx < -160 || fx > this.viewport.width + 160) return;

      const gY = this.viewport.groundY;
      ctx.save();

      // Twin timber/bamboo archway towers
      ctx.fillStyle = '#78350f';
      ctx.fillRect(fx - 14, gY - 340, 12, 345);
      ctx.fillRect(fx + 36, gY - 340, 12, 345);

      // Pucuak Rabuang gold trim on towers
      drawPucuakRabuangTrim(ctx, fx - 14, gY - 210, 12, 8, '#eab308');
      drawPucuakRabuangTrim(ctx, fx + 36, gY - 210, 12, 8, '#eab308');

      // Curved Minang gonjong crown atop finish gate
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.moveTo(fx - 36, gY - 368);
      ctx.quadraticCurveTo(fx - 8, gY - 342, fx + 17, gY - 358);
      ctx.quadraticCurveTo(fx + 42, gY - 342, fx + 70, gY - 368);
      ctx.lineTo(fx + 54, gY - 336);
      ctx.lineTo(fx - 20, gY - 336);
      ctx.closePath();
      ctx.fill();

      // Silver-gold gonjong tips
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(fx - 36, gY - 368, 3, 0, Math.PI * 2);
      ctx.arc(fx + 70, gY - 368, 3, 0, Math.PI * 2);
      ctx.fill();

      // Marawa arch banner & border
      drawMarawaBanner(ctx, fx - 20, gY - 336, 74, 28);
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 2;
      ctx.strokeRect(fx - 20, gY - 336, 74, 28);

      // Twin waving vertical 3-color Marawa flags atop gate towers
      drawWavingMarawaFlag(ctx, fx - 44, gY - 392, 30, 22, animTime, 0.3);
      drawWavingMarawaFlag(ctx, fx + 48, gY - 392, 30, 22, animTime, 1.9);

      // Rippling vertical Marawa finish ribbon spanning the flight corridor
      for (let i = 0; i < 7; i += 1) {
        const segWave = Math.sin(animTime * 6 + i * 0.7) * 4;
        ctx.fillStyle = i % 3 === 0 ? MARAWA_COLORS.black : i % 3 === 1 ? MARAWA_COLORS.red : MARAWA_COLORS.yellow;
        ctx.fillRect(fx + 11 + segWave, gY - 304 + i * 42, 12, 34);
      }

      // Crisp FINISH plaque
      ctx.fillStyle = 'rgba(24, 24, 27, 0.86)';
      roundedRectPath(ctx, fx - 14, gY - 364, 62, 20, 5);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FINISH', fx + 17, gY - 349);
      ctx.restore();
    }

    _drawPickups(ctx, pickups, cameraX, animTime) {
      if (!Array.isArray(pickups)) return;
      for (const item of pickups) {
        if (!item || item.collected) continue;
        const sx = this.worldToScreenX(item.x, cameraX);
        if (sx < -80 || sx > this.viewport.width + 80) continue;
        const sy = this.altitudeToScreenY(item.altitude);

        ctx.save();
        if (item.type === 'updraft') {
          if (item.usedByPlayer) {
            ctx.globalAlpha = 0.28;
          }
          const baseY = Number.isFinite(item.baseAltitude) ? this.altitudeToScreenY(item.baseAltitude) : sy + 70;
          const topY = Number.isFinite(item.topAltitude) ? this.altitudeToScreenY(item.topAltitude) : sy - 70;
          const colTop = Math.min(topY, baseY);
          const colH = Math.max(80, Math.abs(baseY - topY));
          const pulse = Math.sin(animTime * 6 + num(item.x)) * 5;
          const grad = ctx.createLinearGradient(sx, colTop + colH, sx, colTop);
          grad.addColorStop(0, 'rgba(56, 189, 248, 0.05)');
          grad.addColorStop(0.5, 'rgba(125, 211, 252, 0.35)');
          grad.addColorStop(1, 'rgba(224, 242, 254, 0.05)');
          ctx.fillStyle = grad;
          ctx.fillRect(sx - 24, colTop, 48, colH);

          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = 2.5;
          for (let i = -1; i <= 1; i += 1) {
            const ry = colTop + colH * 0.5 + ((animTime * 75 + i * 34) % 90) - 45;
            ctx.beginPath();
            ctx.arc(sx + pulse * 0.4, ry, 18 - Math.abs(i) * 3, Math.PI * 1.1, Math.PI * 1.9);
            ctx.stroke();
          }
        } else {
          // Padi Emas golden rice sheaf
          const bob = Math.sin(animTime * 5 + num(item.x) * 0.2) * 5;
          ctx.translate(sx, sy + bob);
          ctx.fillStyle = 'rgba(250, 204, 21, 0.25)';
          ctx.beginPath();
          ctx.arc(0, 0, 22, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3;
          for (let a = -2; a <= 2; a += 1) {
            ctx.beginPath();
            ctx.moveTo(0, 12);
            ctx.quadraticCurveTo(a * 5, -2, a * 7, -14);
            ctx.stroke();
          }
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(-6, 3, 12, 4);
        }
        ctx.restore();
      }
    }

    _drawObstacles(ctx, obstacles, cameraX, animTime) {
      if (!Array.isArray(obstacles)) return;
      const gY = this.viewport.groundY;

      for (const obs of obstacles) {
        if (!obs) continue;
        const sx = this.worldToScreenX(obs.x, cameraX);
        if (sx < -90 || sx > this.viewport.width + 90) continue;

        ctx.save();
        if (obs.deflected) {
          const pivotY = this.altitudeToScreenY(obs.altitude);
          ctx.globalAlpha = 0.38;
          ctx.translate(sx, pivotY);
          ctx.rotate(0.55);
          ctx.translate(-sx, -pivotY);
        }
        if (obs.type === 'kite') {
          // Swaying Layangan (Minang kite obstacle)
          const swayX = Math.sin(animTime * 3.2 + num(obs.x) * 0.1) * 8;
          const sy = this.altitudeToScreenY(obs.altitude);
          ctx.strokeStyle = 'rgba(255,255,255,0.45)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(sx + swayX, sy + 18);
          ctx.lineTo(sx - 18, gY);
          ctx.stroke();

          ctx.translate(sx + swayX, sy);
          ctx.rotate(Math.sin(animTime * 3.2) * 0.12);
          ctx.fillStyle = '#dc2626';
          ctx.beginPath();
          ctx.moveTo(0, -24);
          ctx.lineTo(20, 0);
          ctx.lineTo(0, 24);
          ctx.lineTo(-20, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 2;
          ctx.stroke();

          // Kite tail ribbons
          ctx.strokeStyle = '#eab308';
          ctx.beginPath();
          ctx.moveTo(0, 24);
          ctx.quadraticCurveTo(10, 38, -6, 52);
          ctx.stroke();
        } else {
          // Orang-orangan sawah (scarecrow anchored on field)
          const sy = this.altitudeToScreenY(obs.altitude);
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.moveTo(sx, gY + 6);
          ctx.lineTo(sx, sy - 10);
          ctx.stroke();

          // Crossbar arms
          ctx.beginPath();
          ctx.moveTo(sx - 24, sy + 2);
          ctx.lineTo(sx + 24, sy + 2);
          ctx.stroke();

          // Straw coat
          ctx.fillStyle = '#d97706';
          roundedRectPath(ctx, sx - 13, sy - 6, 26, 30, 4);
          ctx.fill();

          // Caping/straw head
          ctx.fillStyle = '#fef3c7';
          ctx.beginPath();
          ctx.arc(sx, sy - 16, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#92400e';
          ctx.beginPath();
          ctx.moveTo(sx - 18, sy - 20);
          ctx.lineTo(sx, sy - 34);
          ctx.lineTo(sx + 18, sy - 20);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }

    _drawRacers(ctx, state, cameraX, animTime) {
      const racers = Array.isArray(state.racers) ? state.racers : [];
      const phase = state.phase || 'launching';
      const throwProgress = clamp(state.throwProgress, 0, 1, 0);
      const stageX = this.worldToScreenX(0, cameraX);
      const heldInHands = phase === 'launching' || (phase === 'throwing' && throwProgress < 0.45);
      // Draw NPCs first, player last so player duck stays crisp on top
      const ordered = [...racers].sort((a, b) => Number(Boolean(a && a.isPlayer)) - Number(Boolean(b && b.isPlayer)));

      for (const racer of ordered) {
        if (!racer) continue;
        let sx = this.worldToScreenX(racer.x, cameraX);
        let sy = this.altitudeToScreenY(racer.altitude);
        if (heldInHands) {
          const slot = clamp(racer.slot, 0, 3, 0);
          const hand = this._getHeldDuckCoords(slot, stageX, phase, throwProgress, animTime);
          sx = hand.handX;
          sy = hand.handY;
        }
        if (sx < -120 || sx > this.viewport.width + 120) continue;

        const primary = safeColor(racer.appearance && racer.appearance.primaryColor, racer.isPlayer ? '#1f2937' : '#334155');
        const accent = safeColor(racer.appearance && racer.appearance.accentColor, racer.isPlayer ? '#eab308' : '#38bdf8');
        const isStunned = num(racer.stunTimer, 0) > 0;
        const isEliminated = racer.status === 'eliminated';
        const isTurbo = Boolean(racer.turboActive);

        ctx.save();
        ctx.translate(sx, sy);

        // Turbo visual aura
        if (isTurbo && !isEliminated) {
          if (racer.turboEffect === 'shield') {
            ctx.strokeStyle = '#facc15';
            ctx.fillStyle = 'rgba(250, 204, 21, 0.18)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(0, 0, 32, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (racer.turboEffect === 'lift') {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.ellipse(0, 12, 26, 9, 0, 0, Math.PI * 2);
            ctx.stroke();
          } else {
            ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
            ctx.beginPath();
            ctx.moveTo(-18, -8);
            ctx.lineTo(-48 - Math.sin(animTime * 24) * 8, 0);
            ctx.lineTo(-18, 8);
            ctx.closePath();
            ctx.fill();
          }
        }

        // Tilt pitch based on vertical velocity or elimination
        const tilt = isEliminated
          ? 0.45
          : isStunned
            ? Math.sin(animTime * 26) * 0.35
            : clamp(-num(racer.vy, 0) * 0.0018, -0.42, 0.42, 0);
        ctx.rotate(tilt);

        // Duck body
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.ellipse(0, 0, 20, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Tail feathers
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.moveTo(-17, -2);
        ctx.lineTo(-27, -9);
        ctx.lineTo(-22, 4);
        ctx.closePath();
        ctx.fill();

        // Neck & head
        ctx.fillStyle = primary;
        ctx.beginPath();
        ctx.arc(16, -9, 8.5, 0, Math.PI * 2);
        ctx.fill();

        // Beak
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(23, -11);
        ctx.lineTo(33, -8);
        ctx.lineTo(23, -5);
        ctx.closePath();
        ctx.fill();

        // Eye
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(18, -11, 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#18181b';
        ctx.beginPath();
        ctx.arc(18.7, -11, 1.3, 0, Math.PI * 2);
        ctx.fill();

        // Minang accent scarf / band
        ctx.fillStyle = accent;
        ctx.fillRect(6, -5, 11, 4);

        // Animated wing
        const flapTimer = num(racer.flapAnimTimer, 0);
        const wingAngle = isEliminated
          ? 0.25
          : flapTimer > 0
            ? Math.sin(flapTimer * 32) * 0.85
            : Math.sin(animTime * 9 + num(racer.slot, 0)) * 0.25;
        ctx.save();
        ctx.translate(-2, -2);
        ctx.rotate(wingAngle);
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.ellipse(-3, -6, 12, 6, -0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Mud splatter if eliminated on sawah
        if (isEliminated) {
          ctx.fillStyle = '#57534e';
          ctx.beginPath();
          ctx.arc(-6, 7, 7, 0, Math.PI * 2);
          ctx.arc(8, 8, 6, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();

        // Stun dizzy stars above duck
        if (isStunned && !isEliminated) {
          ctx.save();
          ctx.fillStyle = '#fde047';
          for (let s = 0; s < 3; s += 1) {
            const ang = animTime * 7 + (s * Math.PI * 2) / 3;
            const starX = sx + Math.cos(ang) * 18;
            const starY = sy - 26 + Math.sin(ang) * 6;
            ctx.beginPath();
            ctx.arc(starX, starY, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Player name tag
        if (racer.isPlayer) {
          ctx.save();
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#fde047';
          ctx.fillText(racer.duckName || 'Kamu', sx, sy - 28);
          ctx.restore();
        }
      }
    }

    _drawParticles(ctx, particles, cameraX) {
      if (!Array.isArray(particles)) return;
      for (const p of particles) {
        if (!p) continue;
        const sx = p.screenSpace ? num(p.x) : this.worldToScreenX(p.x, cameraX);
        const sy = p.screenSpace ? num(p.y) : this.altitudeToScreenY(p.altitude);
        const alpha = clamp(num(p.life, 0) / Math.max(0.01, num(p.maxLife, 1)), 0, 1, 0);
        if (alpha <= 0) continue;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color || '#fde047';
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1.5, num(p.size, 4)), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawFeedbackPopups(ctx, popups, cameraX) {
      if (!Array.isArray(popups)) return;
      for (const pop of popups) {
        if (!pop || !pop.text) continue;
        const sx = this.worldToScreenX(pop.x, cameraX);
        if (sx < -160 || sx > this.viewport.width + 160) continue;
        const sy = this.altitudeToScreenY(pop.altitude);
        const alpha = clamp(num(pop.life, 0) / Math.max(0.01, num(pop.maxLife, 1)), 0, 1, 0);
        if (alpha <= 0) continue;

        const label = String(pop.text);
        const pillW = Math.max(96, label.length * 7.6 + 22);

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = 'rgba(24, 24, 27, 0.84)';
        roundedRectPath(ctx, sx - pillW * 0.5, sy - 14, pillW, 24, 8);
        ctx.fill();
        ctx.strokeStyle = pop.color || '#fde047';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = pop.color || '#fde047';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, sx, sy + 2);
        ctx.restore();
      }
    }

    _drawWeatherOverlay(ctx, weather, animTime) {
      const cond = weather.condition || 'cerah';
      const w = this.viewport.width;
      const h = this.viewport.height;

      if (cond === 'gerimis') {
        ctx.save();
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.36)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 42; i += 1) {
          const rx = ((i * 67 + animTime * 260) % (w + 60)) - 30;
          const ry = ((i * 93 + animTime * 580) % h);
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 8, ry + 18);
          ctx.stroke();
        }
        ctx.restore();
      } else if (cond === 'berangin') {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 10; i += 1) {
          const wx = w - (((animTime * 480 + i * 160) % (w + 200)) - 100);
          const wy = 110 + (i % 5) * 85;
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.lineTo(wx + 75, wy + 2);
          ctx.stroke();
        }
        ctx.restore();
      } else if (cond === 'kabut') {
        ctx.save();
        const mist = ctx.createLinearGradient(0, 120, 0, this.viewport.groundY);
        mist.addColorStop(0, 'rgba(241, 245, 249, 0.08)');
        mist.addColorStop(1, 'rgba(241, 245, 249, 0.28)');
        ctx.fillStyle = mist;
        ctx.fillRect(0, 120, w, this.viewport.groundY - 120);
        ctx.restore();
      }
    }

    _drawPhaseHUD(ctx, state) {
      const w = this.viewport.width;
      const phase = state.phase;

      // Top mini-track progress strip showing all 4 racers
      const barX = 240;
      const barY = 18;
      const barW = w - 480;
      const barH = 10;

      ctx.save();
      ctx.fillStyle = 'rgba(24, 24, 27, 0.65)';
      roundedRectPath(ctx, barX - 12, barY - 8, barW + 24, 28, 8);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      roundedRectPath(ctx, barX, barY, barW, barH, 5);
      ctx.fill();

      const racers = Array.isArray(state.racers) ? state.racers : [];
      for (const racer of racers) {
        if (!racer) continue;
        const pct = clamp(num(racer.x, 0) / Math.max(1, state.raceDistance), 0, 1, 0);
        const dotX = barX + pct * barW;
        ctx.fillStyle = racer.isPlayer ? '#eab308' : racer.isRival ? '#ef4444' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(dotX, barY + barH * 0.5, racer.isPlayer ? 7 : 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Phase-specific canvas overlays
      if (phase === 'launching') {
        const meterW = 360;
        const meterH = 26;
        const mx = (w - meterW) * 0.5;
        const my = 148;
        const meterVal = clamp(state.launchMeter, 0, 1, 0.5);

        ctx.fillStyle = 'rgba(24, 24, 27, 0.85)';
        roundedRectPath(ctx, mx - 24, my - 46, meterW + 48, 108, 14);
        ctx.fill();
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TENAGA LEMPARAN PAJOKI — TEKAN SPASI / KLIK!', w * 0.5, my - 16);

        // Meter background
        ctx.fillStyle = '#27272a';
        roundedRectPath(ctx, mx, my, meterW, meterH, 8);
        ctx.fill();

        // SEMPURNA sweet spot (0.78..0.94)
        const sweetStart = mx + meterW * 0.78;
        const sweetW = meterW * 0.16;
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(sweetStart, my + 2, sweetW, meterH - 4);

        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText('SEMPURNA', sweetStart + sweetW * 0.5, my + 44);

        // Moving pointer
        const ptrX = mx + meterVal * meterW;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ptrX - 3, my - 4, 6, meterH + 8);
      } else if (phase === 'throwing') {
        const labelMap = {
          perfect: 'LEMPARAN SEMPURNA!',
          great: 'LEMPARAN MANTAP!',
          good: 'LEMPARAN CUKUP BAIK!',
          weak: 'LEMPARAN PELAN!',
        };
        const label = labelMap[state.launchQuality] || 'BERSIAP TERBANG!';
        ctx.fillStyle = 'rgba(24, 24, 27, 0.82)';
        roundedRectPath(ctx, w * 0.5 - 200, 120, 400, 54, 12);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 22px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(label, w * 0.5, 154);
      } else if (phase === 'racing') {
        const player = racers.find((r) => r && r.isPlayer);
        if (player && num(player.stunTimer, 0) > 0) {
          ctx.fillStyle = 'rgba(220, 38, 38, 0.88)';
          roundedRectPath(ctx, w * 0.5 - 150, 62, 300, 36, 10);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 15px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`STUN RINTANGAN (${num(player.stunTimer).toFixed(1)}s)`, w * 0.5, 85);
        } else if (player && player.turboActive) {
          ctx.fillStyle = 'rgba(234, 179, 8, 0.92)';
          roundedRectPath(ctx, w * 0.5 - 140, 62, 280, 36, 10);
          ctx.fill();
          ctx.fillStyle = '#18181b';
          ctx.font = 'bold 15px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`TURBO ${String(player.turboEffect || 'speed').toUpperCase()} AKTIF!`, w * 0.5, 85);
        }
      } else if (phase === 'finished') {
        const player = racers.find((r) => r && r.isPlayer);
        const rank = player ? num(player.rank, 1) : 1;
        const timeSec = (num(state.raceTimeMs, 0) / 1000).toFixed(2);
        ctx.fillStyle = 'rgba(24, 24, 27, 0.88)';
        roundedRectPath(ctx, w * 0.5 - 230, 128, 460, 86, 14);
        ctx.fill();
        drawMarawaBanner(ctx, w * 0.5 - 230, 128, 460, 8);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 26px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`FINIS PERINGKAT #${rank}!`, w * 0.5, 168);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText(`Catatan Waktu: ${timeSec} detik`, w * 0.5, 196);
      } else if (phase === 'eliminated') {
        const player = racers.find((r) => r && r.isPlayer);
        const dist = Math.round(num(player && player.x, 0));
        ctx.fillStyle = 'rgba(127, 29, 29, 0.9)';
        roundedRectPath(ctx, w * 0.5 - 250, 128, 500, 86, 14);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 22px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TERELIMINASI — JATUH KE SAWAH!', w * 0.5, 166);
        ctx.fillStyle = '#fee2e2';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(`Jarak Ditempuh: ${dist} meter`, w * 0.5, 194);
      }

      ctx.restore();
    }
  }

  return {
    RaceRenderer,
    VIEWPORT,
    MARAWA_COLORS,
    SPECTATOR_TEMPLATES,
    WEATHER_PALETTES,
  };
});
