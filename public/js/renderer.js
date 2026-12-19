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
    groundY: 635,
    ceilingY: 68,
    metersToPx: 14,
    pixelsPerMeter: 14,
    playerScreenX: 250,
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

  const SPRITE_MANIFEST = Object.freeze({
    bgHarau: '/images/game/bg-harau.png',
    pajoki1: '/images/game/pajoki-1.png',
    pajoki2: '/images/game/pajoki-2.png',
    pajoki3: '/images/game/pajoki-3.png',
    pajoki4: '/images/game/pajoki-4.png',
    itik1: '/images/game/itik-1.png',
    itik2: '/images/game/itik-2.png',
    itik3: '/images/game/itik-3.png',
    itik4: '/images/game/itik-4.png',
    npc1: '/images/game/npc-1.png',
    npc2: '/images/game/npc-2.png',
    npc3: '/images/game/npc-3.png',
    npc4: '/images/game/npc-4.png',
    npc5: '/images/game/npc-5.png',
    scarecrow: '/images/game/item-scarecrow.png',
    kite: '/images/game/item-kite.png',
    chili: '/images/game/item-chili.png',
  });

  const NPC_SPRITE_KEYS = Object.freeze(['npc1', 'npc2', 'npc3', 'npc4', 'npc5']);

  let sharedSpriteStore = null;
  const duckRigCache = Object.create(null);
  const npcRigCache = Object.create(null);
  const pajokiRigCache = Object.create(null);
  const cachedSpectatorCrowds = Object.create(null);

  function createOffscreenCanvas(w, h) {
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function sampleImageColor(img, rx, ry, fallback) {
    try {
      const c = createOffscreenCanvas(img.naturalWidth, img.naturalHeight);
      if (!c) return fallback;
      const g = c.getContext('2d', { willReadFrequently: true });
      if (!g) return fallback;
      g.drawImage(img, 0, 0);
      const px = Math.max(0, Math.min(c.width - 1, Math.round(rx * c.width)));
      const py = Math.max(0, Math.min(c.height - 1, Math.round(ry * c.height)));
      const d = g.getImageData(px, py, 1, 1).data;
      if (d[3] < 40) return fallback;
      return `rgb(${d[0]}, ${d[1]}, ${d[2]})`;
    } catch {
      return fallback;
    }
  }

  function traceNormPoly(ctx, w, h, pts) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i += 1) {
      const x = pts[i][0] * w;
      const y = pts[i][1] * h;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  /**
   * Pisahkan sprite itik PNG (itik-1..4) menjadi 3 layer animasi:
   * - backWing: sayap belakang (berkepak di belakang badan)
   * - body: badan, ekor, kaki, kepala, paruh & mahkota/deta Minang utuh
   * - frontWing: sayap depan (berkepak penuh naik-turun di depan badan)
   */
  function getRiggedDuckLayers(spriteKey, img) {
    if (!spriteKey || !isSpriteReady(img)) return null;
    if (duckRigCache[spriteKey]) return duckRigCache[spriteKey];

    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const bodyCanvas = createOffscreenCanvas(w, h);
    const backWingCanvas = createOffscreenCanvas(w, h);
    const frontWingCanvas = createOffscreenCanvas(w, h);
    if (!bodyCanvas || !backWingCanvas || !frontWingCanvas) return null;

    const coatColor = sampleImageColor(img, 0.44, 0.68, '#b8864b');

    // Polygon pemisah sayap (mengikuti kontur bahu itik-1..4 tanpa menyentuh deta/suntiang/ekor,
    // sekaligus mencakup ujung paling kanan sayap belakang hingga x=0.63 pada bagian atas y<0.18)
    const allWingsCutout = [
      [0.0, 0.0],
      [0.635, 0.0],
      [0.615, 0.16],
      [0.575, 0.34],
      [0.545, 0.425],
      [0.495, 0.475],
      [0.34, 0.525],
      [0.19, 0.535],
      [0.0, 0.50],
    ];
    const backWingPoly = [
      [0.34, 0.0],
      [0.635, 0.0],
      [0.615, 0.16],
      [0.575, 0.34],
      [0.545, 0.425],
      [0.495, 0.475],
      [0.43, 0.455],
      [0.36, 0.23],
    ];
    const frontWingPoly = [
      [0.0, 0.0],
      [0.365, 0.0],
      [0.43, 0.31],
      [0.495, 0.495],
      [0.38, 0.575],
      [0.21, 0.56],
      [0.0, 0.51],
    ];

    try {
      // 1. Body layer (sayap di-mask keluar + tambal lengkung punggung rapi agar tidak bolong saat sayap turun)
      const bCtx = bodyCanvas.getContext('2d');
      bCtx.drawImage(img, 0, 0);
      bCtx.save();
      bCtx.globalCompositeOperation = 'destination-out';
      traceNormPoly(bCtx, w, h, allWingsCutout);
      bCtx.fill();
      bCtx.restore();

      // Lengkung punggung mulus sewarna bulu itik
      bCtx.save();
      bCtx.fillStyle = coatColor;
      bCtx.beginPath();
      bCtx.moveTo(0.20 * w, 0.555 * h);
      bCtx.quadraticCurveTo(0.36 * w, 0.465 * h, 0.515 * w, 0.485 * h);
      bCtx.lineTo(0.50 * w, 0.58 * h);
      bCtx.lineTo(0.20 * w, 0.59 * h);
      bCtx.closePath();
      bCtx.fill();

      bCtx.strokeStyle = '#18181b';
      bCtx.lineWidth = Math.max(2, w * 0.011);
      bCtx.lineCap = 'round';
      bCtx.beginPath();
      bCtx.moveTo(0.21 * w, 0.548 * h);
      bCtx.quadraticCurveTo(0.36 * w, 0.472 * h, 0.51 * w, 0.485 * h);
      bCtx.stroke();
      bCtx.restore();

      // 2. Back wing layer
      const bwCtx = backWingCanvas.getContext('2d');
      bwCtx.save();
      traceNormPoly(bwCtx, w, h, backWingPoly);
      bwCtx.clip();
      bwCtx.drawImage(img, 0, 0);
      bwCtx.restore();

      // 3. Front wing layer
      const fwCtx = frontWingCanvas.getContext('2d');
      fwCtx.save();
      traceNormPoly(fwCtx, w, h, frontWingPoly);
      fwCtx.clip();
      fwCtx.drawImage(img, 0, 0);
      fwCtx.restore();

      const rigged = {
        w,
        h,
        body: bodyCanvas,
        backWing: backWingCanvas,
        frontWing: frontWingCanvas,
        backPivotX: 0.475,
        backPivotY: 0.46,
        frontPivotX: 0.435,
        frontPivotY: 0.495,
      };
      duckRigCache[spriteKey] = rigged;
      return rigged;
    } catch {
      return null;
    }
  }

  /**
   * Pisahkan sprite penonton PNG (npc-1..5) menjadi badan+kepala + lengan kiri + lengan kanan
   * agar pose tangan (ke atas, dua ke atas, melambai, ke bawah) dan ekspresi mulut bisa divariasikan natural!
   */
  function getRiggedNpcLayers(npcKey, img) {
    if (!npcKey || !isSpriteReady(img)) return null;
    if (npcRigCache[npcKey]) return npcRigCache[npcKey];

    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const bodyCanvas = createOffscreenCanvas(w, h);
    const leftArmCanvas = createOffscreenCanvas(w, h);
    const rightArmCanvas = createOffscreenCanvas(w, h);
    if (!bodyCanvas || !leftArmCanvas || !rightArmCanvas) return null;

    const skinColor = sampleImageColor(img, 0.37, 0.32, '#e6c2a0');

    const leftArmPoly = [
      [0.0, 0.39],
      [0.37, 0.405],
      [0.315, 0.545],
      [0.295, 0.72],
      [0.0, 0.72],
    ];
    const rightArmPoly = [
      [0.64, 0.405],
      [1.0, 0.39],
      [1.0, 0.71],
      [0.74, 0.71],
      [0.715, 0.545],
    ];

    try {
      const bCtx = bodyCanvas.getContext('2d');
      bCtx.drawImage(img, 0, 0);
      bCtx.save();
      bCtx.globalCompositeOperation = 'destination-out';
      traceNormPoly(bCtx, w, h, leftArmPoly);
      bCtx.fill();
      traceNormPoly(bCtx, w, h, rightArmPoly);
      bCtx.fill();
      bCtx.restore();

      const lCtx = leftArmCanvas.getContext('2d');
      lCtx.save();
      traceNormPoly(lCtx, w, h, leftArmPoly);
      lCtx.clip();
      lCtx.drawImage(img, 0, 0);
      lCtx.restore();

      const rCtx = rightArmCanvas.getContext('2d');
      rCtx.save();
      traceNormPoly(rCtx, w, h, rightArmPoly);
      rCtx.clip();
      rCtx.drawImage(img, 0, 0);
      rCtx.restore();

      const rigged = {
        w,
        h,
        body: bodyCanvas,
        leftArm: leftArmCanvas,
        rightArm: rightArmCanvas,
        leftPivotX: 0.34,
        leftPivotY: 0.435,
        rightPivotX: 0.66,
        rightPivotY: 0.435,
        skinColor,
      };
      npcRigCache[npcKey] = rigged;
      return rigged;
    } catch {
      return null;
    }
  }

  const PAJOKI_RIG_SPECS = Object.freeze({
    pajoki1: {
      leftPivotX: 0.31, leftPivotY: 0.43,
      rightPivotX: 0.69, rightPivotY: 0.43,
      handTipX: 0.88, handTipY: 0.66,
      leftPoly: [[0.0, 0.40], [0.33, 0.41], [0.27, 0.56], [0.24, 0.74], [0.0, 0.74]],
      rightPoly: [[0.67, 0.41], [1.0, 0.40], [1.0, 0.74], [0.76, 0.74], [0.73, 0.56]],
    },
    pajoki2: {
      leftPivotX: 0.32, leftPivotY: 0.43,
      rightPivotX: 0.68, rightPivotY: 0.43,
      handTipX: 0.89, handTipY: 0.67,
      leftPoly: [[0.0, 0.40], [0.34, 0.41], [0.28, 0.57], [0.24, 0.75], [0.0, 0.75]],
      rightPoly: [[0.66, 0.41], [1.0, 0.40], [1.0, 0.75], [0.76, 0.75], [0.72, 0.57]],
    },
    pajoki3: {
      leftPivotX: 0.34, leftPivotY: 0.44,
      rightPivotX: 0.62, rightPivotY: 0.44,
      handTipX: 0.77, handTipY: 0.64,
      leftPoly: [[0.04, 0.41], [0.35, 0.42], [0.29, 0.56], [0.26, 0.71], [0.04, 0.71]],
      rightPoly: [[0.60, 0.43], [0.72, 0.47], [0.89, 0.50], [0.89, 0.71], [0.64, 0.71], [0.62, 0.55]],
    },
    pajoki4: {
      leftPivotX: 0.31, leftPivotY: 0.42,
      rightPivotX: 0.68, rightPivotY: 0.42,
      handTipX: 0.88, handTipY: 0.67,
      leftPoly: [[0.0, 0.39], [0.33, 0.405], [0.27, 0.56], [0.23, 0.75], [0.0, 0.75]],
      rightPoly: [[0.67, 0.405], [1.0, 0.39], [1.0, 0.75], [0.77, 0.75], [0.73, 0.56]],
    },
  });

  /**
   * Pisahkan sprite Pajoki (pajoki-1..4) menjadi badan + lengan kiri penyeimbang + lengan kanan pelempar
   * agar lengan kanan benar-benar mengayun melempar itiak tanpa garis kuning terpisah.
   */
  function getRiggedPajokiLayers(pajokiKey, img) {
    if (!pajokiKey || !isSpriteReady(img)) return null;
    if (pajokiRigCache[pajokiKey]) return pajokiRigCache[pajokiKey];

    const spec = PAJOKI_RIG_SPECS[pajokiKey] || PAJOKI_RIG_SPECS.pajoki4;
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const bodyCanvas = createOffscreenCanvas(w, h);
    const leftArmCanvas = createOffscreenCanvas(w, h);
    const rightArmCanvas = createOffscreenCanvas(w, h);
    if (!bodyCanvas || !leftArmCanvas || !rightArmCanvas) return null;

    try {
      const bCtx = bodyCanvas.getContext('2d');
      bCtx.drawImage(img, 0, 0);
      bCtx.save();
      bCtx.globalCompositeOperation = 'destination-out';
      traceNormPoly(bCtx, w, h, spec.leftPoly);
      bCtx.fill();
      traceNormPoly(bCtx, w, h, spec.rightPoly);
      bCtx.fill();
      bCtx.restore();

      const lCtx = leftArmCanvas.getContext('2d');
      lCtx.save();
      traceNormPoly(lCtx, w, h, spec.leftPoly);
      lCtx.clip();
      lCtx.drawImage(img, 0, 0);
      lCtx.restore();

      const rCtx = rightArmCanvas.getContext('2d');
      rCtx.save();
      traceNormPoly(rCtx, w, h, spec.rightPoly);
      rCtx.clip();
      rCtx.drawImage(img, 0, 0);
      rCtx.restore();

      const rigged = {
        w,
        h,
        body: bodyCanvas,
        leftArm: leftArmCanvas,
        rightArm: rightArmCanvas,
        leftPivotX: spec.leftPivotX,
        leftPivotY: spec.leftPivotY,
        rightPivotX: spec.rightPivotX,
        rightPivotY: spec.rightPivotY,
        handTipX: spec.handTipX,
        handTipY: spec.handTipY,
      };
      pajokiRigCache[pajokiKey] = rigged;
      return rigged;
    } catch {
      return null;
    }
  }

  /** Sudut rotasi lengan kanan pelempar (rad) sinkron antara animasi sprite pajoki & posisi itiak di tangan. */
  function computePajokiThrowArmRot(swing = -0.45) {
    const s = clamp(swing, -1, 1, -0.45);
    // s = -0.85 (tarik bawah-belakang) -> +0.28 rad
    // s = -0.10 (siap di depan dada)   -> -0.95 rad
    // s = +1.00 (ayun lempar ke atas!) -> -2.28 rad
    if (s <= 0) {
      return -1.12 + (-s) * 1.65;
    }
    return -1.12 - s * 1.16;
  }

  function createCrowdRng(seed = 20260519) {
    let s = (Number(seed) >>> 0) || 1337;
    return function next() {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Generate kerumunan penonton yang natural & acak sepanjang pematang:
   * berkelompok (2-6 orang), ada ruang kosong alami di antara kelompok,
   * variasi pose tangan, ekspresi mulut heboh, tinggi badan, arah hadap, dan bendera Marawa.
   */
  function getNaturalSpectatorCrowd(spanWidth = 15600, finishStart = 13850, finishEnd = 14650) {
    const span = Math.max(1600, Math.round(num(spanWidth, 15600)));
    const fStart = Math.round(num(finishStart, 13850));
    const fEnd = Math.round(num(finishEnd, 14650));
    const cacheKey = `${span}|${fStart}|${fEnd}`;
    if (cachedSpectatorCrowds[cacheKey]) return cachedSpectatorCrowds[cacheKey];
    const rng = createCrowdRng(20261219);
    const crowd = [];

    const pickPose = () => {
      const r = rng();
      if (r < 0.25) return 'both_up';
      if (r < 0.46) return 'right_up';
      if (r < 0.63) return 'left_up';
      if (r < 0.81) return 'arms_down';
      if (r < 0.92) return 'wave_alt';
      return 'clap_mid';
    };

    const pickMouth = (pose) => {
      const r = rng();
      if (pose === 'arms_down') {
        if (r < 0.24) return 'big_laugh';
        if (r < 0.42) return 'shout_open';
        return 'smile';
      }
      if (r < 0.46) return 'shout_open';
      if (r < 0.78) return 'big_laugh';
      return 'smile';
    };

    const pickClusterSize = () => {
      const r = rng();
      if (r < 0.08) return 1;
      if (r < 0.34) return 2;
      if (r < 0.62) return 3;
      if (r < 0.82) return 4;
      if (r < 0.94) return 5;
      return 6;
    };

    let lastNpcIdx = -1;
    const addSpectatorAt = (worldX, inFestiveZone = false) => {
      let npcIdx = Math.floor(rng() * NPC_SPRITE_KEYS.length);
      if (npcIdx === lastNpcIdx) npcIdx = (npcIdx + 1 + Math.floor(rng() * 3)) % NPC_SPRITE_KEYS.length;
      lastNpcIdx = npcIdx;

      const pose = inFestiveZone && rng() < 0.65 ? (rng() < 0.5 ? 'both_up' : 'right_up') : pickPose();
      const mouth = pickMouth(pose);
      const scale = 0.84 + rng() * 0.23; // variasi tinggi anak & dewasa
      const yOffset = (rng() - 0.5) * 13; // kedalaman depan-belakang natural
      const facing = rng() < 0.5 ? 1 : -1;
      const canHoldFlag = pose === 'right_up' || pose === 'both_up' || pose === 'wave_alt';
      const hasFlag = canHoldFlag && rng() < (inFestiveZone ? 0.34 : 0.18);
      const jumpAmp =
        pose === 'arms_down'
          ? 0.8 + rng() * 1.6
          : pose === 'both_up' || pose === 'wave_alt'
            ? 4.5 + rng() * 5.2
            : 2.2 + rng() * 4.0;

      crowd.push({
        worldX,
        yOffset,
        scale,
        facing,
        npcKey: NPC_SPRITE_KEYS[npcIdx],
        tplIdx: Math.floor(rng() * SPECTATOR_TEMPLATES.length),
        pose,
        mouth,
        hasFlag,
        jumpAmp,
        phaseOffset: rng() * Math.PI * 2,
        speedMult: 0.82 + rng() * 0.36,
      });
    };

    let cursorX = -95;
    while (cursorX < span) {
      const nearStartFestive = cursorX >= 390 && cursorX <= 720;
      const nearFinishFestive = cursorX >= fStart && cursorX <= fEnd;
      const clusterSize = nearStartFestive || nearFinishFestive ? 4 + Math.floor(rng() * 3) : pickClusterSize();

      for (let i = 0; i < clusterSize; i += 1) {
        // Kosongkan panggung 4 pajoki di area start (worldX ~40..382) agar semua peserta terlihat utuh
        if (cursorX < 40 || cursorX > 382) {
          addSpectatorAt(cursorX, nearStartFestive || nearFinishFestive);
        }
        cursorX += 27 + rng() * 27; // rapat alami dalam 1 kelompok
      }

      // Jarak kosong antar kelompok (pematang sawah terbuka) agar tidak seperti barisan robot
      cursorX += nearStartFestive || nearFinishFestive ? 65 + rng() * 85 : 115 + rng() * 215;
    }

    // Urutkan sedikit berdasarkan yOffset dalam kelompok saat render nanti, tapi simpan urut worldX untuk culling cepat
    cachedSpectatorCrowds[cacheKey] = crowd;
    return crowd;
  }

  function createSpriteStore() {
    const store = Object.create(null);
    const hasImageCtor = typeof Image === 'function';
    if (!hasImageCtor) return store;

    for (const [key, url] of Object.entries(SPRITE_MANIFEST)) {
      try {
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        store[key] = img;
      } catch {
        // Fallback silently to vector graphics when Image loading fails
      }
    }
    return store;
  }

  function getSharedSpriteStore() {
    if (!sharedSpriteStore) {
      sharedSpriteStore = createSpriteStore();
    }
    return sharedSpriteStore;
  }

  function isSpriteReady(img) {
    return Boolean(
      img &&
      img.complete === true &&
      Number(img.naturalWidth) > 0 &&
      Number(img.naturalHeight) > 0
    );
  }

  function resolvePlayerDuckSpriteKey(duckBuild) {
    const src = duckBuild && typeof duckBuild === 'object' ? duckBuild : {};
    const app = src.appearance && typeof src.appearance === 'object' ? src.appearance : {};
    const primary = String(src.primaryColor || app.primaryColor || '').trim().toLowerCase();
    const turboEffect = String(src.turboEffect || (src.turboSkill && src.turboSkill.effect) || '').trim().toLowerCase();

    if (/^#(1f2937|18181b|1e3a8a|0f172a|111827|27272a)/.test(primary)) return 'itik2';
    if (/^#(991b1b|dc2626|b91c1c|7f1d1d|ef4444)/.test(primary)) return 'itik1';
    if (/^#(065f46|15803d|166534|52525b|047857)/.test(primary)) return 'itik3';
    if (/^#(78350f|92400e|b45309|a16207)/.test(primary)) return 'itik4';

    if (turboEffect === 'shield') return 'itik3';
    if (turboEffect === 'lift') return 'itik1';
    if (turboEffect === 'speed') return 'itik2';
    return 'itik4';
  }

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
   * Kinematika tangan kanan Pajoki yang sinkron 100% dengan sprite pajoki-1..4 & rig lengannya:
   * - swing -0.85..0: mengayun ancang-ancang memegang itiak di depan/samping badan
   * - swing 0..+1.0: mengayun kuat ke atas-depan saat melempar itiak ke udara!
   */
  function getThrowerHandPos(baseX, baseY, scale = 1, swing = -0.45) {
    const bx = num(baseX, 318);
    const by = num(baseY, 604);
    const sc = Math.max(0.4, num(scale, 1));
    const s = clamp(swing, -1, 1, -0.45);
    const leanAngle = clamp(s * 0.14, -0.18, 0.22, 0);
    const shiftX = s * 7 * sc;
    const dh = 116 * sc;
    const dw = dh * 0.51;

    const localShoulderX = (-0.5 + 0.68) * dw;
    const localShoulderY = (-1.0 + 0.425) * dh;
    const cosL = Math.cos(leanAngle);
    const sinL = Math.sin(leanAngle);
    const shoulderX = bx + shiftX + localShoulderX * cosL - localShoulderY * sinL;
    const shoulderY = by + localShoulderX * sinL + localShoulderY * cosL;

    const restDx = (0.88 - 0.68) * dw;
    const restDy = (0.66 - 0.425) * dh;
    const armLen = Math.hypot(restDx, restDy) + 10 * sc;
    const restAngle = Math.atan2(restDy, restDx);
    const armRot = computePajokiThrowArmRot(s);
    const worldAngle = leanAngle + restAngle + armRot;

    return {
      x: shoulderX + Math.cos(worldAngle) * armLen,
      y: shoulderY + Math.sin(worldAngle) * armLen,
      shoulderX,
      shoulderY,
      armAngle: worldAngle,
    };
  }

  function resolveWeatherCondition(state) {
    const duckBuild = state.duckBuild && typeof state.duckBuild === 'object' ? state.duckBuild : {};
    const weatherObj = state.weather && typeof state.weather === 'object' ? state.weather : {};
    const rawCond = String(weatherObj.condition || duckBuild.weatherCondition || '').trim().toLowerCase();
    if (WEATHER_PALETTES[rawCond]) return rawCond;

    const name = String(duckBuild.weatherName || weatherObj.label || '').toLowerCase();
    if (name.includes('angin') || name.includes('badai')) return 'berangin';
    if (name.includes('gerimis') || name.includes('hujan')) return 'gerimis';
    if (name.includes('kabut') || name.includes('embun')) return 'kabut';

    const wind = num(state.currentWind, num(duckBuild.weatherWind, 0.25));
    if (wind <= -0.3) return 'berangin';
    return 'cerah';
  }

  /**
   * 1280x720 Canvas 2D renderer aligned with pacu-itiak-physics coordinates:
   * - Y-down pixel coordinates: CEILING_Y = 68, GROUND_Y = 635
   * - X projection: sx = 250 + (m - player.distM) * 14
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
        metersToPx: num(options.metersToPx, num(options.pixelsPerMeter, VIEWPORT.metersToPx)),
        pixelsPerMeter: num(options.pixelsPerMeter, num(options.metersToPx, VIEWPORT.pixelsPerMeter)),
        playerScreenX: num(options.playerScreenX, VIEWPORT.playerScreenX),
      };

      this._sprites = options.sprites && typeof options.sprites === 'object' ? options.sprites : getSharedSpriteStore();
    }

    _getSprite(key) {
      const img = this._sprites && this._sprites[key];
      return isSpriteReady(img) ? img : null;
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
    worldToScreenX(worldMeters, playerDistM = 0) {
      return this.viewport.playerScreenX + (num(worldMeters) - num(playerDistM)) * this.viewport.metersToPx;
    }

    /** Render a full frame of the race state safely across all 5 phases. */
    render(state) {
      const ctx = this._ctx;
      if (!ctx) return false;

      const safeState = state && typeof state === 'object' ? state : {};
      const phase = typeof safeState.phase === 'string' ? safeState.phase : 'launching';
      const animTime = num(safeState.time, num(safeState.animTime, 0));
      const metersToPx = Math.max(1, num(safeState.metersToPx, this.viewport.metersToPx));
      const player = safeState.player && typeof safeState.player === 'object' ? safeState.player : {};
      const playerDistM = num(player.distM, 0);
      const playerSpeedMps = Math.max(0, num(player.speedMps, 0));
      const cameraX = Number.isFinite(Number(safeState.cameraX)) ? Number(safeState.cameraX) : playerDistM * metersToPx;
      const finishWorldX = Math.max(100, num(safeState.finishWorldX, num(safeState.raceDistance, 1000)));
      const cond = resolveWeatherCondition(safeState);
      const shakeTime = num(safeState.shakeTime, num(safeState.screenShakeTimer, 0));

      ctx.save();
      if (shakeTime > 0) {
        const mag = Math.min(12, shakeTime * 22);
        const shakeX = Math.sin(animTime * 68) * mag;
        const shakeY = Math.cos(animTime * 82) * mag * 0.7;
        ctx.translate(shakeX, shakeY);
      }

      const bgImg = this._getSprite('bgHarau');
      if (bgImg) {
        this._drawPanoramaBackdrop(ctx, bgImg, cond, animTime, playerDistM, finishWorldX, cameraX, metersToPx, phase, playerSpeedMps);
      } else {
        this._drawSkyAndSun(ctx, cond, animTime);
        this._drawHarauCliffs(ctx, cameraX, animTime, cond);
        this._drawRumahGadang(ctx, cameraX);
        this._drawSawahAndSpectators(ctx, cameraX, animTime, phase, metersToPx, playerSpeedMps);
      }
      this._drawStartStageAndThrowers(ctx, safeState, cameraX, animTime, Boolean(bgImg));
      this._drawFinishGate(ctx, finishWorldX, playerDistM, metersToPx, animTime);
      this._drawEntities(ctx, safeState.entities, playerDistM, metersToPx, animTime);
      this._drawDucks(ctx, safeState, playerDistM, metersToPx, cameraX, animTime);
      this._drawParticles(ctx, safeState.particles);
      this._drawPopups(ctx, safeState.popups);
      this._drawWeatherOverlay(ctx, cond, animTime, num(safeState.currentWind, 0));
      this._drawPhaseHUD(ctx, {
        ...safeState,
        phase,
        animTime,
        playerDistM,
        finishWorldX,
      });

      ctx.restore();
      return true;
    }

    _drawPanoramaBackdrop(ctx, bgImg, cond, animTime, playerDistM, finishWorldX, cameraX, metersToPx, phase, playerSpeedMps = 0) {
      const w = this.viewport.width;
      const h = this.viewport.height;
      const gY = this.viewport.groundY;
      const pal = WEATHER_PALETTES[cond] || WEATHER_PALETTES.cerah;

      // Upper sky blending seamlessly into bg-harau top (#7dd3fc)
      const grad = ctx.createLinearGradient(0, 0, 0, 165);
      grad.addColorStop(0, cond === 'cerah' ? '#38bdf8' : pal.skyTop);
      grad.addColorStop(1, '#7dd3fc');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, 170);

      // Subtle sun disc & clouds above the cliffs
      if (cond === 'cerah' || cond === 'berangin') {
        ctx.save();
        ctx.globalAlpha = cond === 'berangin' ? 0.45 : 0.85;
        ctx.fillStyle = pal.sunColor;
        ctx.beginPath();
        ctx.arc(1055, 74, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const bgH = 608;
      const bgY = h - bgH;
      const ratio = bgH / Math.max(1, num(bgImg.naturalHeight, 384));
      const bgW = Math.max(w, Math.round(num(bgImg.naturalWidth, 3072) * ratio));
      const progress = clamp(playerDistM / Math.max(100, finishWorldX), 0, 1, 0);
      const maxPan = Math.max(0, bgW - w);
      const bgX = -progress * maxPan;

      ctx.drawImage(bgImg, bgX, bgY, bgW, bgH);

      if (cond === 'gerimis' || cond === 'kabut' || cond === 'berangin') {
        ctx.save();
        ctx.fillStyle =
          cond === 'gerimis'
            ? 'rgba(30, 41, 59, 0.24)'
            : cond === 'kabut'
              ? 'rgba(226, 232, 240, 0.22)'
              : 'rgba(15, 23, 42, 0.08)';
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      }

      // Distance meter markers along the dirt pematang
      ctx.save();
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      for (let m = 0; m <= 1000; m += 100) {
        const mx = VIEWPORT.playerScreenX + m * metersToPx - cameraX;
        if (mx < -60 || mx > w + 60) continue;
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(mx - 1, gY + 6, 2, 14);
        ctx.fillStyle = '#18181b';
        ctx.fillText(`${m}m`, mx + 1, gY + 35);
        ctx.fillStyle = '#fde68a';
        ctx.fillText(`${m}m`, mx, gY + 34);
      }
      ctx.restore();

      // Kunci penonton 1:1 terhadap scroll background bg-harau agar kecepatan gerak searah & sinkron dengan itiak
      const bgScrollX = -bgX;
      const crowdSpan = bgW + 100;
      const finishFestiveStart = Math.round(bgW * 0.82);
      const finishFestiveEnd = Math.max(finishFestiveStart + 200, bgW - 40);
      this._drawSpectatorsOnPematang(ctx, bgScrollX, animTime, phase, 568, {
        crowdSpan,
        finishFestiveStart,
        finishFestiveEnd,
        playerSpeedMps,
      });
    }

    _drawSpectatorsOnPematang(ctx, scrollX, animTime, phase, embY, options = {}) {
      const w = this.viewport.width;
      // Kunci 1:1 terhadap scroll latar aktif (bgScrollX pada panorama atau cameraX pada vektor) agar penonton menapak mantap & bergerak sesuai kecepatan terbang itiak
      const worldParallax = num(scrollX, 0);
      const energy = phase === 'finished' ? 1.45 : phase === 'racing' || phase === 'throwing' ? 1.2 : 0.95;
      const speedRatio = clamp(num(options.playerSpeedMps, 0) / 30, 0, 1.4, 0);
      const stageClearMin = 42 - worldParallax;
      const stageClearMax = 382 - worldParallax;

      const crowd = getNaturalSpectatorCrowd(
        options.crowdSpan,
        options.finishFestiveStart,
        options.finishFestiveEnd
      );
      const visible = [];
      for (let i = 0; i < crowd.length; i += 1) {
        const sp = crowd[i];
        const screenX = sp.worldX - worldParallax;
        if (screenX < -90) continue;
        if (screenX > w + 90) break;
        if (screenX > stageClearMin && screenX < stageClearMax) continue;
        visible.push({ sp, screenX, idx: i });
      }

      // Gambar dari belakang ke depan (yOffset kecil dulu) agar tumpang tindih kerumunan natural
      visible.sort((a, b) => a.sp.yOffset - b.sp.yOffset);

      for (let v = 0; v < visible.length; v += 1) {
        const { sp, screenX, idx } = visible[v];
        const tpl = SPECTATOR_TEMPLATES[sp.tplIdx % SPECTATOR_TEMPLATES.length];
        const animRate = animTime * sp.speedMult * energy;
        const distToDuck = Math.abs(screenX - this.viewport.playerScreenX);
        const passProximity = phase === 'racing' ? Math.max(0, 1 - distToDuck / 260) : 0;
        const cheerBoost = 1 + passProximity * 0.35 * speedRatio;
        const bob = Math.abs(Math.sin(animRate * 6.0 + sp.phaseOffset)) * sp.jumpAmp * energy * cheerBoost;
        const wave = Math.sin(animRate * 7.8 + sp.phaseOffset);
        const groundY = embY + sp.yOffset;
        const baseY = groundY - 2 - bob;

        const npcImg = this._getSprite(sp.npcKey);
        const rig = npcImg ? getRiggedNpcLayers(sp.npcKey, npcImg) : null;

        ctx.save();
        if (npcImg) {
          // Bayangan tanah tetap menempel di pematang saat penonton melompat
          ctx.fillStyle = 'rgba(24, 24, 27, 0.24)';
          ctx.beginPath();
          ctx.ellipse(screenX, groundY, 15 * sp.scale, 4.6 * sp.scale, 0, 0, Math.PI * 2);
          ctx.fill();

          const swayAmp = sp.pose === 'arms_down' ? 0.025 : 0.065;
          const sway = Math.sin(animRate * 4.8 + sp.phaseOffset) * swayAmp;
          const stretchY = 1 + Math.sin(animRate * 6.0 + sp.phaseOffset) * (sp.pose === 'arms_down' ? 0.012 : 0.032);
          const stretchX = 1 / stretchY;
          const dh = 72 * sp.scale;
          const dw = dh * (num(npcImg.naturalWidth, 125) / Math.max(1, num(npcImg.naturalHeight, 200)));

          ctx.translate(screenX, baseY);
          ctx.rotate(sway);
          ctx.scale(sp.facing * stretchX, stretchY);

          if (!rig || sp.pose === 'arms_down') {
            // Pose santai tangan ke bawah menggunakan sprite penuh asli tanpa sambungan
            ctx.drawImage(npcImg, -dw * 0.5, -dh, dw, dh);
          } else {
            // Hitung sudut rotasi lengan kiri & kanan sesuai variasi pose
            // Lengan kiri asli menunjuk bawah-kiri -> rotasi +rad mengangkatnya ke atas!
            // Lengan kanan asli menunjuk bawah-kanan -> rotasi -rad mengangkatnya ke atas!
            let leftRot = wave * 0.08;
            let rightRot = -wave * 0.08;

            if (sp.pose === 'both_up') {
              leftRot = 2.22 + wave * 0.24;
              rightRot = -2.22 - wave * 0.24;
            } else if (sp.pose === 'right_up') {
              leftRot = 0.08 + wave * 0.08;
              rightRot = -2.28 + wave * 0.26;
            } else if (sp.pose === 'left_up') {
              leftRot = 2.28 + wave * 0.26;
              rightRot = -0.08 + wave * 0.08;
            } else if (sp.pose === 'wave_alt') {
              leftRot = 1.25 + wave * 1.05;
              rightRot = -1.25 + wave * 1.05;
            } else if (sp.pose === 'clap_mid') {
              leftRot = 1.32 + Math.abs(wave) * 0.35;
              rightRot = -1.32 - Math.abs(wave) * 0.35;
            }

            const lpx = -dw * 0.5 + rig.leftPivotX * dw;
            const lpy = -dh + rig.leftPivotY * dh;
            const rpx = -dw * 0.5 + rig.rightPivotX * dw;
            const rpy = -dh + rig.rightPivotY * dh;

            // Gambar lengan yang terangkat di belakang bahu agar sambungan bahu rapi,
            // lalu badan + kepala, lalu lengan yang turun atau mengayun
            const drawArm = (armCanvas, px, py, rot) => {
              ctx.save();
              ctx.translate(px, py);
              ctx.rotate(rot);
              ctx.drawImage(armCanvas, -px - dw * 0.5, -py - dh, dw, dh);
              ctx.restore();
            };

            drawArm(rig.leftArm, lpx, lpy, leftRot);
            drawArm(rig.rightArm, rpx, rpy, rightRot);
            ctx.drawImage(rig.body, -dw * 0.5, -dh, dw, dh);
          }

          // Variasi ekspresi mulut heboh (terbuka berteriak / tertawa semangat)
          if (sp.mouth === 'shout_open' || sp.mouth === 'big_laugh') {
            const mx = 0;
            const my = -dh + 0.344 * dh;
            const mouthPulse = 0.85 + 0.25 * Math.abs(Math.sin(animRate * 7.2 + sp.phaseOffset));
            const skin = rig ? rig.skinColor : '#e6c2a0';

            // Tutupi senyum kecil asli dengan warna kulit yang disampel dari pipi NPC
            ctx.fillStyle = skin;
            ctx.beginPath();
            ctx.ellipse(mx, my, dw * 0.095, dh * 0.028, 0, 0, Math.PI * 2);
            ctx.fill();

            if (sp.mouth === 'shout_open') {
              // Mulut terbuka bulat/oval heboh bersorak
              const rx = dw * 0.068;
              const ry = dh * 0.036 * mouthPulse;
              ctx.fillStyle = '#3b1219';
              ctx.beginPath();
              ctx.ellipse(mx, my + dh * 0.004, rx, ry, 0, 0, Math.PI * 2);
              ctx.fill();

              // Lidah merah kecil di bagian bawah mulut terbuka
              ctx.fillStyle = '#ef4444';
              ctx.beginPath();
              ctx.ellipse(mx, my + dh * 0.017 * mouthPulse, rx * 0.62, ry * 0.44, 0, 0, Math.PI * 2);
              ctx.fill();

              ctx.strokeStyle = '#18181b';
              ctx.lineWidth = Math.max(1.2, dw * 0.025);
              ctx.beginPath();
              ctx.ellipse(mx, my + dh * 0.004, rx, ry, 0, 0, Math.PI * 2);
              ctx.stroke();
            } else {
              // Mulut terbuka lebar tertawa ceria (D-shape + gigi atas putih)
              const mw = dw * 0.12;
              const mh = dh * 0.044 * mouthPulse;
              ctx.fillStyle = '#3b1219';
              ctx.beginPath();
              ctx.moveTo(mx - mw * 0.5, my - mh * 0.22);
              ctx.lineTo(mx + mw * 0.5, my - mh * 0.22);
              ctx.quadraticCurveTo(mx + mw * 0.45, my + mh * 0.85, mx, my + mh * 0.85);
              ctx.quadraticCurveTo(mx - mw * 0.45, my + mh * 0.85, mx - mw * 0.5, my - mh * 0.22);
              ctx.closePath();
              ctx.fill();

              ctx.fillStyle = '#ffffff';
              ctx.fillRect(mx - mw * 0.36, my - mh * 0.18, mw * 0.72, mh * 0.28);

              ctx.fillStyle = '#ef4444';
              ctx.beginPath();
              ctx.ellipse(mx, my + mh * 0.48, mw * 0.26, mh * 0.24, 0, 0, Math.PI * 2);
              ctx.fill();

              ctx.strokeStyle = '#18181b';
              ctx.lineWidth = Math.max(1.1, dw * 0.022);
              ctx.beginPath();
              ctx.moveTo(mx - mw * 0.5, my - mh * 0.22);
              ctx.lineTo(mx + mw * 0.5, my - mh * 0.22);
              ctx.quadraticCurveTo(mx + mw * 0.45, my + mh * 0.85, mx, my + mh * 0.85);
              ctx.quadraticCurveTo(mx - mw * 0.45, my + mh * 0.85, mx - mw * 0.5, my - mh * 0.22);
              ctx.stroke();
            }
          }

          // Bendera kecil Marawa pada sebagian penonton yang mengangkat tangan kanan
          if (sp.hasFlag) {
            const flagHandX = dw * 0.36;
            const flagHandY = -dh * 0.74 - wave * 3;
            ctx.strokeStyle = '#78350f';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(flagHandX, flagHandY + 12);
            ctx.lineTo(flagHandX + 5, flagHandY - 22);
            ctx.stroke();
            drawWavingMarawaFlag(ctx, flagHandX + 4, flagHandY - 22, 15, 10, animTime, sp.phaseOffset + idx);
          }

          ctx.restore();
          continue;
        }

        // Fallback vektor (jika gambar NPC belum dimuat / offline headless)
        const cheerArm = wave * 10;
        ctx.translate(screenX, baseY);
        ctx.scale(sp.scale * sp.facing, sp.scale);

        ctx.fillStyle = '#1f2937';
        ctx.fillRect(-6, -6, 5, 8);
        ctx.fillRect(1, -6, 5, 8);

        ctx.fillStyle = tpl.shirt;
        roundedRectPath(ctx, -8, -28, 16, 22, 4);
        ctx.fill();
        ctx.fillStyle = tpl.accent;
        ctx.fillRect(-8, -13, 16, 4);

        ctx.strokeStyle = tpl.skin;
        ctx.lineWidth = 3;
        ctx.beginPath();
        if (sp.pose === 'arms_down') {
          ctx.moveTo(-7, -23);
          ctx.lineTo(-10, -10);
          ctx.moveTo(7, -23);
          ctx.lineTo(10, -10);
        } else if (sp.pose === 'right_up') {
          ctx.moveTo(-7, -23);
          ctx.lineTo(-10, -10);
          ctx.moveTo(7, -23);
          ctx.lineTo(13, -38 - cheerArm * 0.45);
        } else if (sp.pose === 'left_up') {
          ctx.moveTo(-7, -23);
          ctx.lineTo(-13, -38 + cheerArm * 0.45);
          ctx.moveTo(7, -23);
          ctx.lineTo(10, -10);
        } else {
          ctx.moveTo(-7, -23);
          ctx.lineTo(-14, -36 + cheerArm * 0.45);
          ctx.moveTo(7, -23);
          ctx.lineTo(14, -38 - cheerArm * 0.55);
        }
        ctx.stroke();

        ctx.fillStyle = tpl.skin;
        ctx.beginPath();
        ctx.arc(0, -35, 6.5, 0, Math.PI * 2);
        ctx.fill();

        if (sp.mouth === 'shout_open' || sp.mouth === 'big_laugh') {
          ctx.fillStyle = '#3b1219';
          ctx.beginPath();
          ctx.arc(0, -32.5, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }

        if (tpl.role === 'tikuluak' || tpl.role === 'uni-selendang') {
          drawTikuluak(ctx, 0, -39, 0.85, tpl.hat, tpl.accent);
        } else {
          drawMinangDeta(ctx, 0, -40, 0.72, tpl.hat, tpl.accent);
        }

        if (sp.hasFlag) {
          ctx.strokeStyle = '#fef3c7';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(14, -36 - cheerArm * 0.55);
          ctx.lineTo(18, -58 - cheerArm * 0.4);
          ctx.stroke();
          drawWavingMarawaFlag(ctx, 17, -58 - cheerArm * 0.4, 16, 11, animTime, sp.phaseOffset + idx);
        }

        ctx.restore();
      }
    }

    _drawSkyAndSun(ctx, cond, animTime) {
      const w = this.viewport.width;
      const h = this.viewport.height;
      const pal = WEATHER_PALETTES[cond] || WEATHER_PALETTES.cerah;

      const grad = ctx.createLinearGradient(0, 0, 0, this.viewport.groundY);
      grad.addColorStop(0, pal.skyTop);
      grad.addColorStop(0.55, pal.skyMid);
      grad.addColorStop(1, pal.skyBottom);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Sun / misty disc
      const sunX = 1040;
      const sunY = 108;
      ctx.save();
      ctx.globalAlpha = cond === 'gerimis' ? 0.32 : cond === 'kabut' ? 0.48 : 0.92;
      ctx.fillStyle = pal.sunColor;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.2;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 66 + Math.sin(animTime * 2) * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Soft drifting clouds
      ctx.save();
      ctx.fillStyle = cond === 'gerimis' ? 'rgba(203,213,225,0.45)' : 'rgba(255,255,255,0.68)';
      for (let i = 0; i < 6; i += 1) {
        const cx = ((i * 270 - animTime * (12 + i * 2)) % (w + 220) + (w + 220)) % (w + 220) - 110;
        const cy = 62 + (i % 3) * 38;
        ctx.beginPath();
        ctx.arc(cx, cy, 24, 0, Math.PI * 2);
        ctx.arc(cx + 24, cy - 8, 30, 0, Math.PI * 2);
        ctx.arc(cx + 52, cy + 2, 22, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    _drawHarauCliffs(ctx, cameraX, animTime, cond) {
      const w = this.viewport.width;
      const baseHorizonY = 505;
      const pal = WEATHER_PALETTES[cond] || WEATHER_PALETTES.cerah;

      // Layer 1: Distant Bukit Barisan misty ridge (parallax 0.06)
      const mistStep = 420;
      const mistOffset = -((cameraX * 0.06) % mistStep + mistStep) % mistStep;
      ctx.save();
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      for (let x = mistOffset - mistStep; x < w + mistStep; x += mistStep) {
        ctx.beginPath();
        ctx.moveTo(x, baseHorizonY);
        ctx.quadraticCurveTo(x + 110, baseHorizonY - 265, x + 215, baseHorizonY - 220);
        ctx.quadraticCurveTo(x + 320, baseHorizonY - 280, x + 425, baseHorizonY);
        ctx.closePath();
        ctx.fill();
      }

      // Layer 2: Lembah Harau steep granite cliff blocks & Sarasah waterfalls (parallax 0.14)
      const backStep = 360;
      const backOffset = -((cameraX * 0.14) % backStep + backStep) % backStep;
      for (let x = backOffset - backStep; x < w + backStep; x += backStep) {
        const idx = Math.round((x - backOffset) / backStep);
        const cliffH = 215 + (Math.abs(idx) % 2) * 46;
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

        // Granite striations & rock crevices
        ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
        ctx.fillRect(x + 48, topY + 16, 18, cliffH - 16);
        ctx.fillRect(x + 215, topY + 14, 24, cliffH - 14);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.fillRect(x + 106, topY + 6, 12, cliffH - 6);
        ctx.fillRect(x + 266, topY + 20, 14, cliffH - 20);

        // Forest canopy atop cliff plateau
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

        // Animated Sarasah waterfall & mist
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

      // Layer 3: Lush valley foothills (parallax 0.26)
      const frontStep = 280;
      const frontOffset = -((cameraX * 0.26) % frontStep + frontStep) % frontStep;
      ctx.fillStyle = pal.cliffFront;
      for (let x = frontOffset - frontStep; x < w + frontStep; x += frontStep) {
        ctx.beginPath();
        ctx.moveTo(x, baseHorizonY + 12);
        ctx.quadraticCurveTo(x + 70, baseHorizonY - 90, x + 155, baseHorizonY - 58);
        ctx.quadraticCurveTo(x + 225, baseHorizonY - 100, x + 285, baseHorizonY + 12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    _drawRumahGadang(ctx, cameraX) {
      const w = this.viewport.width;
      const baseY = 505;
      const spacing = 560;
      const offset = -((cameraX * 0.42) % spacing + spacing) % spacing;

      ctx.save();
      for (let x = offset - spacing; x < w + spacing; x += spacing) {
        const rx = x + 180;

        // Wooden stilts & entry steps
        ctx.fillStyle = '#292524';
        for (const px of [-40, -14, 14, 40]) {
          ctx.fillRect(rx + px - 3, baseY - 8, 6, 14);
        }
        ctx.fillStyle = '#78350f';
        ctx.fillRect(rx - 7, baseY - 6, 14, 4);
        ctx.fillRect(rx - 9, baseY - 1, 18, 4);

        // Outward-flared timber walls + Pucuak Rabuang frieze
        ctx.fillStyle = '#451a03';
        ctx.beginPath();
        ctx.moveTo(rx - 52, baseY - 40);
        ctx.lineTo(rx + 52, baseY - 40);
        ctx.lineTo(rx + 44, baseY - 6);
        ctx.lineTo(rx - 44, baseY - 6);
        ctx.closePath();
        ctx.fill();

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

        for (const wx of [-28, -5, 18]) {
          ctx.fillStyle = '#fde047';
          ctx.fillRect(rx + wx, baseY - 27, 10, 14);
          ctx.fillStyle = '#451a03';
          ctx.fillRect(rx + wx + 4, baseY - 27, 2, 14);
        }

        // Companion Rangkiang rice granary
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

    _drawSawahAndSpectators(ctx, cameraX, animTime, phase, metersToPx, playerSpeedMps = 0) {
      const w = this.viewport.width;
      const h = this.viewport.height;
      const gY = this.viewport.groundY; // 635
      const embY = 518; // Pematang sawah embankment walkway behind start stage

      // Upper sawah terrace between horizon (505) and embankment (518)
      ctx.fillStyle = '#4d7c0f';
      ctx.fillRect(0, 492, w, 30);
      ctx.fillStyle = '#65a30d';
      ctx.fillRect(0, 504, w, 14);

      // Swaying rice stalks
      const stalkSpacing = 36;
      const stalkOffset = -((cameraX * 0.72) % stalkSpacing + stalkSpacing) % stalkSpacing;
      ctx.strokeStyle = '#a3e635';
      ctx.lineWidth = 2;
      for (let x = stalkOffset; x < w + stalkSpacing; x += stalkSpacing) {
        const sway = Math.sin(animTime * 4 + x * 0.05) * 4;
        ctx.beginPath();
        ctx.moveTo(x, embY - 2);
        ctx.lineTo(x + sway, embY - 20);
        ctx.stroke();
      }

      // Pematang sawah embankment
      ctx.fillStyle = '#78350f';
      ctx.fillRect(0, embY, w, 16);
      ctx.fillStyle = '#65a30d';
      ctx.fillRect(0, embY - 3, w, 5);

      // Animated spectators along the pematang sawah (skip start stage zone so 4 pajoki stay clear)
      this._drawSpectatorsOnPematang(ctx, cameraX, animTime, phase, embY, {
        crowdSpan: 15600,
        finishFestiveStart: 13850,
        finishFestiveEnd: 14650,
        playerSpeedMps,
      });

      // Main sawah wetland & mud bed from embankment down to bottom (GROUND_Y = 635)
      const fieldGrad = ctx.createLinearGradient(0, embY + 14, 0, h);
      fieldGrad.addColorStop(0, '#4d7c0f');
      fieldGrad.addColorStop(0.58, '#365314');
      fieldGrad.addColorStop(0.76, '#292524');
      fieldGrad.addColorStop(1, '#1c1917');
      ctx.fillStyle = fieldGrad;
      ctx.fillRect(0, embY + 14, w, h - (embY + 14));

      // Shimmering water line along GROUND_Y = 635
      ctx.fillStyle = 'rgba(186, 230, 253, 0.22)';
      ctx.fillRect(0, gY - 4, w, 5);

      const rowStep = 120;
      const rowOffset = -((cameraX) % rowStep + rowStep) % rowStep;
      ctx.fillStyle = 'rgba(186, 230, 253, 0.14)';
      for (let x = rowOffset; x < w + rowStep; x += rowStep) {
        ctx.fillRect(x, 560, 56, 4);
        ctx.fillRect(x + 34, 602, 68, 4);
        ctx.fillRect(x + 12, gY + 26, 52, 5);
      }

      // Distance meter markers every 100m up to 1000m
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      for (let m = 0; m <= 1000; m += 100) {
        const mx = VIEWPORT.playerScreenX + m * metersToPx - cameraX;
        if (mx < -60 || mx > w + 60) continue;
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(mx - 1, gY - 14, 2, 16);
        ctx.fillStyle = '#fde68a';
        ctx.fillText(`${m}m`, mx, gY + 18);
      }
    }

    _drawStartStageAndThrowers(ctx, state, cameraX, animTime, hasPanoramaBg = false) {
      const stageLeftX = 80 - cameraX;
      if (stageLeftX < -360 || stageLeftX > this.viewport.width + 220) return;

      const gY = this.viewport.groundY;
      ctx.save();

      // Bamboo start platform under the 4 throwers (x: 80..295 - cameraX)
      if (!hasPanoramaBg) {
        ctx.fillStyle = '#78350f';
        roundedRectPath(ctx, stageLeftX, 578, 215, 22, 5);
        ctx.fill();
        ctx.fillStyle = '#b45309';
        ctx.fillRect(stageLeftX, 578, 215, 5);
        drawPucuakRabuangTrim(ctx, stageLeftX + 8, 586, 198, 8, '#eab308');

        ctx.fillStyle = '#451a03';
        for (const bx of [14, 72, 134, 192]) {
          ctx.fillRect(stageLeftX + bx, 600, 9, gY - 600);
        }

        const archX = 250 - cameraX;
        ctx.fillStyle = '#18181b';
        ctx.fillRect(stageLeftX + 12, 412, 7, 166);
        ctx.fillRect(archX + 8, 402, 8, 176);
        drawWavingMarawaFlag(ctx, stageLeftX - 16, 412, 28, 18, animTime, 0.5);
        drawWavingMarawaFlag(ctx, archX + 16, 402, 36, 22, animTime, 1.4);

        ctx.fillStyle = '#991b1b';
        roundedRectPath(ctx, archX - 18, 406, 52, 20, 4);
        ctx.fill();
        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('START', archX + 8, 420);
      } else {
        const archX = 250 - cameraX;
        ctx.fillStyle = 'rgba(153, 27, 27, 0.9)';
        roundedRectPath(ctx, archX - 24, 392, 56, 20, 5);
        ctx.fill();
        ctx.strokeStyle = '#eab308';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#fef3c7';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('START', archX + 4, 406);
      }

      const rivals = Array.isArray(state.rivals) ? state.rivals : [];
      const playerThrower = state.playerThrower || {
        baseX: 205,
        baseY: 580,
        scale: 1.12,
        shirtColor: '#dc2626',
        isPlayer: true,
        swing: -0.45,
      };

      // Build draw order (back-to-front by baseY so player thrower stands crisply in front)
      const throwers = [];
      rivals.forEach((r, idx) => {
        if (r && r.thrower) {
          const spriteKey = r.isNemesis || idx === 2 ? 'pajoki2' : idx === 0 ? 'pajoki1' : 'pajoki3';
          throwers.push({
            thrower: r.thrower,
            isPlayer: false,
            spriteKey,
            label: r.isNemesis ? 'RIVAL' : `P${idx + 2}`,
          });
        }
      });
      throwers.push({
        thrower: playerThrower,
        isPlayer: true,
        spriteKey: 'pajoki4',
        label: 'PAJOKI KAMU',
      });
      throwers.sort((a, b) => num(a.thrower.baseY, 550) - num(b.thrower.baseY, 550));

      for (const entry of throwers) {
        const t = entry.thrower;
        const sc = Math.max(0.5, num(t.scale, 1));
        const px = num(t.baseX, 205) - cameraX;
        const py = num(t.baseY, 580);
        const sw = num(t.swing, -0.45);
        const hand = getThrowerHandPos(px, py, sc, sw);
        const tunicColor = entry.isPlayer ? '#dc2626' : t.shirtColor || '#1d4ed8';
        const pajokiImg = this._getSprite(entry.spriteKey);

        if (entry.isPlayer) {
          ctx.save();
          ctx.fillStyle = 'rgba(250, 204, 21, 0.28)';
          ctx.beginPath();
          ctx.ellipse(px, py - 52 * sc, 36 * sc, 60 * sc, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        if (pajokiImg) {
          // Bayangan tanah di bawah kaki pajoki
          ctx.save();
          ctx.fillStyle = 'rgba(24, 24, 27, 0.32)';
          ctx.beginPath();
          ctx.ellipse(px, py, 24 * sc, 7 * sc, 0, 0, Math.PI * 2);
          ctx.fill();

          const leanAngle = clamp(sw * 0.14, -0.18, 0.22, 0);
          const shiftX = sw * 7 * sc;
          const dh = 116 * sc;
          const dw = dh * (num(pajokiImg.naturalWidth, 130) / Math.max(1, num(pajokiImg.naturalHeight, 260)));
          const rig = getRiggedPajokiLayers(entry.spriteKey, pajokiImg);

          ctx.translate(px + shiftX, py);
          ctx.rotate(leanAngle);

          if (rig) {
            // Animasi ayunan lengan kiri penyeimbang & lengan kanan pelempar dari sprite asli
            const followWave = t.released ? Math.sin(animTime * 8 + px * 0.05) * 0.16 : 0;
            const rightRot = computePajokiThrowArmRot(sw) + followWave;
            const leftRot = t.released
              ? 0.45 - followWave * 0.8
              : 0.18 + Math.max(-0.5, sw) * 0.58;

            const lpx = -dw * 0.5 + rig.leftPivotX * dw;
            const lpy = -dh + rig.leftPivotY * dh;
            const rpx = -dw * 0.5 + rig.rightPivotX * dw;
            const rpy = -dh + rig.rightPivotY * dh;

            const drawPajokiArm = (armCanvas, pivX, pivY, rot) => {
              ctx.save();
              ctx.translate(pivX, pivY);
              ctx.rotate(rot);
              ctx.drawImage(armCanvas, -pivX - dw * 0.5, -pivY - dh, dw, dh);
              ctx.restore();
            };

            // Lengan kiri penyeimbang di belakang badan
            drawPajokiArm(rig.leftArm, lpx, lpy, leftRot);
            // Badan + kepala + destar/deta/tikuluak utuh
            ctx.drawImage(rig.body, -dw * 0.5, -dh, dw, dh);
            // Lengan kanan pelempar di depan bahu agar ayunan lemparan sangat jelas!
            drawPajokiArm(rig.rightArm, rpx, rpy, rightRot);

            // Efek busur angin lembut saat lengan mengayun cepat melempar itiak (bukan garis kuning kaku!)
            if (sw > 0.15 && sw < 0.98) {
              ctx.save();
              ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
              ctx.lineWidth = 2.5 * sc;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.arc(rpx, rpy, 34 * sc, -1.25, 0.35);
              ctx.stroke();
              ctx.restore();
            }
          } else {
            ctx.drawImage(pajokiImg, -dw * 0.5, -dh, dw, dh);
          }
          ctx.restore();

          if (entry.isPlayer) {
            const bounceY = Math.sin(animTime * 6) * 3;
            const badgeY = py - 134 * sc + bounceY;
            ctx.fillStyle = '#eab308';
            roundedRectPath(ctx, px - 48, badgeY, 96, 22, 6);
            ctx.fill();
            ctx.strokeStyle = '#18181b';
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.fillStyle = '#eab308';
            ctx.beginPath();
            ctx.moveTo(px - 6, badgeY + 22);
            ctx.lineTo(px + 6, badgeY + 22);
            ctx.lineTo(px, badgeY + 29);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#18181b';
            ctx.font = 'bold 11px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('PAJOKI KAMU', px, badgeY + 15);
          } else {
            ctx.fillStyle = 'rgba(24, 24, 27, 0.8)';
            roundedRectPath(ctx, px - 22, py - 122 * sc, 44, 15, 4);
            ctx.fill();
            ctx.fillStyle = '#f8fafc';
            ctx.font = 'bold 9.5px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText(entry.label, px, py - 111 * sc);
          }
          continue;
        }

        ctx.save();
        ctx.translate(px, py);
        ctx.scale(sc, sc);

        // Legs
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-7, -24, 6, 24);
        ctx.fillRect(2, -24, 6, 24);

        // Taluak Balango shirt + golden songket waist wrap
        ctx.fillStyle = tunicColor;
        roundedRectPath(ctx, -12, -58, 24, 36, 5);
        ctx.fill();
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-12, -30, 24, 6);
        drawPucuakRabuangTrim(ctx, -10, -30, 20, 5, '#18181b');

        // Head
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(0, -68, 9.5, 0, Math.PI * 2);
        ctx.fill();

        // Minangkabau angled deta/saluak (NOT blangkon)
        drawMinangDeta(ctx, 0, -72, 1.0, '#18181b', '#eab308');
        ctx.restore();

        // Throwing arm aligned with getThrowerHandPos kinematics
        ctx.save();
        ctx.strokeStyle = tunicColor;
        ctx.lineWidth = 7 * sc;
        ctx.beginPath();
        ctx.moveTo(hand.shoulderX, hand.shoulderY);
        ctx.lineTo(hand.x, hand.y);
        ctx.stroke();

        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(hand.x, hand.y, 4.2 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Badge above pajoki
        if (entry.isPlayer) {
          const bounceY = Math.sin(animTime * 6) * 3;
          const badgeY = py - 118 * sc + bounceY;
          ctx.fillStyle = '#eab308';
          roundedRectPath(ctx, px - 48, badgeY, 96, 22, 6);
          ctx.fill();
          ctx.strokeStyle = '#18181b';
          ctx.lineWidth = 2;
          ctx.stroke();

          ctx.fillStyle = '#eab308';
          ctx.beginPath();
          ctx.moveTo(px - 6, badgeY + 22);
          ctx.lineTo(px + 6, badgeY + 22);
          ctx.lineTo(px, badgeY + 29);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#18181b';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('PAJOKI KAMU', px, badgeY + 15);
        } else {
          ctx.fillStyle = 'rgba(24, 24, 27, 0.72)';
          roundedRectPath(ctx, px - 20, py - 102 * sc, 40, 14, 4);
          ctx.fill();
          ctx.fillStyle = '#f8fafc';
          ctx.font = 'bold 9px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(entry.label, px, py - 92 * sc);
        }
      }

      ctx.restore();
    }

    _drawFinishGate(ctx, finishWorldX, playerDistM, metersToPx, animTime) {
      const fx = VIEWPORT.playerScreenX + (finishWorldX - playerDistM) * metersToPx;
      if (fx < -160 || fx > this.viewport.width + 160) return;

      const gY = this.viewport.groundY;
      ctx.save();

      ctx.fillStyle = '#78350f';
      ctx.fillRect(fx - 14, 155, 12, gY - 150);
      ctx.fillRect(fx + 36, 155, 12, gY - 150);

      drawPucuakRabuangTrim(ctx, fx - 14, 340, 12, 8, '#eab308');
      drawPucuakRabuangTrim(ctx, fx + 36, 340, 12, 8, '#eab308');

      // Curved Minang gonjong crown atop finish gate
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.moveTo(fx - 36, 126);
      ctx.quadraticCurveTo(fx - 8, 152, fx + 17, 136);
      ctx.quadraticCurveTo(fx + 42, 152, fx + 70, 126);
      ctx.lineTo(fx + 54, 158);
      ctx.lineTo(fx - 20, 158);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(fx - 36, 126, 3, 0, Math.PI * 2);
      ctx.arc(fx + 70, 126, 3, 0, Math.PI * 2);
      ctx.fill();

      drawMarawaBanner(ctx, fx - 20, 158, 74, 28);
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 2;
      ctx.strokeRect(fx - 20, 158, 74, 28);

      drawWavingMarawaFlag(ctx, fx - 44, 102, 30, 22, animTime, 0.3);
      drawWavingMarawaFlag(ctx, fx + 48, 102, 30, 22, animTime, 1.9);

      // Rippling vertical Marawa finish ribbon spanning the flight corridor
      const ribbonCount = 10;
      for (let i = 0; i < ribbonCount; i += 1) {
        const segWave = Math.sin(animTime * 6 + i * 0.7) * 4;
        ctx.fillStyle = i % 3 === 0 ? MARAWA_COLORS.black : i % 3 === 1 ? MARAWA_COLORS.red : MARAWA_COLORS.yellow;
        ctx.fillRect(fx + 11 + segWave, 192 + i * 42, 12, 34);
      }

      ctx.fillStyle = 'rgba(24, 24, 27, 0.86)';
      roundedRectPath(ctx, fx - 14, 130, 62, 20, 5);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('FINISH', fx + 17, 145);
      ctx.restore();
    }

    _drawEntities(ctx, entities, playerDistM, metersToPx, animTime) {
      if (!Array.isArray(entities)) return;
      const gY = this.viewport.groundY;

      for (const item of entities) {
        if (!item || item.collected) continue;

        // Shield knock-out spinning obstacle trajectory
        if (item.knockedOut) {
          const kx = num(item.kx, -200);
          const ky = num(item.ky, 300);
          if (kx < -160 || kx > this.viewport.width + 160 || ky > this.viewport.height + 160) continue;
          ctx.save();
          ctx.translate(kx, ky);
          ctx.rotate(num(item.krot, 0));
          this._drawObstacleShape(ctx, item.type, 0, 0, gY, animTime, true);
          ctx.restore();
          continue;
        }

        const sx = VIEWPORT.playerScreenX + (num(item.m, 0) - playerDistM) * metersToPx;
        if (sx < -120 || sx > this.viewport.width + 120) continue;
        const iy = num(item.y, 300);

        ctx.save();
        if (item.type === 'updraft') {
          const w = Math.max(24, num(item.w, 66));
          const h = Math.max(60, num(item.h, 250));
          const topY = iy - h * 0.5;
          const grad = ctx.createLinearGradient(sx, topY + h, sx, topY);
          grad.addColorStop(0, 'rgba(56, 189, 248, 0.05)');
          grad.addColorStop(0.5, 'rgba(125, 211, 252, 0.35)');
          grad.addColorStop(1, 'rgba(224, 242, 254, 0.05)');
          ctx.fillStyle = grad;
          ctx.fillRect(sx - w * 0.5, topY, w, h);

          const pulse = Math.sin(animTime * 6 + num(item.m)) * 5;
          ctx.strokeStyle = '#bae6fd';
          ctx.lineWidth = 2.5;
          for (let i = -1; i <= 1; i += 1) {
            const ry = topY + h * 0.5 + ((animTime * 90 + i * 50) % Math.max(40, h - 40)) - (h - 40) * 0.5;
            ctx.beginPath();
            ctx.arc(sx + pulse * 0.4, ry, 18 - Math.abs(i) * 3, Math.PI * 1.1, Math.PI * 1.9);
            ctx.stroke();
          }
        } else if (item.type === 'chili') {
          const bob = Math.sin(animTime * 6 + num(item.m) * 0.2) * 5;
          ctx.translate(sx, iy + bob);
          ctx.fillStyle = 'rgba(239, 68, 68, 0.28)';
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.fill();

          const chiliImg = this._getSprite('chili');
          if (chiliImg) {
            const tilt = Math.sin(animTime * 5 + num(item.m) * 0.3) * 0.1;
            const dh = 56;
            const dw = dh * (num(chiliImg.naturalWidth, 128) / Math.max(1, num(chiliImg.naturalHeight, 160)));
            ctx.rotate(tilt);
            ctx.drawImage(chiliImg, -dw * 0.5, -dh * 0.5, dw, dh);
          } else {
            // Red chili pod fallback
            ctx.fillStyle = '#dc2626';
            ctx.beginPath();
            ctx.moveTo(-6, -10);
            ctx.quadraticCurveTo(10, -4, 4, 15);
            ctx.quadraticCurveTo(-10, 6, -6, -10);
            ctx.closePath();
            ctx.fill();

            ctx.strokeStyle = '#16a34a';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(-4, -10);
            ctx.lineTo(-1, -17);
            ctx.stroke();
          }
        } else if (item.type === 'padi') {
          const bob = Math.sin(animTime * 5 + num(item.m) * 0.2) * 5;
          ctx.translate(sx, iy + bob);
          ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = '#18181b';
          ctx.lineWidth = 5;
          for (let a = -2; a <= 2; a += 1) {
            ctx.beginPath();
            ctx.moveTo(0, 14);
            ctx.quadraticCurveTo(a * 5, -2, a * 7, -16);
            ctx.stroke();
          }
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 3;
          for (let a = -2; a <= 2; a += 1) {
            ctx.beginPath();
            ctx.moveTo(0, 13);
            ctx.quadraticCurveTo(a * 5, -2, a * 7, -15);
            ctx.stroke();
          }
          ctx.fillStyle = '#dc2626';
          ctx.strokeStyle = '#18181b';
          ctx.lineWidth = 1.5;
          ctx.fillRect(-7, 3, 14, 5);
          ctx.strokeRect(-7, 3, 14, 5);
        } else if (item.type === 'kite' || item.type === 'scarecrow') {
          this._drawObstacleShape(ctx, item.type, sx, iy, gY, animTime, false, num(item.m));
        }
        ctx.restore();
      }
    }

    _drawObstacleShape(ctx, type, sx, sy, groundY, animTime, isKnockedOut = false, mSeed = 0) {
      if (type === 'kite') {
        const swayX = isKnockedOut ? 0 : Math.sin(animTime * 3.2 + mSeed * 0.1) * 7;
        if (!isKnockedOut) {
          ctx.strokeStyle = 'rgba(255,255,255,0.55)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(sx + swayX, sy + 18);
          ctx.lineTo(sx - 18, groundY);
          ctx.stroke();
        }

        ctx.translate(sx + swayX, sy);
        if (!isKnockedOut) ctx.rotate(Math.sin(animTime * 3.2) * 0.12);

        const kiteImg = this._getSprite('kite');
        if (kiteImg) {
          const dh = 98;
          const dw = dh * (num(kiteImg.naturalWidth, 172) / Math.max(1, num(kiteImg.naturalHeight, 220)));
          ctx.drawImage(kiteImg, -dw * 0.5, -dh * 0.44, dw, dh);
          return;
        }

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

        ctx.strokeStyle = '#eab308';
        ctx.beginPath();
        ctx.moveTo(0, 24);
        ctx.quadraticCurveTo(10, 38, -6, 52);
        ctx.stroke();
        return;
      }

      // Scarecrow (orang-orangan sawah)
      const scarecrowImg = this._getSprite('scarecrow');
      if (scarecrowImg) {
        const dh = 140;
        const dw = dh * (num(scarecrowImg.naturalWidth, 204) / Math.max(1, num(scarecrowImg.naturalHeight, 240)));
        if (isKnockedOut) {
          ctx.drawImage(scarecrowImg, -dw * 0.5, -dh * 0.5, dw, dh);
        } else {
          ctx.save();
          ctx.translate(sx, groundY + 4);
          ctx.rotate(Math.sin(animTime * 2.2 + mSeed * 0.15) * 0.03);
          ctx.drawImage(scarecrowImg, -dw * 0.5, -dh, dw, dh);
          ctx.restore();
        }
        return;
      }

      if (!isKnockedOut) {
        ctx.strokeStyle = '#78350f';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(sx, groundY + 4);
        ctx.lineTo(sx, sy - 20);
        ctx.stroke();
      }
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(sx - 24, sy - 6);
      ctx.lineTo(sx + 24, sy - 6);
      ctx.stroke();

      ctx.fillStyle = '#d97706';
      roundedRectPath(ctx, sx - 13, sy - 14, 26, 36, 4);
      ctx.fill();

      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.arc(sx, sy - 26, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#92400e';
      ctx.beginPath();
      ctx.moveTo(sx - 18, sy - 30);
      ctx.lineTo(sx, sy - 44);
      ctx.lineTo(sx + 18, sy - 30);
      ctx.closePath();
      ctx.fill();
    }

    _drawDucks(ctx, state, playerDistM, metersToPx, cameraX, animTime) {
      const phase = state.phase || 'launching';
      const inHands = phase === 'launching' || phase === 'throwing';
      const duckBuild = state.duckBuild && typeof state.duckBuild === 'object' ? state.duckBuild : {};
      const turboEffect = duckBuild.turboEffect || 'speed';
      const rivals = Array.isArray(state.rivals) ? state.rivals : [];
      const playerSpriteKey = resolvePlayerDuckSpriteKey(duckBuild);
      const rivalPool = ['itik1', 'itik3', 'itik2', 'itik4'].filter((k) => k !== playerSpriteKey);

      rivals.forEach((r, idx) => {
        if (!r) return;
        // Rival yang sudah dilempar duluan (setelah 1-2-3 LAPEH!) langsung terbang mengikuti distM walau player masih di start
        const rivalInHands = inHands && !(r.thrower && r.thrower.released);
        const sx = rivalInHands
          ? num(r.screenX, 180) - cameraX
          : VIEWPORT.playerScreenX + (num(r.distM, 0) - playerDistM) * metersToPx;
        if (sx < -120 || sx > this.viewport.width + 120) return;
        const sy = num(r.y, 300);
        const spriteKey = r.spriteKey || rivalPool[idx % rivalPool.length];
        this._drawSingleDuck(ctx, {
          sx,
          sy,
          vy: num(r.vy, 0),
          flapPhase: num(r.flapPhase, 0),
          primary: safeColor(r.bodyColor, '#a98467'),
          accent: safeColor(r.bandColor, '#0284c7'),
          spriteKey,
          isPlayer: false,
          isNemesis: Boolean(r.isNemesis),
          isStunned: false,
          isEliminated: false,
          isTurbo: num(r.boostTimer, 0) > 0,
          turboEffect: r.turboEffect || (r.isNemesis ? 'speed' : 'lift'),
          name: r.name || 'Rival',
          animTime,
        });
      });

      const p = state.player && typeof state.player === 'object' ? state.player : null;
      if (p) {
        const px = inHands ? num(p.screenX, 250) - cameraX : num(p.screenX, VIEWPORT.playerScreenX);
        const py = num(p.y, 360);
        const invuln = num(p.invulnTimer, 0);
        if (invuln <= 0 || Math.floor(animTime * 16) % 2 === 0) {
          this._drawSingleDuck(ctx, {
            sx: px,
            sy: py,
            vy: num(p.vy, 0),
            flapPhase: num(p.flapPhase, 0),
            primary: safeColor(duckBuild.primaryColor, '#1f2937'),
            accent: safeColor(duckBuild.accentColor, '#eab308'),
            spriteKey: playerSpriteKey,
            isPlayer: true,
            isNemesis: false,
            isStunned: num(p.stunTimer, 0) > 0,
            isEliminated: phase === 'eliminated',
            isTurbo: num(p.turboTimer, 0) > 0,
            turboEffect,
            name: duckBuild.duckName || 'Itiak Kamu',
            animTime,
          });
        }
      }
    }

    _drawSingleDuck(ctx, opts) {
      const { sx, sy, vy, flapPhase, primary, accent, spriteKey, isPlayer, isNemesis, isStunned, isEliminated, isTurbo, turboEffect, name, animTime } = opts;
      const duckImg = spriteKey ? this._getSprite(spriteKey) : null;
      ctx.save();
      ctx.translate(sx, sy);

      if (isTurbo && !isEliminated) {
        if (turboEffect === 'shield') {
          ctx.strokeStyle = '#facc15';
          ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, isPlayer ? 44 : 38, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (turboEffect === 'lift') {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.ellipse(0, 18, 34, 11, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(239, 68, 68, 0.5)';
          ctx.beginPath();
          ctx.moveTo(-22, -10);
          ctx.lineTo(-62 - Math.sin(animTime * 24) * 10, 0);
          ctx.lineTo(-22, 10);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Y-down tilt: negative vy = climbing (tilt up -> negative rotation)
      const tilt = isEliminated
        ? 0.45
        : isStunned
          ? Math.sin(animTime * 26) * 0.35
          : clamp(vy * 0.0012, -0.42, 0.42, 0);
      ctx.rotate(tilt);

      if (duckImg) {
        const drawW = isPlayer ? 94 : 84;
        const drawH = drawW * (num(duckImg.naturalHeight, 240) / Math.max(1, num(duckImg.naturalWidth, 280)));
        const rig = getRiggedDuckLayers(spriteKey, duckImg);

        if (rig) {
          const sinFront = isEliminated ? -0.45 : Math.sin(flapPhase);
          const sinBack = isEliminated ? -0.45 : Math.sin(flapPhase - 0.38);
          // Sayap mengepak nyata naik (+1.06) hingga menyapu turun (-0.78) di sekitar sendi bahu itik!
          const frontScaleY = isEliminated ? -0.35 : 0.14 + sinFront * 0.92;
          const backScaleY = isEliminated ? -0.35 : 0.12 + sinBack * 0.9;
          const frontRot = isEliminated ? 0.35 : (1 - sinFront) * 0.18;
          const backRot = isEliminated ? 0.3 : (1 - sinBack) * 0.14;
          const bodyBobY = isEliminated ? 2 : -sinFront * 2.4;

          const drawFlappingWing = (wingCanvas, pxNorm, pyNorm, scaleY, rot) => {
            const px = -drawW * 0.5 + pxNorm * drawW;
            const py = -drawH * 0.5 + pyNorm * drawH + bodyBobY;
            ctx.save();
            ctx.translate(px, py);
            ctx.rotate(rot);
            // Hindari nilai 0 tepat pada scaleY agar canvas tidak membuang matrix
            const safeScaleY = Math.abs(scaleY) < 0.06 ? (scaleY < 0 ? -0.06 : 0.06) : scaleY;
            ctx.scale(1, safeScaleY);
            ctx.drawImage(wingCanvas, -pxNorm * drawW, -pyNorm * drawH, drawW, drawH);
            ctx.restore();
          };

          // 1. Sayap belakang mengepak di belakang badan
          drawFlappingWing(rig.backWing, rig.backPivotX, rig.backPivotY, backScaleY, backRot);

          // 2. Badan, kepala, paruh, ekor, kaki & deta/suntiang tetap tajam & utuh
          ctx.save();
          ctx.translate(0, bodyBobY);
          ctx.drawImage(rig.body, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
          ctx.restore();

          // 3. Sayap depan mengepak penuh naik-turun di depan badan
          drawFlappingWing(rig.frontWing, rig.frontPivotX, rig.frontPivotY, frontScaleY, frontRot);

          // Garis hembusan angin halus saat kepakan turun kuat agar gerakan kepakan makin terasa
          if (!isEliminated && sinFront < -0.55) {
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(-drawW * 0.08, drawH * 0.12, drawW * 0.22, 0.35, 1.35);
            ctx.stroke();
            ctx.restore();
          }
        } else {
          const flapY = isEliminated ? 0.92 : 1 + Math.sin(flapPhase) * 0.11;
          const flapX = isEliminated ? 1.05 : 1 - Math.sin(flapPhase) * 0.04;
          ctx.save();
          ctx.scale(flapX, flapY);
          ctx.drawImage(duckImg, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
          ctx.restore();
        }

        if (isEliminated) {
          ctx.fillStyle = '#57534e';
          ctx.beginPath();
          ctx.arc(-8, 12, 8, 0, Math.PI * 2);
          ctx.arc(10, 13, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();

        if (isStunned && !isEliminated) {
          ctx.save();
          ctx.fillStyle = '#fde047';
          ctx.strokeStyle = '#18181b';
          ctx.lineWidth = 1.5;
          for (let s = 0; s < 3; s += 1) {
            const ang = animTime * 7 + (s * Math.PI * 2) / 3;
            const starX = sx + Math.cos(ang) * 22;
            const starY = sy - 38 + Math.sin(ang) * 7;
            ctx.beginPath();
            ctx.arc(starX, starY, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }

        if (isPlayer) {
          ctx.save();
          ctx.font = 'bold 12px sans-serif';
          ctx.textAlign = 'center';
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = 'rgba(24, 24, 27, 0.9)';
          ctx.strokeText(name, sx, sy - 46);
          ctx.fillStyle = '#fde047';
          ctx.fillText(name, sx, sy - 46);
          ctx.restore();
        } else if (isNemesis) {
          ctx.save();
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.lineWidth = 3;
          ctx.strokeStyle = 'rgba(24, 24, 27, 0.85)';
          ctx.strokeText(name, sx, sy - 42);
          ctx.fillStyle = '#fca5a5';
          ctx.fillText(name, sx, sy - 42);
          ctx.restore();
        }
        return;
      }

      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 12, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.moveTo(-17, -2);
      ctx.lineTo(-27, -9);
      ctx.lineTo(-22, 4);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = primary;
      ctx.beginPath();
      ctx.arc(16, -9, 8.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(23, -11);
      ctx.lineTo(33, -8);
      ctx.lineTo(23, -5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(18, -11, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.arc(18.7, -11, 1.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.fillRect(6, -5, 11, 4);

      const wingAngle = isEliminated ? 0.25 : Math.sin(flapPhase) * 0.78;
      ctx.save();
      ctx.translate(-2, -2);
      ctx.rotate(wingAngle);
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(-3, -6, 12, 6, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (isEliminated) {
        ctx.fillStyle = '#57534e';
        ctx.beginPath();
        ctx.arc(-6, 7, 7, 0, Math.PI * 2);
        ctx.arc(8, 8, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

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

      if (isPlayer) {
        ctx.save();
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fde047';
        ctx.fillText(name, sx, sy - 28);
        ctx.restore();
      }
    }

    _drawParticles(ctx, particles) {
      if (!Array.isArray(particles)) return;
      for (const p of particles) {
        if (!p) continue;
        const alpha = clamp(num(p.life, 0) / Math.max(0.01, num(p.maxLife, 1)), 0, 1, 0);
        if (alpha <= 0) continue;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color || '#fde047';
        ctx.beginPath();
        ctx.arc(num(p.x), num(p.y), Math.max(1.5, num(p.size, 4)), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    _drawPopups(ctx, popups) {
      if (!Array.isArray(popups)) return;
      for (const pop of popups) {
        if (!pop || !pop.text) continue;
        const sx = num(pop.x);
        const sy = num(pop.y);
        const alpha = clamp(num(pop.life, 0) / 0.95, 0, 1, 0);
        if (alpha <= 0) continue;

        const label = String(pop.text);
        const pillW = Math.max(100, label.length * 7.6 + 22);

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

    _drawWeatherOverlay(ctx, cond, animTime, currentWind) {
      const w = this.viewport.width;
      const h = this.viewport.height;

      if (cond === 'gerimis') {
        ctx.save();
        ctx.strokeStyle = 'rgba(224, 242, 254, 0.36)';
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 42; i += 1) {
          const rx = ((i * 67 + animTime * 260) % (w + 60)) - 30;
          const ry = (i * 93 + animTime * 580) % h;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 8, ry + 18);
          ctx.stroke();
        }
        ctx.restore();
      } else if (cond === 'berangin' || currentWind < -0.2) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 10; i += 1) {
          const wx = w - (((animTime * 480 + i * 160) % (w + 200)) - 100);
          const wy = 96 + (i % 5) * 90;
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
      const courseLen = Math.max(100, state.finishWorldX);
      const pDist = num(state.playerDistM, 0);

      // Top mini-track progress strip showing player & 3 rivals over 0..1000m
      const barX = 240;
      const barY = 18;
      const barW = w - 480;
      const barH = 10;

      ctx.save();
      ctx.fillStyle = 'rgba(24, 24, 27, 0.68)';
      roundedRectPath(ctx, barX - 12, barY - 8, barW + 24, 28, 8);
      ctx.fill();

      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      roundedRectPath(ctx, barX, barY, barW, barH, 5);
      ctx.fill();

      const rivals = Array.isArray(state.rivals) ? state.rivals : [];
      for (const r of rivals) {
        if (!r) continue;
        const pct = clamp(num(r.distM, 0) / courseLen, 0, 1, 0);
        ctx.fillStyle = r.isNemesis ? '#ef4444' : r.bandColor || '#38bdf8';
        ctx.beginPath();
        ctx.arc(barX + pct * barW, barY + barH * 0.5, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.arc(barX + clamp(pDist / courseLen, 0, 1, 0) * barW, barY + barH * 0.5, 7, 0, Math.PI * 2);
      ctx.fill();

      if (phase === 'launching') {
        const meterW = 360;
        const meterH = 26;
        const mx = (w - meterW) * 0.5;
        const my = 148;
        const meterVal = clamp(state.launchMeter, 0, 1, 0.2);
        const sweetHW = clamp(state.sweetHalfWidth, 0.04, 0.25, 0.128);
        const sweetLeft = clamp(0.54 - sweetHW, 0, 1, 0.412);
        const sweetRight = clamp(0.54 + sweetHW, 0, 1, 0.668);

        ctx.fillStyle = 'rgba(24, 24, 27, 0.86)';
        roundedRectPath(ctx, mx - 24, my - 46, meterW + 48, 108, 14);
        ctx.fill();
        ctx.strokeStyle = state.startSignalFired ? '#4ade80' : '#eab308';
        ctx.lineWidth = state.startSignalFired ? 2.5 : 2;
        ctx.stroke();

        ctx.fillStyle = state.startSignalFired ? '#86efac' : '#fde68a';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        const launchTitle = state.startSignalFired
          ? 'LAPEH! TEKAN SPASI / KLIK SEKARANG!'
          : state.time < 1.2
            ? 'CIEK (1)... TUNGGU ABA-ABA LAPEH!'
            : state.time < 2.4
              ? 'DUO (2)... TUNGGU ABA-ABA LAPEH!'
              : 'TIGO (3)... BERSIAP LEMPAR!';
        ctx.fillText(launchTitle, w * 0.5, my - 16);

        ctx.save();
        if (!state.startSignalFired) ctx.globalAlpha = 0.52;
        ctx.fillStyle = '#27272a';
        roundedRectPath(ctx, mx, my, meterW, meterH, 8);
        ctx.fill();

        // Exact sweet zone centered at 0.54 +/- sweetHalfWidth
        const sweetStart = mx + meterW * sweetLeft;
        const sweetW = Math.max(8, meterW * (sweetRight - sweetLeft));
        ctx.fillStyle = state.startSignalFired ? '#22c55e' : '#a16207';
        ctx.fillRect(sweetStart, my + 2, sweetW, meterH - 4);

        const ptrX = mx + meterVal * meterW;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(ptrX - 3, my - 4, 6, meterH + 8);
        ctx.restore();

        ctx.fillStyle = state.startSignalFired ? '#facc15' : '#cbd5e1';
        ctx.font = 'bold 11px sans-serif';
        ctx.fillText(
          state.startSignalFired ? 'SEMPURNA' : 'TERKUNCI — TUNGGU KATA "LAPEH!"',
          state.startSignalFired ? sweetStart + sweetW * 0.5 : w * 0.5,
          my + 44
        );
      } else if (phase === 'throwing') {
        ctx.fillStyle = 'rgba(24, 24, 27, 0.82)';
        roundedRectPath(ctx, w * 0.5 - 200, 120, 400, 54, 12);
        ctx.fill();
        ctx.fillStyle = '#facc15';
        ctx.font = 'bold 22px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('HUUP! PAJOKI MELEMPAR ITIAK!', w * 0.5, 154);
      } else if (phase === 'racing') {
        const p = state.player || {};
        const duckBuild = state.duckBuild || {};
        if (num(p.stunTimer, 0) > 0) {
          ctx.fillStyle = 'rgba(220, 38, 38, 0.88)';
          roundedRectPath(ctx, w * 0.5 - 150, 62, 300, 36, 10);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 15px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`STUN RINTANGAN (${num(p.stunTimer).toFixed(1)}s)`, w * 0.5, 85);
        } else if (num(p.turboTimer, 0) > 0) {
          ctx.fillStyle = 'rgba(234, 179, 8, 0.92)';
          roundedRectPath(ctx, w * 0.5 - 140, 62, 280, 36, 10);
          ctx.fill();
          ctx.fillStyle = '#18181b';
          ctx.font = 'bold 15px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`TURBO ${String(duckBuild.turboEffect || 'speed').toUpperCase()} AKTIF!`, w * 0.5, 85);
        }
      } else if (phase === 'finished') {
        const rank = Math.max(1, num(state.rank, 1));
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
        ctx.fillText(`Lintasan ${courseLen} meter tuntas!`, w * 0.5, 196);
      } else if (phase === 'eliminated') {
        ctx.fillStyle = 'rgba(127, 29, 29, 0.9)';
        roundedRectPath(ctx, w * 0.5 - 250, 128, 500, 86, 14);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.font = 'bold 22px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TERELIMINASI — JATUH KE SAWAH!', w * 0.5, 166);
        ctx.fillStyle = '#fee2e2';
        ctx.font = 'bold 14px sans-serif';
        ctx.fillText(`Jarak Ditempuh: ${Math.round(pDist)} meter`, w * 0.5, 194);
      }

      ctx.restore();
    }
  }

  let singletonRenderer = null;

  function drawRace(ctx, state) {
    if (!ctx || typeof ctx.fillRect !== 'function') return false;
    if (!singletonRenderer) {
      singletonRenderer = new RaceRenderer(ctx);
    } else {
      singletonRenderer.setContext(ctx);
    }
    return singletonRenderer.render(state);
  }

  return {
    RaceRenderer,
    drawRace,
    getThrowerHandPos,
    computePajokiThrowArmRot,
    resolvePlayerDuckSpriteKey,
    getSharedSpriteStore,
    isSpriteReady,
    getRiggedDuckLayers,
    getRiggedNpcLayers,
    getRiggedPajokiLayers,
    drawWavingMarawaFlag,
    drawMarawaBanner,
    drawPucuakRabuangTrim,
    roundedRectPath,
    SPRITE_MANIFEST,
    VIEWPORT,
    MARAWA_COLORS,
    SPECTATOR_TEMPLATES,
    WEATHER_PALETTES,
  };
});
