'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { clampInt, sanitizeText } = require('./sanitize');

const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const LEADERBOARD_PATH = path.join(DATA_DIR, 'leaderboard.json');

const MAX_BODY_BYTES = 64 * 1024;
const LEADERBOARD_LIMIT = 5;
const LATENCY_TARGET_MS = 3000;
const VALID_THINKING_LEVELS = new Set(['minimal', 'low', 'medium', 'high']);

function isVercelRuntime(env = process.env) {
  return Boolean(
    env &&
      (env.VERCEL === '1' ||
        env.VERCEL === 'true' ||
        env.VERCEL_ENV ||
        env.AWS_LAMBDA_FUNCTION_NAME)
  );
}

function resolvePublicDir() {
  if (fs.existsSync(PUBLIC_DIR)) return PUBLIC_DIR;
  const cwdPublic = path.join(process.cwd(), 'public');
  if (fs.existsSync(cwdPublic)) return cwdPublic;
  return PUBLIC_DIR;
}

function resolveSeedLeaderboardPath() {
  if (fs.existsSync(LEADERBOARD_PATH)) return LEADERBOARD_PATH;
  const cwdSeed = path.join(process.cwd(), 'data', 'leaderboard.json');
  if (fs.existsSync(cwdSeed)) return cwdSeed;
  return LEADERBOARD_PATH;
}

function resolveLeaderboardPath(env = process.env) {
  if (isVercelRuntime(env)) {
    return path.join(os.tmpdir(), 'pacu-itiak-leaderboard.json');
  }
  return LEADERBOARD_PATH;
}

/**
 * Lightweight zero-dependency .env loader.
 * Does not overwrite existing process.env variables and never logs secret values.
 */
function loadDotEnv(envFilePath = path.join(ROOT_DIR, '.env')) {
  try {
    if (!fs.existsSync(envFilePath)) return;
    const raw = fs.readFileSync(envFilePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      if (!/^[A-Z0-9_]+$/i.test(key)) continue;
      if (Object.prototype.hasOwnProperty.call(process.env, key)) continue;
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      process.env[key] = val;
    }
  } catch {
    // Ignore unreadable .env and fall back cleanly to process.env / defaults.
  }
}

function resolveThinkingLevel(geminiModel, requestedLevel = 'auto') {
  const modelLower = String(geminiModel || '').toLowerCase();
  const supportsMinimal = /(flash-lite|3\.6-flash|3-flash-preview)/.test(modelLower);
  const req = String(requestedLevel || 'auto').trim().toLowerCase();
  if (VALID_THINKING_LEVELS.has(req)) {
    if (req === 'minimal' && !supportsMinimal) return 'low';
    return req;
  }
  return supportsMinimal ? 'minimal' : 'low';
}

function getConfig(env = process.env) {
  const geminiApiKey = String(env.GEMINI_API_KEY || '').trim();
  const openaiApiKey = String(env.OPENAI_API_KEY || '').trim();
  const requestedProvider = String(env.AI_PROVIDER || 'auto').trim().toLowerCase();

  const geminiModel = sanitizeText(env.GEMINI_MODEL, 80, 'gemini-4-hydrogen');
  const geminiThinkingLevel = resolveThinkingLevel(geminiModel, env.GEMINI_THINKING_LEVEL);
  const openaiModel = sanitizeText(env.OPENAI_MODEL, 80, 'gpt-4o-mini');
  const geminiApiBase = String(env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com/v1')
    .trim()
    .replace(/\/+$/, '');
  const openaiApiBase = String(env.OPENAI_API_BASE || 'https://api.openai.com/v1')
    .trim()
    .replace(/\/+$/, '');
  const timeoutMs = clampInt(env.AI_TIMEOUT_MS, 200, 30000, 6000);

  let mode = 'local-ai';
  if (requestedProvider === 'local-ai') {
    mode = 'local-ai';
  } else if (requestedProvider === 'gemini') {
    mode = geminiApiKey ? 'gemini' : 'local-ai';
  } else if (requestedProvider === 'openai') {
    mode = openaiApiKey ? 'openai' : 'local-ai';
  } else {
    if (geminiApiKey) mode = 'gemini';
    else if (openaiApiKey) mode = 'openai';
    else mode = 'local-ai';
  }

  const model =
    mode === 'gemini'
      ? geminiModel
      : mode === 'openai'
        ? openaiModel
        : 'local-heuristic-v1';

  return {
    port: clampInt(env.PORT, 1, 65535, 3000),
    host: String(env.HOST || '127.0.0.1').trim() || '127.0.0.1',
    mode,
    provider: mode,
    model,
    requestedProvider,
    geminiApiKey,
    geminiModel,
    geminiThinkingLevel,
    geminiApiBase,
    openaiApiKey,
    openaiModel,
    openaiApiBase,
    timeoutMs,
  };
}

module.exports = {
  ROOT_DIR,
  PUBLIC_DIR,
  DATA_DIR,
  LEADERBOARD_PATH,
  MAX_BODY_BYTES,
  LEADERBOARD_LIMIT,
  LATENCY_TARGET_MS,
  loadDotEnv,
  resolveThinkingLevel,
  getConfig,
  isVercelRuntime,
  resolvePublicDir,
  resolveSeedLeaderboardPath,
  resolveLeaderboardPath,
};
