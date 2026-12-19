'use strict';

const {
  clampInt,
  sanitizeText,
  sanitizeHexColor,
  normalizeTurboEffect,
  normalizeWeatherCondition,
  evaluateRecipeQuality,
  buildRecipeWarningMessage,
  normalizeStats,
  STAT_BAD_MIN,
  STAT_BAD_MAX,
  STAT_BAD_TOTAL_MIN,
  STAT_BAD_TOTAL_MAX,
} = require('./sanitize');

function extractJsonText(rawText) {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) throw new Error('Empty AI text response');

  const candidates = [trimmed];
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) candidates.unshift(fenced[1].trim());

  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    candidates.push(trimmed.slice(firstBrace, lastBrace + 1));
  }

  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      // Try next candidate
    }
  }
  throw new Error('Invalid AI JSON object');
}

function extractGeminiInteractionText(payload) {
  if (!payload || typeof payload !== 'object') return '';
  if (typeof payload.output_text === 'string' && payload.output_text.trim()) {
    return payload.output_text;
  }

  // Gemini Interactions API v1 steps schema
  if (Array.isArray(payload.steps)) {
    const chunks = [];
    for (let i = payload.steps.length - 1; i >= 0; i -= 1) {
      const step = payload.steps[i];
      if (!step || step.type !== 'model_output') {
        if (chunks.length > 0) break;
        continue;
      }
      const stepTexts = [];
      if (Array.isArray(step.content)) {
        for (const item of step.content) {
          if (item && item.type === 'text' && typeof item.text === 'string') {
            stepTexts.push(item.text);
          }
        }
      }
      if (stepTexts.length > 0) chunks.unshift(stepTexts.join(''));
    }
    if (chunks.length > 0) return chunks.join('');
  }

  // Fallback compatibility if a proxy responds with legacy outputs array
  if (Array.isArray(payload.outputs)) {
    for (let i = payload.outputs.length - 1; i >= 0; i -= 1) {
      const out = payload.outputs[i];
      if (out && typeof out.text === 'string' && out.text.trim()) return out.text;
    }
  }

  return '';
}

function createAIError(message, code, statusCode = null) {
  const err = new Error(message);
  err.code = code;
  if (statusCode !== null) err.statusCode = statusCode;
  return err;
}

function classifyFallbackReason(err) {
  if (!err) return 'upstream_error';
  if (err.code === 'AI_TIMEOUT' || err.name === 'AbortError' || err.name === 'TimeoutError') {
    return 'timeout';
  }
  if (err.code === 'AI_RATE_LIMIT' || err.statusCode === 429) return 'rate_limit';
  if (err.code === 'AI_AUTH_ERROR' || err.statusCode === 401 || err.statusCode === 403) return 'auth_error';
  if (err.code === 'AI_INVALID_JSON') return 'invalid_json';
  if (err.code === 'AI_HTTP_ERROR') return 'upstream_http_error';

  const causeCode = err.cause && err.cause.code ? String(err.cause.code) : '';
  if (
    err.code === 'AI_NETWORK_ERROR' ||
    err.name === 'TypeError' ||
    /^(ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|ETIMEDOUT|UND_ERR_)/.test(causeCode)
  ) {
    return causeCode === 'ETIMEDOUT' ? 'timeout' : 'network_error';
  }
  return 'upstream_error';
}

/**
 * Keeps the AI_TIMEOUT_MS deadline active across BOTH HTTP headers and response body parsing,
 * preventing hung sockets or stalled streaming bodies from freezing the player screen.
 */
async function fetchJsonWithTimeout(url, options, timeoutMs, providerLabel = 'AI') {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  let res;
  try {
    try {
      res = await fetch(url, { ...options, signal: controller.signal });
    } catch (err) {
      if (timedOut || (err && (err.name === 'AbortError' || err.name === 'TimeoutError'))) {
        throw createAIError(`${providerLabel} timeout after ${timeoutMs}ms`, 'AI_TIMEOUT');
      }
      const netErr = createAIError(`${providerLabel} network error`, 'AI_NETWORK_ERROR');
      netErr.cause = err;
      throw netErr;
    }

    if (!res.ok) {
      if (res.body && typeof res.body.cancel === 'function') {
        res.body.cancel().catch(() => {});
      }
      if (res.status === 429) {
        throw createAIError(`${providerLabel} rate limited (429)`, 'AI_RATE_LIMIT', 429);
      }
      if (res.status === 401 || res.status === 403) {
        throw createAIError(`${providerLabel} auth error (${res.status})`, 'AI_AUTH_ERROR', res.status);
      }
      throw createAIError(`${providerLabel} HTTP ${res.status}`, 'AI_HTTP_ERROR', res.status);
    }

    let rawBody;
    try {
      rawBody = await res.text();
    } catch (err) {
      if (timedOut || (err && (err.name === 'AbortError' || err.name === 'TimeoutError'))) {
        throw createAIError(`${providerLabel} body read timeout after ${timeoutMs}ms`, 'AI_TIMEOUT');
      }
      const readErr = createAIError(`${providerLabel} body stream interrupted`, 'AI_NETWORK_ERROR');
      readErr.cause = err;
      throw readErr;
    }

    try {
      return JSON.parse(rawBody);
    } catch {
      throw createAIError(`${providerLabel} returned non-JSON envelope`, 'AI_INVALID_JSON');
    }
  } finally {
    clearTimeout(timer);
  }
}

async function callGeminiJson(config, { systemInstruction, userPrompt, schema, maxOutputTokens = 700 }) {
  const endpoint = `${config.geminiApiBase}/interactions`;
  const body = {
    model: config.geminiModel,
    system_instruction: systemInstruction,
    input: userPrompt,
    store: false,
    generation_config: {
      thinking_level: config.geminiThinkingLevel || 'low',
      max_output_tokens: maxOutputTokens,
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
  };

  const data = await fetchJsonWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': config.geminiApiKey,
      },
      body: JSON.stringify(body),
    },
    config.timeoutMs,
    'Gemini'
  );

  const text = extractGeminiInteractionText(data);
  try {
    return extractJsonText(text);
  } catch {
    throw createAIError('Gemini returned invalid structured JSON payload', 'AI_INVALID_JSON');
  }
}

async function callOpenAIJson(config, { systemInstruction, userPrompt, maxOutputTokens = 700 }) {
  const endpoint = `${config.openaiApiBase}/chat/completions`;
  const body = {
    model: config.openaiModel,
    response_format: { type: 'json_object' },
    max_tokens: maxOutputTokens,
    messages: [
      { role: 'system', content: `${systemInstruction} Balas hanya dengan objek JSON valid.` },
      { role: 'user', content: userPrompt },
    ],
  };

  const data = await fetchJsonWithTimeout(
    endpoint,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.openaiApiKey}`,
      },
      body: JSON.stringify(body),
    },
    config.timeoutMs,
    'OpenAI'
  );

  const text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
  try {
    return extractJsonText(text);
  } catch {
    throw createAIError('OpenAI returned invalid structured JSON payload', 'AI_INVALID_JSON');
  }
}

async function callStructuredAI(config, params) {
  if (config.mode === 'gemini') {
    const parsed = await callGeminiJson(config, params);
    return { source: 'gemini', model: config.geminiModel, data: parsed };
  }
  if (config.mode === 'openai') {
    const parsed = await callOpenAIJson(config, params);
    return { source: 'openai', model: config.openaiModel, data: parsed };
  }
  return null;
}

function normalizeRacikResponse(raw, fallbackData, recipeText) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const rawStatsObj = src.stats && typeof src.stats === 'object' && !Array.isArray(src.stats) ? src.stats : {};
  const rawNums = ['launchPower', 'wingAgility', 'stamina', 'windResist'].map((k) => Number(rawStatsObj[k]));
  const hasAllRawStats = rawNums.every((n) => Number.isFinite(n));
  const rawSum = hasAllRawStats ? rawNums.reduce((acc, n) => acc + n, 0) : NaN;

  const hasRecipeArg = typeof recipeText === 'string';
  const assessment = hasRecipeArg ? evaluateRecipeQuality(recipeText) : null;
  const isBadRecipe =
    (hasRecipeArg && assessment.isHardInvalid) ||
    (Number.isFinite(rawSum) && rawSum <= 12) ||
    (hasRecipeArg && assessment.quality === 'unrecognized' && (!Number.isFinite(rawSum) || rawSum <= 16));

  const stats = isBadRecipe
    ? normalizeStats(src.stats, fallbackData.stats, {
        minStat: STAT_BAD_MIN,
        maxStat: STAT_BAD_MAX,
        minTotal: STAT_BAD_TOTAL_MIN,
        maxTotal: STAT_BAD_TOTAL_MAX,
      })
    : normalizeStats(src.stats, fallbackData.stats);
  const playerTotal = stats.launchPower + stats.wingAgility + stats.stamina + stats.windResist;
  const rawApp = src.appearance && typeof src.appearance === 'object' ? src.appearance : {};
  const rawTurbo = src.turboSkill && typeof src.turboSkill === 'object' ? src.turboSkill : {};
  const rawWeather = src.weather && typeof src.weather === 'object' ? src.weather : {};
  const rawRival = src.rival && typeof src.rival === 'object' ? src.rival : {};

  const effect = normalizeTurboEffect(rawTurbo.effect, fallbackData.turboSkill.effect);
  const rivalTurbo = normalizeTurboEffect(rawRival.turboEffect, fallbackData.rival.turboEffect);
  const weatherCond = normalizeWeatherCondition(rawWeather.condition, fallbackData.weather.condition);
  const upstreamFooled = Boolean(hasRecipeArg && assessment.isHardInvalid && Number.isFinite(rawSum) && rawSum > 14);
  const recipeWarning = isBadRecipe
    ? buildRecipeWarningMessage(
        assessment && assessment.isHardInvalid
          ? assessment
          : { reason: assessment ? assessment.reason : 'no_food_detected', matchedBad: assessment ? assessment.matchedBad : [] },
        recipeText
      )
    : '';

  const rivalStats = isBadRecipe
    ? normalizeStats(rawRival.stats, fallbackData.rival.stats, {
        minStat: 4,
        maxStat: 9,
        minTotal: 25,
        maxTotal: 27,
      })
    : normalizeStats(rawRival.stats, fallbackData.rival.stats, {
        minTotal: Math.max(23, playerTotal - 1),
        maxTotal: Math.min(27, playerTotal + 1),
      });

  return {
    duckName: sanitizeText(src.duckName, 48, fallbackData.duckName),
    title: upstreamFooled ? fallbackData.title : sanitizeText(src.title, 64, fallbackData.title),
    appearance: {
      primaryColor: upstreamFooled
        ? fallbackData.appearance.primaryColor
        : sanitizeHexColor(rawApp.primaryColor, fallbackData.appearance.primaryColor),
      accentColor: upstreamFooled
        ? fallbackData.appearance.accentColor
        : sanitizeHexColor(rawApp.accentColor, fallbackData.appearance.accentColor),
      accessory: upstreamFooled
        ? fallbackData.appearance.accessory
        : sanitizeText(rawApp.accessory, 48, fallbackData.appearance.accessory),
    },
    stats,
    turboSkill: {
      name: upstreamFooled ? fallbackData.turboSkill.name : sanitizeText(rawTurbo.name, 48, fallbackData.turboSkill.name),
      effect,
      description: upstreamFooled
        ? fallbackData.turboSkill.description
        : sanitizeText(rawTurbo.description, 160, fallbackData.turboSkill.description),
    },
    weather: {
      condition: weatherCond,
      label: sanitizeText(rawWeather.label, 56, fallbackData.weather.label),
      windStrength: clampInt(rawWeather.windStrength, 1, 10, fallbackData.weather.windStrength),
      description: sanitizeText(rawWeather.description, 160, fallbackData.weather.description),
    },
    coachQuote: upstreamFooled
      ? fallbackData.coachQuote
      : sanitizeText(src.coachQuote, 180, fallbackData.coachQuote),
    recipeQuality: isBadRecipe ? 'invalid' : 'valid',
    recipeReason: isBadRecipe ? (assessment && assessment.isHardInvalid ? assessment.reason : 'ai_rejected_recipe') : 'ok',
    recipeWarning,
    matchedBad: isBadRecipe && assessment ? assessment.matchedBad : [],
    rival: {
      name: sanitizeText(rawRival.name, 48, fallbackData.rival.name),
      title: sanitizeText(rawRival.title, 64, fallbackData.rival.title),
      strategy: sanitizeText(rawRival.strategy, 160, fallbackData.rival.strategy),
      taunt: sanitizeText(rawRival.taunt, 160, fallbackData.rival.taunt),
      stats: rivalStats,
      turboEffect: rivalTurbo,
    },
  };
}

function normalizeKomentatorResponse(raw, fallbackData) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const validMoods = new Set(['juara', 'podium', 'berjuang', 'tereliminasi']);
  const moodRaw = String(src.mood || '').trim().toLowerCase();
  const mood = validMoods.has(moodRaw) ? moodRaw : fallbackData.mood;

  let highlights = fallbackData.highlights;
  if (Array.isArray(src.highlights)) {
    const seen = new Set();
    const cleaned = [];
    for (const item of src.highlights) {
      const text = sanitizeText(item, 100, '');
      const key = text.toLowerCase();
      if (text && !seen.has(key)) {
        seen.add(key);
        cleaned.push(text);
        if (cleaned.length >= 3) break;
      }
    }
    if (cleaned.length > 0) highlights = cleaned;
  }

  return {
    title: sanitizeText(src.title, 60, fallbackData.title),
    commentary: sanitizeText(src.commentary, 280, fallbackData.commentary),
    tuoItiakTip: sanitizeText(src.tuoItiakTip, 180, fallbackData.tuoItiakTip),
    mood,
    highlights,
  };
}

module.exports = {
  extractJsonText,
  extractGeminiInteractionText,
  createAIError,
  classifyFallbackReason,
  fetchJsonWithTimeout,
  callGeminiJson,
  callOpenAIJson,
  callStructuredAI,
  normalizeRacikResponse,
  normalizeKomentatorResponse,
};
