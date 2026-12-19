'use strict';

const crypto = require('crypto');
const {
  LEADERBOARD_PATH,
  LEADERBOARD_LIMIT,
  MAX_BODY_BYTES,
  LATENCY_TARGET_MS,
} = require('./config');
const { clampInt, sanitizeText, sanitizePromptInput } = require('./sanitize');
const {
  RACIK_ITIAK_SCHEMA,
  KOMENTATOR_SCHEMA,
  RACIK_SYSTEM_INSTRUCTION,
  KOMENTATOR_SYSTEM_INSTRUCTION,
} = require('./prompts');
const { buildLocalRacik, buildLocalKomentator } = require('./local-ai');
const {
  classifyFallbackReason,
  callStructuredAI,
  normalizeRacikResponse,
  normalizeKomentatorResponse,
} = require('./ai-client');
const { normalizeLeaderboardEntry, readLeaderboard, writeLeaderboard } = require('./leaderboard');

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  });
  res.end(body);
}

function parseJsonText(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return {};
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    const err = new Error('Body JSON tidak valid');
    err.statusCode = 400;
    throw err;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    const err = new Error('Body harus berupa objek JSON');
    err.statusCode = 400;
    throw err;
  }
  return parsed;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    if (req && (Object.prototype.hasOwnProperty.call(req, 'body') || 'body' in req)) {
      let preBody;
      try {
        preBody = req.body;
      } catch {
        const err = new Error('Body JSON tidak valid');
        err.statusCode = 400;
        reject(err);
        return;
      }

      if (preBody !== undefined && preBody !== null) {
        if (Buffer.isBuffer(preBody)) {
          if (preBody.length > MAX_BODY_BYTES) {
            const err = new Error('Payload terlalu besar (maksimal 64KB)');
            err.statusCode = 413;
            reject(err);
            return;
          }
          try {
            resolve(parseJsonText(preBody.toString('utf8')));
          } catch (err) {
            reject(err);
          }
          return;
        }

        if (typeof preBody === 'string') {
          if (Buffer.byteLength(preBody, 'utf8') > MAX_BODY_BYTES) {
            const err = new Error('Payload terlalu besar (maksimal 64KB)');
            err.statusCode = 413;
            reject(err);
            return;
          }
          try {
            resolve(parseJsonText(preBody));
          } catch (err) {
            reject(err);
          }
          return;
        }

        if (typeof preBody === 'object') {
          if (Array.isArray(preBody)) {
            const err = new Error('Body harus berupa objek JSON');
            err.statusCode = 400;
            reject(err);
            return;
          }
          try {
            if (Buffer.byteLength(JSON.stringify(preBody), 'utf8') > MAX_BODY_BYTES) {
              const err = new Error('Payload terlalu besar (maksimal 64KB)');
              err.statusCode = 413;
              reject(err);
              return;
            }
          } catch {
            const err = new Error('Body JSON tidak valid');
            err.statusCode = 400;
            reject(err);
            return;
          }
          resolve(preBody);
          return;
        }

        const err = new Error('Body harus berupa objek JSON');
        err.statusCode = 400;
        reject(err);
        return;
      }
    }

    if (req && req.readableEnded) {
      resolve({});
      return;
    }

    const chunks = [];
    let totalBytes = 0;

    req.on('data', (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        const err = new Error('Payload terlalu besar (maksimal 64KB)');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const text = Buffer.concat(chunks).toString('utf8');
      try {
        resolve(parseJsonText(text));
      } catch (err) {
        reject(err);
      }
    });

    req.on('error', (err) => reject(err));
  });
}

function handleConfig(req, res, config) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { ok: false, error: 'Gunakan GET untuk /api/config' });
    return;
  }
  sendJson(res, 200, {
    ok: true,
    mode: config.mode,
    provider: config.provider,
    model: config.model,
    ...(config.mode === 'gemini' ? { thinkingLevel: config.geminiThinkingLevel } : {}),
    fallbackReady: true,
    timeoutMs: config.timeoutMs,
    features: {
      racikItiak: true,
      komentator: true,
      leaderboard: true,
    },
  });
}

async function handleRacikItiak(req, res, config) {
  const startedAt = Date.now();
  const body = await readJsonBody(req);
  const hasExplicitRecipe =
    body.recipe !== undefined || body.resep !== undefined || body.prompt !== undefined;
  const rawRecipeInput = body.recipe ?? body.resep ?? body.prompt;
  const recipe = hasExplicitRecipe
    ? sanitizeText(rawRecipeInput, 240, '')
    : 'Dedak padi emas Payakumbuh, jahe merah, dan madu lembah Harau';
  const duckNameInput = sanitizeText(body.duckName || body.namaItiak, 48, '');
  const playerName = sanitizeText(body.playerName || body.pajokiName || body.namaPajoki, 40, '');

  const fallbackData = buildLocalRacik({ recipe, duckNameInput, playerName });

  let source = 'local-ai';
  let model = 'local-heuristic-v1';
  let fallback = config.mode !== 'local-ai';
  let fallbackReason = null;
  let result = fallbackData;

  if (config.mode !== 'local-ai') {
    const safeRecipe = sanitizePromptInput(recipe, 200, 'Resep kosong / tidak valid');
    const safeDuck = sanitizePromptInput(duckNameInput, 48, '');
    const safePlayer = sanitizePromptInput(playerName, 40, '');
    const userPrompt =
      `Resep: ${safeRecipe}` +
      (safeDuck ? ` | NamaItiak: ${safeDuck}` : '') +
      (safePlayer ? ` | Pajoki: ${safePlayer}` : '') +
      ' | Hasilkan JSON profil itik, Turbo, cuaca Harau, kutipan Tuo Itiak, dan Rival Nemesis.';
    try {
      const aiRes = await callStructuredAI(config, {
        systemInstruction: RACIK_SYSTEM_INSTRUCTION,
        userPrompt,
        schema: RACIK_ITIAK_SCHEMA,
        maxOutputTokens: 700,
      });
      if (aiRes && aiRes.data) {
        result = normalizeRacikResponse(aiRes.data, fallbackData, recipe);
        if (duckNameInput) result.duckName = duckNameInput;
        source = aiRes.source;
        model = aiRes.model;
        fallback = false;
      }
    } catch (err) {
      source = 'local-ai';
      model = 'local-heuristic-v1';
      fallback = true;
      fallbackReason = classifyFallbackReason(err);
    }
  } else {
    fallback = false;
  }

  const statTotal =
    result.stats.launchPower +
    result.stats.wingAgility +
    result.stats.stamina +
    result.stats.windResist;
  const latencyMs = Date.now() - startedAt;

  sendJson(res, 200, {
    ok: true,
    source,
    model,
    fallback,
    ...(fallbackReason ? { fallbackReason } : {}),
    recipe,
    ...result,
    meta: {
      maxFlaps: result.stats.stamina + 2,
      statTotal,
      recipeQuality: result.recipeQuality || (statTotal <= 10 ? 'invalid' : 'valid'),
      recipeReason: result.recipeReason || 'ok',
      recipeWarning: result.recipeWarning || '',
      latencyMs,
      withinLatencyBudget: latencyMs < LATENCY_TARGET_MS,
    },
  });
}

async function handleKomentator(req, res, config) {
  const startedAt = Date.now();
  const body = await readJsonBody(req);

  const isEliminated =
    body.eliminated === true || String(body.status || '').trim().toLowerCase() === 'eliminated';
  let timeMs = Number(body.timeMs);
  if (!Number.isFinite(timeMs) || timeMs < 0) {
    const sec = Number(body.timeSeconds ?? body.finishTime);
    timeMs = Number.isFinite(sec) && sec > 0 ? (sec < 1000 ? Math.round(sec * 1000) : Math.round(sec)) : 0;
  } else {
    timeMs = Math.round(timeMs);
  }

  const telemetry = {
    duckName: sanitizeText(body.duckName || body.namaItiak, 48, 'Si Itiak Pacu'),
    playerName: sanitizeText(body.playerName || body.pajokiName, 40, 'Pajoki Minang'),
    recipe: sanitizeText(body.recipe || body.resep, 120, 'Racikan Rahasia Payakumbuh'),
    status: isEliminated ? 'eliminated' : 'finished',
    rank: isEliminated ? 4 : clampInt(body.rank, 1, 4, 2),
    timeMs,
    distance: clampInt(body.distance, 0, 5000, isEliminated ? 320 : 800),
    flapsUsed: clampInt(body.flapsUsed, 0, 200, 8),
    turboUsed: clampInt(body.turboUsed === true ? 1 : body.turboUsed, 0, 20, 1),
    obstaclesHit: clampInt(body.obstaclesHit ?? body.stuns, 0, 50, 0),
    padiCollected: clampInt(body.padiCollected ?? body.pickups, 0, 50, 2),
    weather: sanitizeText(
      typeof body.weather === 'object' && body.weather ? body.weather.label || body.weather.condition : body.weather,
      60,
      'Lembah Harau Cerah'
    ),
    rivalName: sanitizeText(body.rivalName, 48, 'Si Putiang Beliung'),
  };

  const fallbackData = buildLocalKomentator(telemetry);

  let source = 'local-ai';
  let model = 'local-heuristic-v1';
  let fallback = config.mode !== 'local-ai';
  let fallbackReason = null;
  let result = fallbackData;

  if (config.mode !== 'local-ai') {
    const safeDuck = sanitizePromptInput(telemetry.duckName, 48, 'Si Itiak Pacu');
    const safePlayer = sanitizePromptInput(telemetry.playerName, 40, 'Pajoki Minang');
    const safeWeather = sanitizePromptInput(telemetry.weather, 60, 'Lembah Harau Cerah');
    const safeRival = sanitizePromptInput(telemetry.rivalName, 48, 'Si Putiang Beliung');
    const userPrompt =
      `Telemetri: itiak=${safeDuck}, pajoki=${safePlayer}, status=${telemetry.status}, ` +
      `rank=${telemetry.rank}, waktu=${(telemetry.timeMs / 1000).toFixed(2)}s, jarak=${telemetry.distance}m, ` +
      `kepak=${telemetry.flapsUsed}, turbo=${telemetry.turboUsed}, stun=${telemetry.obstaclesHit}, ` +
      `padi=${telemetry.padiCollected}, cuaca=${safeWeather}, rival=${safeRival}.`;

    try {
      const aiRes = await callStructuredAI(config, {
        systemInstruction: KOMENTATOR_SYSTEM_INSTRUCTION,
        userPrompt,
        schema: KOMENTATOR_SCHEMA,
        maxOutputTokens: 450,
      });
      if (aiRes && aiRes.data) {
        result = normalizeKomentatorResponse(aiRes.data, fallbackData);
        source = aiRes.source;
        model = aiRes.model;
        fallback = false;
      }
    } catch (err) {
      source = 'local-ai';
      model = 'local-heuristic-v1';
      fallback = true;
      fallbackReason = classifyFallbackReason(err);
    }
  } else {
    fallback = false;
  }

  const latencyMs = Date.now() - startedAt;

  sendJson(res, 200, {
    ok: true,
    source,
    model,
    fallback,
    ...(fallbackReason ? { fallbackReason } : {}),
    ...result,
    meta: {
      latencyMs,
      withinLatencyBudget: latencyMs < LATENCY_TARGET_MS,
    },
  });
}

async function handleLeaderboard(req, res, leaderboardPath = LEADERBOARD_PATH) {
  if (req.method === 'GET') {
    const entries = readLeaderboard(leaderboardPath);
    sendJson(res, 200, {
      ok: true,
      limit: LEADERBOARD_LIMIT,
      count: entries.length,
      entries,
    });
    return;
  }

  if (req.method === 'POST') {
    const body = await readJsonBody(req);
    if (body.eliminated === true || String(body.status || '').trim().toLowerCase() === 'eliminated') {
      sendJson(res, 400, {
        ok: false,
        error: 'Peserta yang tereliminasi tidak dapat disimpan ke papan skor Top 5.',
      });
      return;
    }

    const candidate = normalizeLeaderboardEntry({
      ...body,
      id: `rec-${crypto.randomBytes(4).toString('hex')}`,
      createdAt: new Date().toISOString(),
    });

    if (!candidate) {
      sendJson(res, 400, {
        ok: false,
        error: 'Data papan skor tidak valid. Wajib menyertakan duckName dan timeMs (atau timeSeconds) yang sah.',
      });
      return;
    }

    const current = readLeaderboard(leaderboardPath);
    const updated = writeLeaderboard([...current, candidate], leaderboardPath);
    const positionIndex = updated.findIndex((item) => item.id === candidate.id);
    const madeTop5 = positionIndex !== -1;

    sendJson(res, madeTop5 ? 201 : 200, {
      ok: true,
      saved: madeTop5,
      madeTop5,
      position: madeTop5 ? positionIndex + 1 : null,
      entry: candidate,
      limit: LEADERBOARD_LIMIT,
      count: updated.length,
      entries: updated,
    });
    return;
  }

  sendJson(res, 405, { ok: false, error: 'Method tidak diizinkan untuk /api/leaderboard' });
}

module.exports = {
  sendJson,
  readJsonBody,
  handleConfig,
  handleRacikItiak,
  handleKomentator,
  handleLeaderboard,
};
