(function attachAIClientModule(rootFactory) {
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
    globalScope.PacuItiak.AIClient = exported;
  }
})(function createAIClientNamespace(globalScope) {
  'use strict';

  const DEFAULT_TIMEOUT_MS = 8500;
  const LEADERBOARD_CACHE_KEY = 'pacu_itiak_leaderboard_cache_v1';

  const FALLBACK_RACIK = Object.freeze({
    ok: true,
    source: 'local-ai',
    model: 'client-offline-fallback',
    fallback: true,
    duckName: 'Si Kumbang Harau',
    title: 'Sang Penembus Angin Lembah',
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
    coachQuote: 'Onde mande! Racikan ko sabana padu, siap tabang tinggi di Payakumbuh!',
    rival: {
      name: 'Si Putiang Beliung',
      title: 'Juara Bertahan Balai Panjang',
      strategy: 'Melesat agresif di awal lalu menjaga ketinggian stabil melewati layangan.',
      taunt: 'Lai talok malawan itiak juara Payakumbuh, sanak?',
      stats: { launchPower: 7, wingAgility: 6, stamina: 6, windResist: 6 },
      turboEffect: 'speed',
    },
    meta: { maxFlaps: 8, statTotal: 25, latencyMs: 0 },
  });

  function clampStat(val, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(3, Math.min(10, Math.round(n)));
  }

  function resolveFetch(customFetch) {
    if (typeof customFetch === 'function') return customFetch;
    if (globalScope && typeof globalScope.fetch === 'function') {
      return globalScope.fetch.bind(globalScope);
    }
    return null;
  }

  async function requestJson(url, options = {}, { fetchImpl, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
    const fn = resolveFetch(fetchImpl);
    if (!fn) throw new Error('Fetch API tidak tersedia');

    const hasAbort = typeof AbortController === 'function';
    const controller = hasAbort ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

    try {
      const res = await fn(url, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(options.headers || {}),
        },
        ...(controller ? { signal: controller.signal } : {}),
      });

      const rawText = typeof res.text === 'function' ? await res.text() : JSON.stringify(await res.json());
      let data = null;
      if (rawText && rawText.trim()) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
      }

      if (!res.ok) {
        const err = new Error((data && data.error) || `HTTP ${res.status}`);
        err.status = res.status;
        err.payload = data;
        throw err;
      }

      if (!data || typeof data !== 'object') {
        throw new Error('Respons server bukan objek JSON valid');
      }
      return data;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function buildOfflineCommentary(rawTelemetry) {
    const telemetry = rawTelemetry && typeof rawTelemetry === 'object' ? rawTelemetry : {};
    const duckName = telemetry.duckName || 'Si Itiak Pacu';
    const eliminated = Boolean(telemetry.eliminated || telemetry.status === 'eliminated');
    const rank = eliminated ? 4 : Math.max(1, Math.min(4, Number(telemetry.rank) || 1));
    const sec = Number(telemetry.timeMs) > 0 ? (Number(telemetry.timeMs) / 1000).toFixed(2) : '0.00';
    const dist = Math.round(Number(telemetry.distance) || 0);
    const stuns = Math.max(0, Number(telemetry.obstaclesHit) || 0);
    const padi = Math.max(0, Number(telemetry.padiCollected) || 0);

    if (eliminated) {
      return {
        ok: true,
        source: 'local-ai',
        model: 'client-offline-fallback',
        fallback: true,
        title: 'Mandarat Darurat di Pematang',
        commentary: `Onde mande! ${duckName} kehabisan stamina lalu mendarat di sawah Payakumbuh pada jarak ${dist}m. Bangkit lagi jo racikan baru, sanak!`,
        tuoItiakTip: 'Ambil Padi Emas dan Updraft agar stamina kepakan tidak sampai habis sebelum finish.',
        mood: 'tereliminasi',
        highlights: [
          `Terhenti di jarak ${dist} meter`,
          stuns > 0 ? `Terkena stun rintangan ${stuns} kali` : 'Stamina habis sebelum garis finish Marawa',
        ],
      };
    }

    if (rank === 1) {
      return {
        ok: true,
        source: 'local-ai',
        model: 'client-offline-fallback',
        fallback: true,
        title: 'Rajo Langik Payakumbuh',
        commentary: `Rancak bana! ${duckName} finis juara #1 dalam ${sec} detik melewati garis Marawa!`,
        tuoItiakTip: 'Pertahankan lemparan di zona emas dan simpan Turbo untuk akselerasi akhir.',
        mood: 'juara',
        highlights: [
          `Finis peringkat #1 dalam ${sec} detik`,
          padi > 0 ? `Mengumpulkan ${padi} Padi Emas` : 'Terbang agresif hingga garis finish',
        ],
      };
    }

    if (rank <= 3) {
      return {
        ok: true,
        source: 'local-ai',
        model: 'client-offline-fallback',
        fallback: true,
        title: 'Pendekar Podium Lembah Harau',
        commentary: `Sabana mantap, sanak! ${duckName} mengamankan podium #${rank} (${sec} detik) di atas sawah Payakumbuh.`,
        tuoItiakTip:
          stuns > 0
            ? 'Hindari orang-orangan sawah & layangan agar tidak kena stun 1 detik.'
            : 'Aktifkan Turbo saat jalur lurus untuk menyalip pemuncak klasemen.',
        mood: 'podium',
        highlights: [`Finis podium #${rank} dalam ${sec} detik`],
      };
    }

    return {
      ok: true,
      source: 'local-ai',
      model: 'client-offline-fallback',
      fallback: true,
      title: 'Pejuang Sawah Balai Panjang',
      commentary: `Semangat pantang suruik! ${duckName} tetap tuntas ke garis finish di posisi #${rank} (${sec} detik).`,
      tuoItiakTip: 'Coba racikan kaya stamina (beras pulut, jagung, madu) agar kapasitas kepakan lebih panjang.',
      mood: 'berjuang',
      highlights: [`Finis peringkat #${rank} dalam ${sec} detik`],
    };
  }

  function normalizeRacikPayload(raw, req = {}) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const fb = FALLBACK_RACIK;
    const rawStats = src.stats && typeof src.stats === 'object' ? src.stats : {};
    const stats = {
      launchPower: clampStat(rawStats.launchPower, fb.stats.launchPower),
      wingAgility: clampStat(rawStats.wingAgility, fb.stats.wingAgility),
      stamina: clampStat(rawStats.stamina, fb.stats.stamina),
      windResist: clampStat(rawStats.windResist, fb.stats.windResist),
    };
    const rawApp = src.appearance && typeof src.appearance === 'object' ? src.appearance : {};
    const rawTurbo = src.turboSkill && typeof src.turboSkill === 'object' ? src.turboSkill : {};
    const rawWeather = src.weather && typeof src.weather === 'object' ? src.weather : {};
    const rawRival = src.rival && typeof src.rival === 'object' ? src.rival : {};
    const rawRivalStats = rawRival.stats && typeof rawRival.stats === 'object' ? rawRival.stats : {};

    return {
      ok: true,
      source: typeof src.source === 'string' && src.source.trim() ? src.source : 'local-ai',
      model: typeof src.model === 'string' && src.model.trim() ? src.model : 'local-heuristic-v1',
      fallback: Boolean(src.fallback),
      ...(src.fallbackReason ? { fallbackReason: src.fallbackReason } : {}),
      recipe: src.recipe || req.recipe || 'Dedak padi emas Payakumbuh',
      duckName: (typeof src.duckName === 'string' && src.duckName.trim()) || req.duckName || fb.duckName,
      title: (typeof src.title === 'string' && src.title.trim()) || fb.title,
      appearance: {
        primaryColor: rawApp.primaryColor || fb.appearance.primaryColor,
        accentColor: rawApp.accentColor || fb.appearance.accentColor,
        accessory: rawApp.accessory || fb.appearance.accessory,
      },
      stats,
      turboSkill: {
        name: rawTurbo.name || fb.turboSkill.name,
        effect: ['speed', 'shield', 'lift'].includes(String(rawTurbo.effect || '').toLowerCase())
          ? String(rawTurbo.effect).toLowerCase()
          : fb.turboSkill.effect,
        description: rawTurbo.description || fb.turboSkill.description,
      },
      weather: {
        condition: ['cerah', 'berangin', 'gerimis', 'kabut'].includes(String(rawWeather.condition || '').toLowerCase())
          ? String(rawWeather.condition).toLowerCase()
          : fb.weather.condition,
        label: rawWeather.label || fb.weather.label,
        windStrength: Number.isFinite(Number(rawWeather.windStrength)) ? Number(rawWeather.windStrength) : fb.weather.windStrength,
        description: rawWeather.description || fb.weather.description,
      },
      coachQuote: (typeof src.coachQuote === 'string' && src.coachQuote.trim()) || fb.coachQuote,
      rival: {
        name: rawRival.name || fb.rival.name,
        title: rawRival.title || fb.rival.title,
        strategy: rawRival.strategy || fb.rival.strategy,
        taunt: rawRival.taunt || fb.rival.taunt,
        stats: {
          launchPower: clampStat(rawRivalStats.launchPower, fb.rival.stats.launchPower),
          wingAgility: clampStat(rawRivalStats.wingAgility, fb.rival.stats.wingAgility),
          stamina: clampStat(rawRivalStats.stamina, fb.rival.stats.stamina),
          windResist: clampStat(rawRivalStats.windResist, fb.rival.stats.windResist),
        },
        turboEffect: ['speed', 'shield', 'lift'].includes(String(rawRival.turboEffect || '').toLowerCase())
          ? String(rawRival.turboEffect).toLowerCase()
          : fb.rival.turboEffect,
      },
      meta: {
        ...(src.meta && typeof src.meta === 'object' ? src.meta : {}),
        maxFlaps: stats.stamina + 2,
        statTotal: stats.launchPower + stats.wingAgility + stats.stamina + stats.windResist,
      },
    };
  }

  function normalizeKomentatorPayload(raw, telemetry = {}) {
    const fb = buildOfflineCommentary(telemetry);
    const src = raw && typeof raw === 'object' ? raw : {};
    const validMoods = new Set(['juara', 'podium', 'berjuang', 'tereliminasi']);
    const moodRaw = String(src.mood || '').trim().toLowerCase();
    const highlights = Array.isArray(src.highlights)
      ? src.highlights.filter((h) => typeof h === 'string' && h.trim()).slice(0, 3)
      : [];

    return {
      ok: true,
      source: typeof src.source === 'string' && src.source.trim() ? src.source : fb.source,
      model: typeof src.model === 'string' && src.model.trim() ? src.model : fb.model,
      fallback: Boolean(src.fallback),
      ...(src.fallbackReason ? { fallbackReason: src.fallbackReason } : {}),
      title: (typeof src.title === 'string' && src.title.trim()) || fb.title,
      commentary: (typeof src.commentary === 'string' && src.commentary.trim()) || fb.commentary,
      tuoItiakTip: (typeof src.tuoItiakTip === 'string' && src.tuoItiakTip.trim()) || fb.tuoItiakTip,
      mood: validMoods.has(moodRaw) ? moodRaw : fb.mood,
      highlights: highlights.length > 0 ? highlights : fb.highlights,
      meta: src.meta && typeof src.meta === 'object' ? src.meta : { latencyMs: 0 },
    };
  }

  function normalizeLeaderboardEntries(entries) {
    if (!Array.isArray(entries)) return [];
    return entries
      .filter((item) => item && typeof item === 'object' && item.duckName)
      .map((item) => {
        const timeMs = Number(item.timeMs) > 0 ? Math.round(Number(item.timeMs)) : Math.round((Number(item.timeSeconds) || 0) * 1000);
        return {
          ...item,
          timeMs,
          timeSeconds: Number.isFinite(Number(item.timeSeconds))
            ? Number(item.timeSeconds)
            : Number((timeMs / 1000).toFixed(2)),
        };
      })
      .filter((item) => item.timeMs > 0)
      .sort((a, b) => a.timeMs - b.timeMs)
      .slice(0, 5);
  }

  function createAIClient(options = {}) {
    const baseUrl = String(options.baseUrl || '').replace(/\/+$/, '');
    const reqOpts = { fetchImpl: options.fetchImpl, timeoutMs: options.timeoutMs || DEFAULT_TIMEOUT_MS };
    const storage =
      options.storage ||
      (() => {
        try {
          return globalScope && globalScope.localStorage ? globalScope.localStorage : null;
        } catch {
          return null;
        }
      })();

    function readCachedEntries() {
      if (!storage || typeof storage.getItem !== 'function') return [];
      try {
        const raw = storage.getItem(LEADERBOARD_CACHE_KEY);
        return raw ? normalizeLeaderboardEntries(JSON.parse(raw)) : [];
      } catch {
        return [];
      }
    }

    function writeCachedEntries(entries) {
      if (!storage || typeof storage.setItem !== 'function') return;
      try {
        storage.setItem(LEADERBOARD_CACHE_KEY, JSON.stringify(normalizeLeaderboardEntries(entries)));
      } catch {
        // Ignore storage quota/private mode errors
      }
    }

    const state = {
      lastConfig: null,
      lastRacik: null,
      lastKomentator: null,
      lastLeaderboard: null,
      cachedEntries: readCachedEntries(),
    };

    async function getConfig() {
      try {
        const data = await requestJson(`${baseUrl}/api/config`, { method: 'GET' }, reqOpts);
        state.lastConfig = data;
        return data;
      } catch {
        const fallback = {
          ok: true,
          mode: 'local-ai',
          provider: 'local-ai',
          model: 'client-offline-fallback',
          fallbackReady: true,
        };
        state.lastConfig = fallback;
        return fallback;
      }
    }

    async function racikItiak(req = {}) {
      const payload = req && typeof req === 'object' ? req : {};
      try {
        const data = await requestJson(
          `${baseUrl}/api/racik-itiak`,
          {
            method: 'POST',
            body: JSON.stringify({
              recipe: payload.recipe,
              duckName: payload.duckName,
              playerName: payload.playerName,
            }),
          },
          reqOpts
        );
        const normalized = normalizeRacikPayload(data, payload);
        state.lastRacik = normalized;
        return normalized;
      } catch {
        const fallback = normalizeRacikPayload(
          {
            ...FALLBACK_RACIK,
            fallback: true,
            fallbackReason: 'client_offline',
          },
          payload
        );
        state.lastRacik = fallback;
        return fallback;
      }
    }

    async function getKomentator(telemetry = {}) {
      const safeTelemetry = telemetry && typeof telemetry === 'object' ? telemetry : {};
      try {
        const data = await requestJson(
          `${baseUrl}/api/komentator`,
          {
            method: 'POST',
            body: JSON.stringify(safeTelemetry),
          },
          reqOpts
        );
        const normalized = normalizeKomentatorPayload(data, safeTelemetry);
        state.lastKomentator = normalized;
        return normalized;
      } catch {
        const fallback = {
          ...buildOfflineCommentary(safeTelemetry),
          fallbackReason: 'client_offline',
        };
        state.lastKomentator = fallback;
        return fallback;
      }
    }

    async function getLeaderboard() {
      try {
        const data = await requestJson(`${baseUrl}/api/leaderboard`, { method: 'GET' }, reqOpts);
        const entries = normalizeLeaderboardEntries(data.entries);
        state.cachedEntries = entries;
        writeCachedEntries(entries);
        const normalized = {
          ok: true,
          limit: 5,
          count: entries.length,
          entries,
          fromCache: false,
        };
        state.lastLeaderboard = normalized;
        return normalized;
      } catch {
        const entries = state.cachedEntries.length > 0 ? state.cachedEntries : readCachedEntries();
        const fallback = {
          ok: false,
          limit: 5,
          count: entries.length,
          entries,
          fromCache: entries.length > 0,
        };
        state.lastLeaderboard = fallback;
        return fallback;
      }
    }

    async function submitLeaderboard(entry = {}) {
      const safeEntry = entry && typeof entry === 'object' ? entry : {};
      try {
        const data = await requestJson(
          `${baseUrl}/api/leaderboard`,
          {
            method: 'POST',
            body: JSON.stringify(safeEntry),
          },
          reqOpts
        );
        const entries = normalizeLeaderboardEntries(data.entries);
        state.cachedEntries = entries;
        writeCachedEntries(entries);
        const normalized = {
          ...data,
          ok: true,
          entries,
          count: entries.length,
          fromCache: false,
        };
        state.lastLeaderboard = normalized;
        return normalized;
      } catch (err) {
        const entries =
          state.cachedEntries.length > 0
            ? state.cachedEntries
            : (state.lastLeaderboard && state.lastLeaderboard.entries) || readCachedEntries();
        return {
          ok: false,
          saved: false,
          madeTop5: false,
          position: null,
          error: (err && err.message) || 'Gagal menyimpan papan skor',
          entries,
          count: entries.length,
          fromCache: entries.length > 0,
        };
      }
    }

    return {
      getConfig,
      racikItiak,
      getKomentator,
      getLeaderboard,
      submitLeaderboard,
      getSnapshots: () => ({
        lastConfig: state.lastConfig,
        lastRacik: state.lastRacik,
        lastKomentator: state.lastKomentator,
        lastLeaderboard: state.lastLeaderboard,
      }),
    };
  }

  return {
    createAIClient,
    FALLBACK_RACIK,
    buildOfflineCommentary,
    normalizeRacikPayload,
    normalizeKomentatorPayload,
    normalizeLeaderboardEntries,
  };
});
