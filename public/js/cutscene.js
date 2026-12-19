(function attachCutsceneModule(rootFactory) {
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
    globalScope.PacuItiak.Cutscene = exported;
  }
})(function createCutsceneNamespace(scope) {
  'use strict';

  const W = 1280;
  const H = 720;
  const warnedMissingAssets = new Set();

  // ==================== EASING & TIMELINE UTILITIES ====================

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  const EASINGS = Object.freeze({
    linear: (t) => clamp(t, 0, 1),
    easeInOutCubic: (t) => {
      const x = clamp(t, 0, 1);
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
    },
    easeOutCubic: (t) => {
      const x = clamp(t, 0, 1);
      return 1 - Math.pow(1 - x, 3);
    },
    easeOutBack: (t) => {
      const x = clamp(t, 0, 1);
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
    },
    easeInOutSine: (t) => {
      const x = clamp(t, 0, 1);
      return -(Math.cos(Math.PI * x) - 1) / 2;
    },
  });

  function applyEasing(name, t) {
    const fn = EASINGS[name] || EASINGS.easeInOutCubic;
    return fn(t);
  }

  // ==================== SAFE EXISTING ASSET RESOLVER ====================

  function getRendererApi() {
    return (scope && scope.PacuItiak && scope.PacuItiak.Renderer) || null;
  }

  function getBeatsData(customBeats) {
    if (Array.isArray(customBeats) && customBeats.length > 0) return customBeats;
    const dataMod = scope && scope.PacuItiak && scope.PacuItiak.CutsceneData;
    if (dataMod && Array.isArray(dataMod.CUTSCENE_BEATS) && dataMod.CUTSCENE_BEATS.length > 0) {
      return dataMod.CUTSCENE_BEATS;
    }
    return [];
  }

  /**
   * Ambil sprite existing secara aman dari PacuItiak.Renderer.
   * Jika ID aset tidak ditemukan di SPRITE_MANIFEST, log warning 1x dan fallback aman tanpa crash.
   */
  function resolveSpriteSafe(key) {
    if (!key) return null;
    const R = getRendererApi();
    if (!R || typeof R.getSharedSpriteStore !== 'function') return null;
    const manifest = R.SPRITE_MANIFEST || {};
    if (!Object.prototype.hasOwnProperty.call(manifest, key)) {
      if (!warnedMissingAssets.has(key)) {
        warnedMissingAssets.add(key);
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn(`[Cutscene] Asset sprite ID "${key}" tidak ditemukan di SPRITE_MANIFEST — menggunakan fallback aman.`);
        }
      }
      return null;
    }
    const store = R.getSharedSpriteStore();
    const img = store && store[key];
    return img && R.isSpriteReady(img) ? img : null;
  }

  function roundedRect(ctx, x, y, w, h, r) {
    const R = getRendererApi();
    if (R && typeof R.roundedRectPath === 'function') {
      R.roundedRectPath(ctx, x, y, w, h, r);
      return;
    }
    ctx.beginPath();
    ctx.rect(x, y, w, h);
  }

  function drawMarawaFlag(ctx, x, y, w, h, t, phase) {
    const R = getRendererApi();
    if (R && typeof R.drawWavingMarawaFlag === 'function') {
      R.drawWavingMarawaFlag(ctx, x, y, w, h, t, phase);
    }
  }

  function drawPucuakTrim(ctx, x, y, w, h, color) {
    const R = getRendererApi();
    if (R && typeof R.drawPucuakRabuangTrim === 'function') {
      R.drawPucuakRabuangTrim(ctx, x, y, w, h, color);
    }
  }

  // ==================== TYPEWRITER REVEAL WITH PUNCTUATION PAUSES ====================

  function buildTypewriterSchedule(text, totalSpeakSec) {
    const str = String(text || '');
    if (!str) return { weights: [], totalWeight: 1 };
    const weights = [];
    let acc = 0;
    for (let i = 0; i < str.length; i += 1) {
      const ch = str[i];
      let w = 1.0;
      if (ch === ',' || ch === ';' || ch === ':') w = 4.2;
      else if (ch === '!' || ch === '?' || ch === '.') w = 6.0;
      else if (ch === ' ') w = 0.7;
      acc += w;
      weights.push(acc);
    }
    // Target selesai ~82% durasi bicara agar teks penuh terbaca nyaman sebelum jeda transisi
    const targetSec = Math.max(1.2, totalSpeakSec * 0.82);
    return { weights, totalWeight: Math.max(1, acc), targetSec };
  }

  function sampleTypewriterText(fullText, elapsedSec, schedule) {
    const str = String(fullText || '');
    if (!str) return { text: '', done: true };
    const progress = clamp(elapsedSec / Math.max(0.5, schedule.targetSec), 0, 1);
    const targetWeight = progress * schedule.totalWeight;
    let count = 0;
    while (count < schedule.weights.length && schedule.weights[count] <= targetWeight) {
      count += 1;
    }
    if (count === 0 && elapsedSec >= 0.03) {
      count = 1;
    }
    return {
      text: str.slice(0, count),
      done: count >= str.length,
    };
  }

  // ==================== ENVIRONMENT & HARVEST PROPS ====================

  function drawHarvestRiceSack(ctx, x, y, scale = 1, glow = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    if (glow > 0.02) {
      ctx.save();
      ctx.fillStyle = `rgba(250, 204, 21, ${0.32 * glow})`;
      ctx.beginPath();
      ctx.ellipse(0, -28, 44, 40, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(24, 24, 27, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 34, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#d6b482';
    ctx.strokeStyle = glow > 0.2 ? '#fde047' : '#451a03';
    ctx.lineWidth = glow > 0.2 ? 3.2 : 2.6;
    ctx.beginPath();
    ctx.moveTo(-26, 2);
    ctx.quadraticCurveTo(-34, -26, -20, -48);
    ctx.lineTo(20, -48);
    ctx.quadraticCurveTo(34, -26, 26, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(120, 53, 15, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-14, -36);
    ctx.quadraticCurveTo(-4, -22, -12, -6);
    ctx.moveTo(12, -34);
    ctx.quadraticCurveTo(6, -18, 14, -6);
    ctx.stroke();

    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-19, -51, 38, 6);
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-19, -51, 38, 6);

    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -54, 19, 10, 0, Math.PI, Math.PI * 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef08a';
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.ellipse(i * 5.5, -58 + Math.abs(i) * 1.4, 3, 1.8, 0.2 * i, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHarvestBasket(ctx, x, y, scale = 1, glow = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    if (glow > 0.02) {
      ctx.save();
      ctx.fillStyle = `rgba(250, 204, 21, ${0.34 * glow})`;
      ctx.beginPath();
      ctx.ellipse(0, -24, 46, 36, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(24, 24, 27, 0.24)';
    ctx.beginPath();
    ctx.ellipse(0, 3, 36, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 3.2;
    for (let i = -4; i <= 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 5, -24);
      ctx.quadraticCurveTo(i * 9, -46, i * 11, -56 + Math.abs(i) * 2.5);
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.ellipse(i * 11, -56 + Math.abs(i) * 2.5, 5, 2.5, i * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#b45309';
    ctx.strokeStyle = glow > 0.2 ? '#fde047' : '#451a03';
    ctx.lineWidth = glow > 0.2 ? 3.0 : 2.4;
    ctx.beginPath();
    ctx.moveTo(-30, -28);
    ctx.lineTo(30, -28);
    ctx.lineTo(22, 2);
    ctx.lineTo(-22, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-27, -18);
    ctx.lineTo(27, -18);
    ctx.moveTo(-24, -8);
    ctx.lineTo(24, -8);
    ctx.stroke();
    ctx.restore();
  }

  function drawPadiSheafProp(ctx, x, y, scale = 1, rot = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 4.5;
    for (let a = -2; a <= 2; a += 1) {
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.quadraticCurveTo(a * 4.5, -2, a * 7, -16);
      ctx.stroke();
    }
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.8;
    for (let a = -2; a <= 2; a += 1) {
      ctx.beginPath();
      ctx.moveTo(0, 11);
      ctx.quadraticCurveTo(a * 4.5, -2, a * 7, -15);
      ctx.stroke();
    }
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-7, 2, 14, 5);
    ctx.restore();
  }

  function drawRangkiang(ctx, x, y, scale = 1, t = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    ctx.fillStyle = '#451a03';
    ctx.fillRect(-38, -56, 9, 58);
    ctx.fillRect(29, -56, 9, 58);
    ctx.fillRect(-8, -52, 8, 54);

    ctx.fillStyle = '#7c2d12';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-48, -118);
    ctx.lineTo(48, -118);
    ctx.lineTo(38, -52);
    ctx.lineTo(-38, -52);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    drawPucuakTrim(ctx, -38, -66, 76, 10, '#eab308');

    ctx.fillStyle = '#facc15';
    ctx.fillRect(-10, -100, 20, 22);
    ctx.strokeStyle = '#1c1917';
    ctx.strokeRect(-10, -100, 20, 22);

    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.moveTo(-76, -166);
    ctx.quadraticCurveTo(-24, -124, 0, -138);
    ctx.quadraticCurveTo(24, -124, 76, -166);
    ctx.lineTo(54, -114);
    ctx.lineTo(-54, -114);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(-76, -166, 3.5, 0, Math.PI * 2);
    ctx.arc(76, -166, 3.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(68, 2);
    ctx.lineTo(68, -126);
    ctx.stroke();
    drawMarawaFlag(ctx, 70, -124, 34, 22, t, 0.8);

    ctx.restore();
  }

  function drawGoldenSawahBackdrop(ctx, t) {
    const sky = ctx.createLinearGradient(0, 0, 0, 400);
    sky.addColorStop(0, '#0284c7');
    sky.addColorStop(0.5, '#38bdf8');
    sky.addColorStop(0.82, '#fde68a');
    sky.addColorStop(1, '#fef3c7');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    const sunX = 980;
    const sunY = 128;
    ctx.save();
    ctx.translate(sunX, sunY);
    ctx.rotate(t * 0.08);
    ctx.fillStyle = 'rgba(254, 240, 138, 0.16)';
    for (let i = 0; i < 12; i += 1) {
      ctx.rotate((Math.PI * 2) / 12);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-20, -280);
      ctx.lineTo(20, -280);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (let i = 0; i < 5; i += 1) {
      const cx = ((i * 290 + t * (9 + i * 2)) % (W + 240)) - 120;
      const cy = 78 + (i % 3) * 34;
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.arc(cx + 26, cy - 8, 30, 0, Math.PI * 2);
      ctx.arc(cx + 56, cy + 2, 22, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#47766b';
    ctx.beginPath();
    ctx.moveTo(0, 385);
    ctx.quadraticCurveTo(180, 210, 360, 290);
    ctx.quadraticCurveTo(560, 215, 760, 305);
    ctx.quadraticCurveTo(960, 185, 1180, 270);
    ctx.lineTo(W, 385);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2d6a4f';
    ctx.beginPath();
    ctx.moveTo(0, 415);
    ctx.quadraticCurveTo(220, 330, 460, 370);
    ctx.quadraticCurveTo(780, 320, 1080, 365);
    ctx.lineTo(W, 415);
    ctx.closePath();
    ctx.fill();

    drawRangkiang(ctx, 1080, 430, 0.92, t);
    drawRangkiang(ctx, 170, 422, 0.68, t + 1.4);

    // Reuse item-scarecrow.png yang sudah ada di proyek sebagai penjaga sawah panen!
    const scarecrowImg = resolveSpriteSafe('scarecrow');
    if (scarecrowImg) {
      ctx.save();
      ctx.translate(892, 476);
      ctx.rotate(Math.sin(t * 1.8) * 0.035);
      const sh = 92;
      const sw = sh * (scarecrowImg.naturalWidth / Math.max(1, scarecrowImg.naturalHeight));
      ctx.drawImage(scarecrowImg, -sw * 0.5, -sh, sw, sh);
      ctx.restore();
    }

    const riceGrad = ctx.createLinearGradient(0, 390, 0, 620);
    riceGrad.addColorStop(0, '#eab308');
    riceGrad.addColorStop(0.45, '#facc15');
    riceGrad.addColorStop(0.8, '#ca8a04');
    riceGrad.addColorStop(1, '#854d0e');
    ctx.fillStyle = riceGrad;
    ctx.fillRect(0, 395, W, 240);

    ctx.fillStyle = '#4d7c0f';
    ctx.fillRect(0, 420, W, 12);
    ctx.fillStyle = '#3f6212';
    ctx.fillRect(0, 476, W, 16);

    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = 2;
    for (let row = 0; row < 3; row += 1) {
      const baseY = 442 + row * 48;
      for (let x = 16; x < W; x += 26) {
        const sway = Math.sin(t * 3.2 + x * 0.04 + row) * 5;
        ctx.beginPath();
        ctx.moveTo(x, baseY + 18);
        ctx.quadraticCurveTo(x + sway * 0.5, baseY + 2, x + sway, baseY - 12);
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.ellipse(x + sway, baseY - 13, 4.5, 2.2, 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const pathGrad = ctx.createLinearGradient(0, 540, 0, H);
    pathGrad.addColorStop(0, '#65a30d');
    pathGrad.addColorStop(0.22, '#a16207');
    pathGrad.addColorStop(0.55, '#d6b482');
    pathGrad.addColorStop(1, '#92400e');
    ctx.fillStyle = pathGrad;
    ctx.fillRect(0, 540, W, H - 540);

    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(64, 565);
    ctx.lineTo(64, 412);
    ctx.moveTo(1214, 565);
    ctx.lineTo(1214, 412);
    ctx.stroke();
    drawMarawaFlag(ctx, 66, 414, 38, 24, t, 0.2);
    drawMarawaFlag(ctx, 1174, 414, 38, 24, t, 1.8);
  }

  function drawArenaBackdrop(ctx) {
    const bgImg = resolveSpriteSafe('bgHarau');
    const sky = ctx.createLinearGradient(0, 0, 0, 165);
    sky.addColorStop(0, '#38bdf8');
    sky.addColorStop(1, '#7dd3fc');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(1055, 76, 36, 0, Math.PI * 2);
    ctx.fill();

    if (bgImg) {
      const bgH = 608;
      const bgY = H - bgH;
      const ratio = bgH / Math.max(1, bgImg.naturalHeight);
      const bgW = Math.max(W, Math.round(bgImg.naturalWidth * ratio));
      ctx.drawImage(bgImg, 0, bgY, bgW, bgH);
    } else {
      ctx.fillStyle = '#4d7c0f';
      ctx.fillRect(0, 420, W, 300);
    }

    ctx.save();
    ctx.fillStyle = 'rgba(153, 27, 27, 0.92)';
    roundedRect(ctx, 210, 386, 128, 24, 6);
    ctx.fill();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ALEK PACU ITIAK', 274, 402);
    ctx.restore();
  }

  function drawCelebrationPetals(ctx, t) {
    const colors = ['#fde047', '#ef4444', '#ffffff', '#f97316', '#4ade80'];
    ctx.save();
    for (let i = 0; i < 24; i += 1) {
      const px = ((i * 89 + t * (28 + (i % 5) * 11)) % (W + 40)) - 20;
      const py = ((i * 53 + t * (42 + (i % 4) * 14)) % (H - 120)) + 40;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * 2.5 + i);
      ctx.fillStyle = colors[i % colors.length];
      ctx.globalAlpha = 0.72;
      ctx.fillRect(-4, -2, 8, 4);
      ctx.restore();
    }
    ctx.restore();
  }

  // ==================== FACE OVERLAYS (EYE BLINK, HAPPY SQUINT, LIP-FLAP) ====================

  function resolveBeatEmotion(emotions, elapsed, estDur) {
    if (!emotions) return 'smile';
    if (elapsed < 0.38) return emotions.pre || 'smile';
    if (elapsed > Math.max(1.2, estDur - 0.55)) return emotions.post || emotions.active || 'smile';
    return emotions.active || 'excited_talk';
  }

  function isEyeBlinking(t, phase) {
    const cycle = (t + phase * 0.7) % 3.8;
    return cycle > 3.64 && cycle < 3.77;
  }

  function drawFacialMicroExpression(ctx, opts) {
    const { dw, dh, mouthYNorm, eyeYNorm, skinColor, emotion, talking, t, phase } = opts;

    // 1. Eye Blink / Happy Arched Eyes (^ ^) — tetap memakai warna kulit yang disampel dari sprite!
    const blinking = isEyeBlinking(t, phase);
    const happyEyes = emotion === 'happy_squint' || emotion === 'joy_shout';
    if (blinking || happyEyes) {
      const ey = -dh + eyeYNorm * dh;
      const exOff = dw * 0.145;
      const erx = dw * 0.088;
      const ery = dh * 0.044;

      ctx.save();
      // Tutup pupil asli sebentar dengan warna kulit sprite
      ctx.fillStyle = skinColor;
      ctx.beginPath();
      ctx.ellipse(-exOff, ey, erx, ery, 0, 0, Math.PI * 2);
      ctx.ellipse(exOff, ey, erx, ery, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = Math.max(1.8, dw * 0.026);
      ctx.lineCap = 'round';
      if (happyEyes && !blinking) {
        // Mata tersenyum melengkung ceria (^ ^)
        ctx.beginPath();
        ctx.arc(-exOff, ey + ery * 0.35, erx * 0.72, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(exOff, ey + ery * 0.35, erx * 0.72, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      } else {
        // Kedipan mata natural (-)
        ctx.beginPath();
        ctx.moveTo(-exOff - erx * 0.65, ey + 1);
        ctx.quadraticCurveTo(-exOff, ey + 3, -exOff + erx * 0.65, ey + 1);
        ctx.moveTo(exOff - erx * 0.65, ey + 1);
        ctx.quadraticCurveTo(exOff, ey + 3, exOff + erx * 0.65, ey + 1);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2. Lip-Flap & Ekspresi Mulut Bertahap
    const showOpenMouth =
      talking ||
      emotion === 'joy_shout' ||
      emotion === 'excited_talk' ||
      emotion === 'proud_announce' ||
      emotion === 'amazed_smile';

    if (showOpenMouth) {
      const mx = 0;
      const my = -dh + mouthYNorm * dh;
      // Ritme lip-flap bicara organik (2 harmonik sinus agar tidak monoton)
      const talkSyllable = Math.abs(Math.sin(t * 13.5 + phase) * 0.65 + Math.sin(t * 7.2 + phase * 2) * 0.35);
      const pulse = talking ? 0.35 + 0.75 * talkSyllable : 0.78 + 0.16 * Math.abs(Math.sin(t * 6 + phase));

      ctx.save();
      ctx.fillStyle = skinColor;
      ctx.beginPath();
      ctx.ellipse(mx, my, dw * 0.095, dh * 0.026, 0, 0, Math.PI * 2);
      ctx.fill();

      const rx = dw * (emotion === 'joy_shout' ? 0.074 : 0.064);
      const ry = dh * 0.034 * pulse;
      ctx.fillStyle = '#3b1219';
      ctx.beginPath();
      ctx.ellipse(mx, my + dh * 0.004, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.ellipse(mx, my + dh * 0.015 * pulse, rx * 0.58, ry * 0.44, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = Math.max(1.3, dw * 0.022);
      ctx.beginPath();
      ctx.ellipse(mx, my + dh * 0.004, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ==================== EXPRESSIVE RIGGED CHARACTER RENDERERS ====================

  function applyFocusStyling(ctx, focusMode, cb) {
    // focusMode: 'active' (highlight + rim glow), 'dim' (desaturate/dim listener), 'normal'
    ctx.save();
    if (focusMode === 'dim') {
      try {
        ctx.filter = 'brightness(0.72) saturate(0.65)';
      } catch {}
    } else if (focusMode === 'active') {
      ctx.shadowColor = 'rgba(250, 204, 21, 0.62)';
      ctx.shadowBlur = 18;
    }
    try {
      cb();
    } finally {
      try { ctx.filter = 'none'; } catch {}
      ctx.restore();
    }
  }

  function drawExpressiveNpc(ctx, opts) {
    const {
      x, y, scale = 1.45, npcKey = 'npc1',
      gesture = 'idle', emotion = 'smile', reaction = null,
      talking = false, focusMode = 'normal',
      facing = 1, hasFlag = false, t = 0, phase = 0,
    } = opts;
    const R = getRendererApi();
    const img = resolveSpriteSafe(npcKey);
    if (!img) return;
    const rig = R && typeof R.getRiggedNpcLayers === 'function' ? R.getRiggedNpcLayers(npcKey, img) : null;

    // Turn-based scale focus (active speaker sedikit membesar, listener sedikit mengecil)
    const focusScale = focusMode === 'active' ? 1.07 : focusMode === 'dim' ? 0.94 : 1.0;
    const effScale = scale * focusScale;

    // Breathing & micro-movement squash/stretch (dipisah dari gesture tangan & mulut!)
    const breath = Math.sin(t * 2.6 + phase);
    const wave = Math.sin(t * 7.2 + phase);
    let bodyBob = 0;
    let bodyLean = breath * 0.015;
    let squashY = 1 + breath * 0.015;
    let squashX = 1 - breath * 0.01;
    let liftPropOffset = 0;

    if (gesture === 'celebrate_high' || gesture === 'lift_harvest') {
      const hop = Math.abs(Math.sin(t * 5.8 + phase));
      bodyBob = hop * 8;
      squashY = 1 + (hop - 0.5) * 0.06;
      squashX = 1 / squashY;
      bodyLean = wave * 0.045;
      liftPropOffset = -hop * 10;
    } else if (gesture === 'point_harvest') {
      // Condong penuh semangat menunjuk hasil panen di samping
      bodyBob = Math.abs(Math.sin(t * 4.4 + phase)) * 3.5;
      bodyLean = -0.055 + Math.sin(t * 5.2 + phase) * 0.035;
    } else if (reaction === 'micro_nod') {
      bodyBob = Math.max(0, Math.sin(t * 4.2 + phase)) * 2.8;
      bodyLean = Math.sin(t * 4.2 + phase) * 0.04;
    } else if (reaction === 'amazed_smile') {
      bodyBob = Math.abs(Math.sin(t * 5.4 + phase)) * 5.5;
      squashY = 1 + Math.sin(t * 5.4 + phase) * 0.03;
      squashX = 1 / squashY;
    } else if (reaction === 'cheer_echo') {
      bodyBob = Math.abs(Math.sin(t * 6.5 + phase)) * 7;
      bodyLean = wave * 0.05;
    } else if (reaction === 'listen_tilt') {
      bodyLean = 0.045 + breath * 0.015;
    }

    const dh = 104 * effScale;
    const dw = dh * (img.naturalWidth / Math.max(1, img.naturalHeight));

    ctx.save();
    // Soft spotlight halo di kaki speaker aktif
    if (focusMode === 'active') {
      const halo = ctx.createRadialGradient(x, y - dh * 0.42, 10, x, y - dh * 0.42, dw * 1.15);
      halo.addColorStop(0, 'rgba(254, 240, 138, 0.28)');
      halo.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y - dh * 0.42, dw * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(24, 24, 27, 0.26)';
    ctx.beginPath();
    ctx.ellipse(x, y, 22 * effScale, 6.5 * effScale, 0, 0, Math.PI * 2);
    ctx.fill();

    applyFocusStyling(ctx, focusMode, () => {
      ctx.translate(x, y - bodyBob);
      ctx.rotate(bodyLean);
      ctx.scale(facing * squashX, squashY);

      if (!rig || (gesture === 'idle' && !reaction)) {
        ctx.drawImage(img, -dw * 0.5, -dh, dw, dh);
      } else {
        let leftRot = breath * 0.05;
        let rightRot = -breath * 0.05;

        if (gesture === 'celebrate_high' || reaction === 'cheer_echo') {
          leftRot = 2.25 + wave * 0.25;
          rightRot = -2.25 - wave * 0.25;
        } else if (gesture === 'lift_harvest') {
          // Kedua tangan terangkat memegang & menimang ikatan padi emas hasil panen!
          leftRot = 1.95 + Math.sin(t * 5.8 + phase) * 0.16;
          rightRot = -1.95 - Math.sin(t * 5.8 + phase) * 0.16;
        } else if (gesture === 'point_harvest') {
          // Tangan kiri menunjuk karung panen di belakang/samping, tangan kanan mengayun bicara ke Pak Tuo!
          leftRot = 1.65 + Math.sin(t * 5.2 + phase) * 0.22;
          rightRot = -1.25 + Math.sin(t * 9.5 + phase) * 0.34;
        } else if (gesture === 'right_up') {
          leftRot = 0.08 + breath * 0.04;
          rightRot = -2.25 + wave * 0.24;
        } else if (gesture === 'wave_alt') {
          leftRot = 1.25 + wave * 0.95;
          rightRot = -1.25 + wave * 0.95;
        } else if (reaction === 'amazed_smile') {
          leftRot = 1.2 + Math.abs(wave) * 0.35;
          rightRot = -1.2 - Math.abs(wave) * 0.35;
        } else if (reaction === 'micro_nod') {
          leftRot = 0.15 + breath * 0.06;
          rightRot = -0.35 - Math.max(0, Math.sin(t * 4.2 + phase)) * 0.22;
        }

        const drawArm = (armCanvas, pivX, pivY, rot) => {
          ctx.save();
          ctx.translate(pivX, pivY);
          ctx.rotate(rot);
          ctx.drawImage(armCanvas, -pivX - dw * 0.5, -pivY - dh, dw, dh);
          ctx.restore();
        };
        drawArm(rig.leftArm, -dw * 0.5 + rig.leftPivotX * dw, -dh + rig.leftPivotY * dh, leftRot);
        drawArm(rig.rightArm, -dw * 0.5 + rig.rightPivotX * dw, -dh + rig.rightPivotY * dh, rightRot);
        ctx.drawImage(rig.body, -dw * 0.5, -dh, dw, dh);
      }

      // Jika gesture 'lift_harvest', tampilkan ikatan padi emas diangkat gembira di atas kepala!
      if (gesture === 'lift_harvest') {
        drawPadiSheafProp(ctx, 0, -dh * 1.04 + liftPropOffset, effScale * 0.95, wave * 0.12);
      }

      drawFacialMicroExpression(ctx, {
        dw,
        dh,
        mouthYNorm: 0.344,
        eyeYNorm: 0.275,
        skinColor: rig ? rig.skinColor : '#e6c2a0',
        emotion,
        talking,
        t,
        phase,
      });

      if (hasFlag) {
        const fx = dw * 0.38;
        const fy = -dh * 0.75 - wave * 4;
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(fx, fy + 16);
        ctx.lineTo(fx + 6, fy - 26);
        ctx.stroke();
        drawMarawaFlag(ctx, fx + 5, fy - 26, 22, 14, t, phase);
      }
    });

    ctx.restore();
  }

  function drawExpressivePajoki(ctx, opts) {
    const {
      x, y, scale = 1.25, pajokiKey = 'pajoki1',
      swing = -0.35, gesture = 'idle', emotion = 'smile', reaction = null,
      talking = false, cheering = false, focusMode = 'normal',
      facing = 1, t = 0, phase = 0,
    } = opts;
    const R = getRendererApi();
    const img = resolveSpriteSafe(pajokiKey);
    if (!img) return;
    const rig = R && typeof R.getRiggedPajokiLayers === 'function' ? R.getRiggedPajokiLayers(pajokiKey, img) : null;

    const focusScale = focusMode === 'active' ? 1.07 : focusMode === 'dim' ? 0.94 : 1.0;
    const effScale = scale * focusScale;

    const breath = Math.sin(t * 2.4 + phase);
    const wave = Math.sin(t * 7.4 + phase);
    const dh = 126 * effScale;
    const dw = dh * (img.naturalWidth / Math.max(1, img.naturalHeight));

    let lean = clamp(swing * 0.14, -0.18, 0.22);
    let bodyBob = 0;
    let squashY = 1 + breath * 0.013;
    let squashX = 1 - breath * 0.008;

    if (cheering || reaction === 'cheer_echo') {
      bodyBob = Math.abs(wave) * 6;
      squashY = 1 + Math.abs(wave) * 0.03;
      squashX = 1 / squashY;
      lean = wave * 0.04;
    } else if (gesture === 'invite_grand') {
      bodyBob = Math.abs(Math.sin(t * 4.5 + phase)) * 4;
      lean = 0.05 + Math.sin(t * 5.2 + phase) * 0.035;
    } else if (reaction === 'glance_prop') {
      // Melirik & mengangguk kagum ke arah karung padi yang ditunjuk Uda Petani
      lean = -0.05 + Math.sin(t * 3.6 + phase) * 0.035;
      bodyBob = Math.max(0, Math.sin(t * 3.6 + phase)) * 2.5;
    }

    ctx.save();
    if (focusMode === 'active') {
      const halo = ctx.createRadialGradient(x, y - dh * 0.45, 10, x, y - dh * 0.45, dw * 1.25);
      halo.addColorStop(0, 'rgba(254, 240, 138, 0.3)');
      halo.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y - dh * 0.45, dw * 1.25, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(24, 24, 27, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, 24 * effScale, 7 * effScale, 0, 0, Math.PI * 2);
    ctx.fill();

    applyFocusStyling(ctx, focusMode, () => {
      ctx.translate(x + swing * 5 * effScale * facing, y - bodyBob);
      ctx.scale(facing * squashX, squashY);
      ctx.rotate(lean);

      if (rig) {
        let rightRot = R && typeof R.computePajokiThrowArmRot === 'function' ? R.computePajokiThrowArmRot(swing) : -0.8;
        let leftRot = 0.18 + Math.max(-0.5, swing) * 0.55;

        if (cheering || reaction === 'cheer_echo') {
          rightRot = -2.22 + wave * 0.25;
          leftRot = 2.22 - wave * 0.25;
        } else if (gesture === 'invite_grand') {
          rightRot = -1.78 + Math.sin(t * 6.5 + phase) * 0.32;
          leftRot = 0.55 + Math.sin(t * 4.5 + phase) * 0.18;
        } else if (reaction === 'glance_prop') {
          rightRot = -0.55 + breath * 0.12;
          leftRot = 0.14 + breath * 0.08;
        } else if (talking) {
          rightRot = -1.35 + Math.sin(t * 9 + phase) * 0.32;
          leftRot = 0.22 + wave * 0.12;
        }

        const drawArm = (armCanvas, pivX, pivY, rot) => {
          ctx.save();
          ctx.translate(pivX, pivY);
          ctx.rotate(rot);
          ctx.drawImage(armCanvas, -pivX - dw * 0.5, -pivY - dh, dw, dh);
          ctx.restore();
        };
        drawArm(rig.leftArm, -dw * 0.5 + rig.leftPivotX * dw, -dh + rig.leftPivotY * dh, leftRot);
        ctx.drawImage(rig.body, -dw * 0.5, -dh, dw, dh);
        drawArm(rig.rightArm, -dw * 0.5 + rig.rightPivotX * dw, -dh + rig.rightPivotY * dh, rightRot);
      } else {
        ctx.drawImage(img, -dw * 0.5, -dh, dw, dh);
      }

      drawFacialMicroExpression(ctx, {
        dw,
        dh,
        mouthYNorm: 0.325,
        eyeYNorm: 0.26,
        skinColor: '#e5bfa0',
        emotion: cheering ? 'happy_squint' : emotion,
        talking,
        t,
        phase,
      });
    });

    ctx.restore();
  }

  function drawFlappingDuck(ctx, opts) {
    const { x, y, width = 94, spriteKey = 'itik1', flapPhase = 0, tilt = 0 } = opts;
    const R = getRendererApi();
    const img = resolveSpriteSafe(spriteKey);
    if (!img) return;
    const rig = R && typeof R.getRiggedDuckLayers === 'function' ? R.getRiggedDuckLayers(spriteKey, img) : null;
    const drawW = width;
    const drawH = drawW * (img.naturalHeight / Math.max(1, img.naturalWidth));

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);

    if (rig) {
      const sinF = Math.sin(flapPhase);
      const sinB = Math.sin(flapPhase - 0.38);
      const drawWing = (wingCanvas, pxN, pyN, scaleY, rot) => {
        const px = -drawW * 0.5 + pxN * drawW;
        const py = -drawH * 0.5 + pyN * drawH;
        const safeSY = Math.abs(scaleY) < 0.06 ? (scaleY < 0 ? -0.06 : 0.06) : scaleY;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.scale(1, safeSY);
        ctx.drawImage(wingCanvas, -pxN * drawW, -pyN * drawH, drawW, drawH);
        ctx.restore();
      };
      drawWing(rig.backWing, rig.backPivotX, rig.backPivotY, 0.12 + sinB * 0.9, (1 - sinB) * 0.14);
      ctx.drawImage(rig.body, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
      drawWing(rig.frontWing, rig.frontPivotX, rig.frontPivotY, 0.14 + sinF * 0.92, (1 - sinF) * 0.18);
    } else {
      ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
    }
    ctx.restore();
  }

  // ==================== CONTEXT CALLOUT / SPOTLIGHT OVERLAY ====================

  function computeHighlightAlpha(hl, elapsed) {
    if (!hl) return 0;
    const start = Number(hl.startSec) || 0;
    const dur = Number(hl.durationSec) || 0;
    if (dur <= 0 || elapsed < start || elapsed > start + dur) return 0;
    const inDur = Math.min(0.35, dur * 0.25);
    const outDur = Math.min(0.38, dur * 0.25);
    const local = elapsed - start;
    if (local < inDur) return applyEasing('easeOutCubic', local / inDur);
    if (local > dur - outDur) return applyEasing('easeOutCubic', (dur - local) / outDur);
    return 1;
  }

  function worldToScreen(wx, wy, cam) {
    return {
      x: W * 0.5 + (wx - cam.x) * cam.zoom,
      y: H * 0.5 + (wy - cam.y) * cam.zoom,
    };
  }

  function drawContextSpotlightAndCallout(ctx, hl, alpha, cam, t) {
    if (!hl || alpha <= 0.01) return;
    const anchor = hl.anchor || { x: W * 0.5, y: H * 0.5 };
    const sp = worldToScreen(anchor.x, anchor.y, cam);
    const radius = (hl.spotlightRadius || 165) * cam.zoom;

    // 1. Soft Vignette + Radial Spotlight tepat di prop konteks!
    ctx.save();
    const grad = ctx.createRadialGradient(sp.x, sp.y, radius * 0.42, sp.x, sp.y, radius * 2.2);
    grad.addColorStop(0, 'rgba(9, 9, 11, 0)');
    grad.addColorStop(0.55, `rgba(9, 9, 11, ${0.28 * alpha})`);
    grad.addColorStop(1, `rgba(9, 9, 11, ${0.56 * alpha})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Cincin fokus emas halus berdenyut di sekitar objek
    ctx.strokeStyle = `rgba(250, 204, 21, ${0.78 * alpha})`;
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 7]);
    ctx.lineDashOffset = -t * 28;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, radius * 0.52, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // 2. Floating Context Callout Badge dengan ikon aset existing + angka/label konteks!
    const popScale = lerp(0.82, 1.0, applyEasing('easeOutBack', alpha));
    const titleStr = String(hl.title || 'KONTEKS').toUpperCase();
    const valStr = String(hl.value || '');
    const subStr = String(hl.sublabel || '');
    ctx.save();
    ctx.font = 'bold 11px sans-serif';
    const w1 = ctx.measureText(titleStr).width;
    ctx.font = 'bold 16px sans-serif';
    const w2 = ctx.measureText(valStr).width;
    ctx.font = '11px sans-serif';
    const w3 = ctx.measureText(subStr).width;
    ctx.restore();
    const cardW = clamp(Math.ceil(Math.max(w1, w2, w3)) + 98, 330, 440);
    const cardH = 74;
    // Letakkan callout di posisi optimal tanpa menutupi wajah pembicara atau subtitle bawah
    const offX = hl.calloutOffset && Number.isFinite(hl.calloutOffset.x) ? hl.calloutOffset.x : 0;
    const offY = hl.calloutOffset && Number.isFinite(hl.calloutOffset.y) ? hl.calloutOffset.y : (-radius * 0.62 - 48);
    const cx = clamp(sp.x + offX, cardW * 0.5 + 32, W - cardW * 0.5 - 32);
    const cy = clamp(sp.y + offY, 84, 385);

    ctx.save();
    ctx.globalAlpha = alpha;

    // Garis penunjuk halus dari kartu callout menuju cincin spotlight prop
    const angleToCard = Math.atan2(cy - sp.y, cx - sp.x);
    const ringX = sp.x + Math.cos(angleToCard) * (radius * 0.52);
    const ringY = sp.y + Math.sin(angleToCard) * (radius * 0.52);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(ringX, ringY);
    ctx.stroke();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(ringX, ringY, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(cx, cy);
    ctx.scale(popScale, popScale);

    // Kartu callout tema Marawa
    ctx.fillStyle = 'rgba(24, 24, 27, 0.92)';
    roundedRect(ctx, -cardW * 0.5, -cardH * 0.5, cardW, cardH, 12);
    ctx.fill();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Slot ikon dari aset existing proyek (item-chili / itik / pajoki / scarecrow)
    const iconBoxX = -cardW * 0.5 + 12;
    const iconBoxY = -cardH * 0.5 + 11;
    ctx.fillStyle = 'rgba(250, 204, 21, 0.16)';
    roundedRect(ctx, iconBoxX, iconBoxY, 52, 52, 9);
    ctx.fill();

    const iconImg = hl.iconKey ? resolveSpriteSafe(hl.iconKey) : null;
    if (iconImg) {
      const ratio = Math.min(44 / Math.max(1, iconImg.naturalWidth), 44 / Math.max(1, iconImg.naturalHeight));
      const iw = iconImg.naturalWidth * ratio;
      const ih = iconImg.naturalHeight * ratio;
      ctx.drawImage(iconImg, iconBoxX + (52 - iw) * 0.5, iconBoxY + (52 - ih) * 0.5, iw, ih);
    } else {
      ctx.font = '24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(hl.badgeIcon || '🌾', iconBoxX + 26, iconBoxY + 34);
    }

    // Teks konteks & metrik
    const tx = iconBoxX + 64;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(String(hl.title || 'KONTEKS').toUpperCase(), tx, -14);

    ctx.fillStyle = '#fefce8';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(String(hl.value || ''), tx, 6);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '11px sans-serif';
    ctx.fillText(String(hl.sublabel || ''), tx, 24);

    ctx.restore();
  }

  // ==================== DATA-DRIVEN CUTSCENE EXECUTOR ====================

  function createCutscenePlayer(options = {}) {
    const canvas = options.canvas;
    const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    const audio = options.audio || (scope && scope.PacuItiak && scope.PacuItiak.Audio) || null;
    const beats = getBeatsData(options.beats);
    const onSceneChange = typeof options.onSceneChange === 'function' ? options.onSceneChange : null;
    const onTypewriterUpdate = typeof options.onTypewriterUpdate === 'function' ? options.onTypewriterUpdate : null;

    let running = false;
    let rafId = null;
    let runToken = 0;
    let beatIdx = 0;
    let beatElapsed = 0;
    let totalElapsed = 0;
    let lastTs = 0;
    let speedMultiplier = 1;
    let throwTriggered = false;
    let fadeAlpha = 0;
    let firedSfxKeys = new Set();
    let currentSchedule = null;
    let lastRevealedText = '';
    let beatSpeechFinished = false;

    const cam = { x: W * 0.5, y: H * 0.5, zoom: 1.0 };
    let openingDucks = [];

    function resetOpeningDucks() {
      openingDucks = [
        { key: 'itik4', baseX: 112, baseY: 548, scale: 0.88, pajoki: 'pajoki2', x: 146, y: 506, vx: 300, vy: -225, flap: 0.4 },
        { key: 'itik1', baseX: 186, baseY: 564, scale: 0.93, pajoki: 'pajoki1', x: 222, y: 520, vx: 335, vy: -245, flap: 1.5 },
        { key: 'itik3', baseX: 262, baseY: 580, scale: 0.98, pajoki: 'pajoki3', x: 300, y: 534, vx: 315, vy: -235, flap: 2.7 },
        { key: 'itik2', baseX: 342, baseY: 598, scale: 1.05, pajoki: 'pajoki4', x: 384, y: 550, vx: 360, vy: -255, flap: 0.9 },
      ];
    }

    function playSafeSfx(method, args = []) {
      if (!audio || typeof audio[method] !== 'function') return;
      try {
        audio[method](...args);
      } catch {}
    }

    function evaluateCamera(beat, elapsed, estDur) {
      const cfg = beat.camera || { from: { x: 640, y: 440, zoom: 1.05 }, to: { x: 640, y: 440, zoom: 1.15 }, easing: 'easeInOutCubic' };
      let tNorm;
      if (Number.isFinite(cfg.pullOutAtSec)) {
        tNorm = elapsed < cfg.pullOutAtSec ? 0 : clamp((elapsed - cfg.pullOutAtSec) / 1.35, 0, 1);
      } else {
        tNorm = clamp(elapsed / Math.max(1.5, estDur * 0.88), 0, 1);
      }
      const k = applyEasing(cfg.easing || 'easeInOutCubic', tNorm);
      let tx = lerp(cfg.from.x, cfg.to.x, k);
      let ty = lerp(cfg.from.y, cfg.to.y, k);
      let tz = lerp(cfg.from.zoom, cfg.to.zoom, k);

      // Untuk Scene 4 setelah itiak dilempar, kamera melacak itiak terdepan
      if (beat.id === 'opening_throw' && elapsed >= 0.88 && openingDucks[3]) {
        tx = clamp(openingDucks[3].x - 30, 440, 820);
        ty = 385;
        tz = 1.14;
      }

      // Context Highlight Camera Blend: pan/zoom halus ke objek konteks lalu kembali ke framing dialog!
      const hl = beat.contextHighlight;
      const hlAlpha = computeHighlightAlpha(hl, elapsed);
      if (hl && hl.camera && hlAlpha > 0) {
        tx = lerp(tx, hl.camera.x, hlAlpha * 0.88);
        ty = lerp(ty, hl.camera.y, hlAlpha * 0.88);
        tz = lerp(tz, hl.camera.zoom, hlAlpha * 0.88);
      }
      // Kunci batas kamera agar bingkai kanvas tidak pernah keluar ke area hitam kosong
      tz = Math.max(1.0, tz);
      const halfW = W / (2 * tz);
      const halfH = H / (2 * tz);
      tx = clamp(tx, halfW, W - halfW);
      ty = clamp(ty, halfH, H - halfH);
      return { x: tx, y: ty, zoom: tz, hlAlpha };
    }

    function renderFrame(dt) {
      if (!ctx || beats.length === 0) return;
      const beat = beats[beatIdx] || beats[0];
      const estDur = (beat.audio && beat.audio.fallbackDurationSec) || 4.5;
      const targetCam = evaluateCamera(beat, beatElapsed, estDur);
      const hl = beat.contextHighlight || null;
      const hlAlpha = targetCam.hlAlpha;

      // Trigger beat SFX & context highlight SFX tepat pada waktunya
      if (Array.isArray(beat.sfx)) {
        for (let i = 0; i < beat.sfx.length; i += 1) {
          const item = beat.sfx[i];
          const sKey = `${beat.id}:sfx:${i}`;
          if (!firedSfxKeys.has(sKey) && beatElapsed >= (item.atSec || 0)) {
            firedSfxKeys.add(sKey);
            playSafeSfx(item.method, item.args || []);
          }
        }
      }
      if (hl && hl.sfx && hlAlpha > 0.05) {
        const hlKey = `${beat.id}:hlSfx`;
        if (!firedSfxKeys.has(hlKey)) {
          firedSfxKeys.add(hlKey);
          playSafeSfx(hl.sfx);
        }
      }

      // Update Typewriter reveal (ter-sinkron dengan jeda tanda baca)
      if (onTypewriterUpdate && beat.dialogue && currentSchedule) {
        const tw = sampleTypewriterText(beat.dialogue.minang, beatElapsed, currentSchedule);
        const statusText = beatSpeechFinished ? '✨ Lanjut adegan berikutnya...' : '🔊 Sedang berbicara...';
        const sig = `${tw.text}|${statusText}`;
        if (sig !== lastRevealedText) {
          lastRevealedText = sig;
          onTypewriterUpdate({
            revealedMinang: tw.text,
            fullMinang: beat.dialogue.minang,
            done: tw.done,
            statusText,
          });
        }
      }

      const smooth = 1 - Math.exp(-4.2 * dt);
      cam.zoom = Math.max(1.0, lerp(cam.zoom, targetCam.zoom, smooth));
      const cHalfW = W / (2 * cam.zoom);
      const cHalfH = H / (2 * cam.zoom);
      cam.x = clamp(lerp(cam.x, targetCam.x, smooth), cHalfW, W - cHalfW);
      cam.y = clamp(lerp(cam.y, targetCam.y, smooth), cHalfH, H - cHalfH);

      const activeEmotion = resolveBeatEmotion(beat.emotions, beatElapsed, estDur);
      const isSpeakingNow = !beatSpeechFinished && beatElapsed >= 0.15;
      const reactions = beat.listenerReactions || {};

      ctx.save();
      ctx.clearRect(0, 0, W, H);

      ctx.translate(W * 0.5, H * 0.5);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      if (beat.backdrop === 'sawah') {
        drawGoldenSawahBackdrop(ctx, totalElapsed);

        // Warga latar belakang (non-aktif / ikut bersorak)
        drawExpressiveNpc(ctx, { x: 250, y: 558, scale: 1.0, npcKey: 'npc4', gesture: 'celebrate_high', emotion: 'happy_squint', reaction: reactions.warga_kuning, focusMode: 'dim', hasFlag: true, t: totalElapsed, phase: 0.4 });
        drawExpressiveNpc(ctx, { x: 350, y: 564, scale: 1.06, npcKey: 'npc2', gesture: 'right_up', emotion: 'smile', reaction: 'cheer_echo', focusMode: 'dim', t: totalElapsed, phase: 1.2 });
        drawExpressiveNpc(ctx, { x: 910, y: 560, scale: 1.04, npcKey: 'npc5', gesture: 'wave_alt', emotion: 'joy_shout', reaction: reactions.warga_ungu, focusMode: 'dim', facing: -1, hasFlag: true, t: totalElapsed, phase: 2.1 });
        drawExpressiveNpc(ctx, { x: 1005, y: 566, scale: 0.98, npcKey: 'npc3', gesture: 'celebrate_high', emotion: 'happy_squint', reaction: reactions.warga_biru, focusMode: 'dim', facing: -1, t: totalElapsed, phase: 3.0 });

        // Hasil panen di kiri & kanan
        drawHarvestRiceSack(ctx, 160, 610, 1.15, 0);
        drawHarvestRiceSack(ctx, 215, 622, 1.25, 0);
        drawHarvestBasket(ctx, 285, 626, 1.12, 0);
        drawHarvestRiceSack(ctx, 1085, 614, 1.2, 0);
        drawHarvestRiceSack(ctx, 1025, 626, 1.28, 0);
        drawHarvestBasket(ctx, 955, 628, 1.12, 0);

        // Karakter pendamping (dimmed sedikit agar fokus ke pembicara aktif)
        drawExpressivePajoki(ctx, { x: 660, y: 616, scale: 1.2, pajokiKey: 'pajoki1', cheering: true, reaction: reactions.pak_tuo, focusMode: 'dim', t: totalElapsed, phase: 1.1 });
        drawExpressiveNpc(ctx, { x: 795, y: 612, scale: 1.24, npcKey: 'npc3', gesture: 'right_up', emotion: 'happy_squint', reaction: reactions.warga_biru, focusMode: 'dim', facing: -1, hasFlag: true, t: totalElapsed, phase: 2.3 });

        // Pembicara utama di depan (active focus + mengangkat padi emas!)
        drawExpressiveNpc(ctx, {
          x: 505, y: 616, scale: 1.32, npcKey: 'npc1',
          gesture: beat.gesture, emotion: activeEmotion,
          talking: isSpeakingNow, focusMode: 'active',
          t: totalElapsed, phase: 0.2,
        });

        // Hasil panen foreground yang mendapat spotlight Context Callout!
        const frontGlow = hl && hl.propId === 'harvest_baskets_front' ? hlAlpha : 0;
        drawHarvestBasket(ctx, 578, 648, 1.18, frontGlow);
        drawHarvestRiceSack(ctx, 708, 650, 1.22, frontGlow);
        drawCelebrationPetals(ctx, totalElapsed);
      } else if (beat.backdrop === 'sawah_talk') {
        drawGoldenSawahBackdrop(ctx, totalElapsed);
        const farmerIsSpeaker = beat.speakerId === 'uda_petani';
        const paktuoIsSpeaker = beat.speakerId === 'pak_tuo';
        const celebratingEnd = paktuoIsSpeaker && beatElapsed >= 2.45;

        // Warga latar belakang (bereaksi micro-nod / cheer_echo)
        drawExpressiveNpc(ctx, {
          x: 205, y: 548, scale: 0.92, npcKey: 'npc4',
          gesture: celebratingEnd ? 'celebrate_high' : 'right_up',
          emotion: celebratingEnd ? 'joy_shout' : 'smile',
          reaction: reactions.warga_belakang_kiri, focusMode: 'dim',
          t: totalElapsed, phase: 0.6,
        });
        drawExpressiveNpc(ctx, {
          x: 1030, y: 550, scale: 0.94, npcKey: 'npc5',
          gesture: celebratingEnd ? 'celebrate_high' : 'idle',
          emotion: celebratingEnd ? 'happy_squint' : 'smile',
          reaction: reactions.warga_belakang_kanan, focusMode: 'dim',
          facing: -1, hasFlag: celebratingEnd, t: totalElapsed, phase: 1.8,
        });

        // Prop hasil panen (mendapat glow saat disorot Context Callout!)
        const sacksGlow = hl && hl.propId === 'sacks_cluster_left' ? hlAlpha : 0;
        drawHarvestRiceSack(ctx, 295, 608, 1.28, sacksGlow);
        drawHarvestRiceSack(ctx, 358, 622, 1.35, sacksGlow);
        drawHarvestBasket(ctx, 235, 624, 1.18, sacksGlow);
        drawHarvestRiceSack(ctx, 935, 616, 1.24, 0);
        drawHarvestBasket(ctx, 875, 626, 1.1, 0);

        // Turn-based Z-order: gambar pendengar DULU (dimmed), baru speaker AKTIF di depan (highlighted)!
        const drawFarmer = () => drawExpressiveNpc(ctx, {
          x: 475, y: 618, scale: 1.44, npcKey: 'npc1',
          gesture: celebratingEnd ? 'celebrate_high' : farmerIsSpeaker ? beat.gesture : 'idle',
          emotion: celebratingEnd ? 'happy_squint' : farmerIsSpeaker ? activeEmotion : 'amazed_smile',
          reaction: farmerIsSpeaker ? null : reactions.uda_petani,
          talking: farmerIsSpeaker && isSpeakingNow,
          focusMode: celebratingEnd ? 'normal' : farmerIsSpeaker ? 'active' : 'dim',
          facing: 1, t: totalElapsed, phase: 0.4,
        });

        const drawPakTuo = () => drawExpressivePajoki(ctx, {
          x: 770, y: 622, scale: 1.34, pajokiKey: 'pajoki1',
          swing: paktuoIsSpeaker ? -0.22 : -0.55,
          gesture: paktuoIsSpeaker ? beat.gesture : 'idle',
          emotion: paktuoIsSpeaker ? activeEmotion : 'smile',
          reaction: paktuoIsSpeaker ? null : reactions.pak_tuo,
          talking: paktuoIsSpeaker && !celebratingEnd && isSpeakingNow,
          cheering: celebratingEnd,
          focusMode: celebratingEnd ? 'normal' : paktuoIsSpeaker ? 'active' : 'dim',
          facing: -1, t: totalElapsed, phase: 1.5,
        });

        if (farmerIsSpeaker) {
          drawPakTuo();
          drawFarmer();
        } else {
          drawFarmer();
          drawPakTuo();
        }

        if (celebratingEnd) {
          drawCelebrationPetals(ctx, totalElapsed);
        }
      } else {
        // Arena Gelanggang Lembah Harau (bg-harau.png!)
        drawArenaBackdrop(ctx);

        const crowdDefs = [
          { x: 525, y: 566, sc: 0.94, key: 'npc1', g: 'celebrate_high', em: 'joy_shout', flag: true, ph: 0.1 },
          { x: 572, y: 572, sc: 0.88, key: 'npc4', g: 'right_up', em: 'happy_squint', flag: false, ph: 1.0 },
          { x: 616, y: 564, sc: 1.02, key: 'npc3', g: 'wave_alt', em: 'joy_shout', flag: false, ph: 2.0 },
          { x: 745, y: 568, sc: 0.96, key: 'npc5', g: 'celebrate_high', em: 'joy_shout', flag: true, ph: 0.7 },
          { x: 792, y: 574, sc: 0.90, key: 'npc2', g: 'right_up', em: 'happy_squint', flag: false, ph: 1.7 },
          { x: 838, y: 566, sc: 1.0, key: 'npc1', g: 'celebrate_high', em: 'joy_shout', flag: false, ph: 2.8 },
          { x: 970, y: 568, sc: 0.95, key: 'npc3', g: 'right_up', em: 'happy_squint', flag: true, ph: 1.2 },
          { x: 1020, y: 572, sc: 0.92, key: 'npc4', g: 'celebrate_high', em: 'joy_shout', flag: false, ph: 2.4 },
        ];
        const crowdFocus = beat.id === 'arena_prep' && beatElapsed < 2.2 ? 'active' : 'normal';
        for (const c of crowdDefs) {
          drawExpressiveNpc(ctx, {
            x: c.x, y: c.y, scale: c.sc * 0.72, npcKey: c.key,
            gesture: c.g, emotion: c.em, focusMode: crowdFocus,
            hasFlag: c.flag, t: totalElapsed, phase: c.ph,
          });
        }

        const R = getRendererApi();
        if (beat.backdrop === 'arena') {
          const pajokiFocus = beatElapsed >= 2.2 ? 'active' : 'normal';
          const prepList = [
            { pajoki: 'pajoki2', duck: 'itik4', x: 112, y: 552, sc: 0.88, ph: 0.2 },
            { pajoki: 'pajoki1', duck: 'itik1', x: 186, y: 568, sc: 0.93, ph: 1.1 },
            { pajoki: 'pajoki3', duck: 'itik3', x: 262, y: 584, sc: 0.98, ph: 2.0 },
            { pajoki: 'pajoki4', duck: 'itik2', x: 342, y: 602, sc: 1.05, ph: 2.9 },
          ];
          for (const item of prepList) {
            const sw = -0.52 + Math.sin(totalElapsed * 3.0 + item.ph) * 0.16;
            drawExpressivePajoki(ctx, {
              x: item.x, y: item.y, scale: item.sc * 0.92, pajokiKey: item.pajoki,
              swing: sw, emotion: 'smile', focusMode: pajokiFocus, t: totalElapsed, phase: item.ph,
            });
            const hand = R && typeof R.getThrowerHandPos === 'function'
              ? R.getThrowerHandPos(item.x, item.y, item.sc, sw)
              : { x: item.x + 36, y: item.y - 48 };
            drawFlappingDuck(ctx, {
              x: hand.x, y: hand.y, width: 78 * item.sc, spriteKey: item.duck,
              flapPhase: totalElapsed * 8 + item.ph, tilt: -0.06,
            });
          }
        } else {
          // Beat 5: Anticipation crouch -> Explosive Throw -> Soaring Flapping Flight!
          const throwStart = 0.72;
          const throwDur = 0.24;
          const tThrow = clamp((beatElapsed - throwStart) / throwDur, 0, 1);

          if (beatElapsed >= throwStart + throwDur && !throwTriggered) {
            throwTriggered = true;
          }

          for (let i = 0; i < openingDucks.length; i += 1) {
            const d = openingDucks[i];
            let sw;
            if (beatElapsed < throwStart) {
              // Anticipation pull-back!
              const ant = applyEasing('easeInOutSine', clamp(beatElapsed / throwStart, 0, 1));
              sw = lerp(-0.45, -0.88, ant);
            } else {
              const eased = applyEasing('easeOutBack', tThrow);
              sw = clamp(-0.82 + (1.0 - -0.82) * eased, -0.88, 1.0);
            }

            drawExpressivePajoki(ctx, {
              x: d.baseX, y: d.baseY, scale: d.scale * 0.92, pajokiKey: d.pajoki,
              swing: sw, cheering: throwTriggered, focusMode: throwTriggered ? 'normal' : 'active',
              t: totalElapsed, phase: i * 0.9,
            });

            if (!throwTriggered) {
              const hand = R && typeof R.getThrowerHandPos === 'function'
                ? R.getThrowerHandPos(d.baseX, d.baseY, d.scale, sw)
                : { x: d.baseX + 38, y: d.baseY - 48 };
              d.x = hand.x;
              d.y = hand.y;
              d.flap += dt * 13;
              drawFlappingDuck(ctx, {
                x: d.x, y: d.y, width: 82 * d.scale, spriteKey: d.key, flapPhase: d.flap, tilt: -0.14,
              });
            } else {
              d.x += d.vx * dt;
              d.vy += 175 * dt;
              d.y = Math.max(125, d.y + d.vy * dt);
              d.flap += dt * 21;
              drawFlappingDuck(ctx, {
                x: d.x, y: d.y, width: 86 * d.scale, spriteKey: d.key,
                flapPhase: d.flap, tilt: clamp(d.vy * 0.0014, -0.36, 0.25),
              });
            }
          }

          if (throwTriggered) {
            drawCelebrationPetals(ctx, totalElapsed);
          }
        }
      }

      ctx.restore();

      // Context Highlight Spotlight + Floating Callout Badge (screen-space, tajam & anti-terpotong!)
      if (hl && hlAlpha > 0.01) {
        const dynamicHl =
          hl.propId === 'ducks_in_flight' && openingDucks[3]
            ? { ...hl, anchor: { x: openingDucks[3].x - 30, y: openingDucks[3].y } }
            : hl;
        drawContextSpotlightAndCallout(ctx, dynamicHl, hlAlpha, cam, totalElapsed);
      }

      // Letterbox sinematik halus atas & bawah
      ctx.fillStyle = 'rgba(12, 10, 9, 0.88)';
      ctx.fillRect(0, 0, W, 34);
      ctx.fillRect(0, H - 34, W, 34);

      if (fadeAlpha > 0) {
        ctx.fillStyle = `rgba(12, 10, 9, ${clamp(fadeAlpha, 0, 1)})`;
        ctx.fillRect(0, 0, W, H);
      }
    }

    function waitMs(ms, token) {
      return new Promise((resolve) => {
        let remain = Math.max(0, ms);
        let prev = Date.now();
        const poll = setInterval(() => {
          if (!running || token !== runToken) {
            clearInterval(poll);
            resolve();
            return;
          }
          const now = Date.now();
          remain -= (now - prev) * speedMultiplier;
          prev = now;
          if (remain <= 0) {
            clearInterval(poll);
            resolve();
          }
        }, 45);
      });
    }

    function setSpeedMultiplier(mult) {
      const next = mult >= 2 ? 2 : 1;
      speedMultiplier = next;
      if (audio && typeof audio.setActiveVoicePlaybackRate === 'function') {
        audio.setActiveVoicePlaybackRate(next === 2 ? 1.65 : 1.0);
      }
      return speedMultiplier;
    }

    function stop() {
      running = false;
      runToken += 1;
      speedMultiplier = 1;
      if (rafId !== null && scope && typeof scope.cancelAnimationFrame === 'function') {
        scope.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (audio) {
        try {
          if (typeof audio.stopRaceBgm === 'function') audio.stopRaceBgm();
          if (typeof audio.clearVoiceQueue === 'function') audio.clearVoiceQueue(true);
        } catch {}
      }
    }

    async function play() {
      stop();
      if (beats.length === 0) return { completed: true };
      running = true;
      const myToken = ++runToken;
      beatIdx = 0;
      beatElapsed = 0;
      totalElapsed = 0;
      speedMultiplier = 1;
      throwTriggered = false;
      fadeAlpha = 0;
      firedSfxKeys = new Set();
      cam.x = W * 0.5;
      cam.y = H * 0.5;
      cam.zoom = 1.0;
      resetOpeningDucks();

      if (audio) {
        try {
          if (typeof audio.unlock === 'function') audio.unlock();
          if (typeof audio.startCutsceneBgm === 'function') audio.startCutsceneBgm();
        } catch {}
      }

      lastTs = scope && scope.performance ? scope.performance.now() : Date.now();
      const loop = (nowTs) => {
        if (!running || myToken !== runToken) return;
        const rawDt = Math.min(0.05, Math.max(0.001, (nowTs - lastTs) / 1000));
        lastTs = nowTs;
        const dt = rawDt * speedMultiplier;
        beatElapsed += dt;
        totalElapsed += dt;
        renderFrame(dt);
        if (scope && typeof scope.requestAnimationFrame === 'function') {
          rafId = scope.requestAnimationFrame(loop);
        }
      };
      renderFrame(0.016);
      if (scope && typeof scope.requestAnimationFrame === 'function') {
        rafId = scope.requestAnimationFrame(loop);
      }

      for (let i = 0; i < beats.length; i += 1) {
        if (!running || myToken !== runToken) break;
        const beat = beats[i];
        beatIdx = i;
        beatElapsed = 0;
        beatSpeechFinished = false;
        lastRevealedText = '';
        if (beat.id === 'opening_throw') {
          throwTriggered = false;
          resetOpeningDucks();
        }
        const estDur = (beat.audio && beat.audio.fallbackDurationSec) || 4.5;
        currentSchedule = buildTypewriterSchedule(beat.dialogue && beat.dialogue.minang, estDur);

        if (onSceneChange) {
          onSceneChange(beat, i, beats.length);
        }

        // Putar audio dialog penuh sampai 100% selesai (tidak pernah terpotong!)
        let playedRealAudio = false;
        const minTimer = waitMs(((beat.audio && beat.audio.minDurationSec) || 3.5) * 1000, myToken);
        if (audio && !audio.isMuted() && typeof audio.playCutsceneClip === 'function' && beat.audio && beat.audio.id) {
          try {
            playedRealAudio = await audio.playCutsceneClip(beat.audio.id, beat.audio.kind || 'shouts', {
              playbackRate: speedMultiplier === 2 ? 1.65 : 1.0,
            });
          } catch {
            playedRealAudio = false;
          }
        }
        if (!running || myToken !== runToken) break;

        if (playedRealAudio) {
          await minTimer;
          beatSpeechFinished = true;
          // Pastikan seluruh teks tampil penuh + jeda settle emosi sebelum pindah adegan
          if (onTypewriterUpdate && beat.dialogue) {
            onTypewriterUpdate({
              revealedMinang: beat.dialogue.minang,
              fullMinang: beat.dialogue.minang,
              done: true,
              statusText: '✨ Lanjut adegan berikutnya...',
            });
          }
          await waitMs(480, myToken);
        } else {
          await waitMs(estDur * 1000, myToken);
          beatSpeechFinished = true;
        }
      }

      if (running && myToken === runToken) {
        for (let step = 1; step <= 6; step += 1) {
          if (!running || myToken !== runToken) break;
          fadeAlpha = step / 6;
          renderFrame(0.016);
          await waitMs(42, myToken);
        }
      }

      const completedNaturally = running && myToken === runToken;
      stop();
      return { completed: completedNaturally };
    }

    function renderSceneSnapshotForTest(index, elapsedSec = 1.5) {
      if (beats.length === 0) return null;
      beatIdx = clamp(index, 0, beats.length - 1);
      beatElapsed = elapsedSec;
      totalElapsed = elapsedSec + 1.0;
      beatSpeechFinished = false;
      lastRevealedText = '';
      firedSfxKeys = new Set();
      const beat = beats[beatIdx];
      const estDur = (beat.audio && beat.audio.fallbackDurationSec) || 4.5;
      currentSchedule = buildTypewriterSchedule(beat.dialogue && beat.dialogue.minang, estDur);
      throwTriggered = beat.id === 'opening_throw' && elapsedSec >= 0.96;
      if (beat.id === 'opening_throw') {
        resetOpeningDucks();
        if (throwTriggered) {
          const flyDt = Math.max(0, elapsedSec - 0.96);
          for (const d of openingDucks) {
            d.x += d.vx * flyDt;
            d.y = Math.max(150, d.y + d.vy * flyDt + 0.5 * 175 * flyDt * flyDt);
            d.flap += flyDt * 21;
          }
        }
      }
      const targetCam = evaluateCamera(beat, beatElapsed, estDur);
      cam.x = targetCam.x;
      cam.y = targetCam.y;
      cam.zoom = targetCam.zoom;
      renderFrame(0.016);
      return beat;
    }

    return {
      play,
      stop,
      setSpeedMultiplier,
      getSpeedMultiplier: () => speedMultiplier,
      isRunning: () => running,
      getCurrentScene: () => beats[beatIdx] || beats[0] || null,
      resolveSpriteSafe,
      renderSceneSnapshotForTest,
      BEATS: beats,
    };
  }

  return {
    createCutscenePlayer,
    resolveSpriteSafe,
    EASINGS,
  };
});
