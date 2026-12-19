'use strict';

const http = require('http');
const {
  PUBLIC_DIR,
  LEADERBOARD_PATH,
  loadDotEnv,
  resolveThinkingLevel,
  getConfig,
} = require('./server/config');
const {
  clampInt,
  sanitizeText,
  sanitizePromptInput,
  sanitizeHexColor,
  normalizeTurboEffect,
  normalizeStats,
} = require('./server/sanitize');
const { RACIK_ITIAK_SCHEMA, KOMENTATOR_SCHEMA } = require('./server/prompts');
const { buildLocalRacik, buildLocalKomentator } = require('./server/local-ai');
const {
  extractJsonText,
  classifyFallbackReason,
  normalizeRacikResponse,
  normalizeKomentatorResponse,
} = require('./server/ai-client');
const { readLeaderboard, writeLeaderboard } = require('./server/leaderboard');
const { MIME_TYPES, getMimeType, serveStatic } = require('./server/static');
const { getAudioManifest } = require('./server/audio-manifest');
const {
  sendJson,
  handleConfig,
  handleRacikItiak,
  handleKomentator,
  handleLeaderboard,
} = require('./server/handlers');

loadDotEnv();

function createServer(options = {}) {
  const leaderboardPath = options.leaderboardPath || LEADERBOARD_PATH;
  const publicDir = options.publicDir || PUBLIC_DIR;
  const env = options.env || process.env;

  return http.createServer(async (req, res) => {
    const config = getConfig(env);
    let urlObj;
    try {
      urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    } catch {
      sendJson(res, 400, { ok: false, error: 'URL tidak valid' });
      return;
    }

    const pathname = urlObj.pathname;

    if (req.method === 'OPTIONS' && pathname.startsWith('/api/')) {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    try {
      if (pathname === '/api/config') {
        handleConfig(req, res, config);
        return;
      }

      if (pathname === '/api/racik-itiak') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'Gunakan POST untuk /api/racik-itiak' });
          return;
        }
        await handleRacikItiak(req, res, config);
        return;
      }

      if (pathname === '/api/komentator') {
        if (req.method !== 'POST') {
          sendJson(res, 405, { ok: false, error: 'Gunakan POST untuk /api/komentator' });
          return;
        }
        await handleKomentator(req, res, config);
        return;
      }

      if (pathname === '/api/leaderboard') {
        await handleLeaderboard(req, res, leaderboardPath);
        return;
      }

      if (pathname === '/api/audio/manifest') {
        if (req.method !== 'GET') {
          sendJson(res, 405, { ok: false, error: 'Gunakan GET untuk /api/audio/manifest' });
          return;
        }
        sendJson(res, 200, getAudioManifest(publicDir));
        return;
      }

      if (pathname.startsWith('/api/')) {
        sendJson(res, 404, { ok: false, error: `Endpoint tidak ditemukan: ${pathname}` });
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Method Not Allowed');
        return;
      }

      const rawPathname = String(req.url || '/').split('?')[0] || '/';
      serveStatic(req, res, rawPathname, publicDir);
    } catch (err) {
      const status = err && Number.isInteger(err.statusCode) ? err.statusCode : 500;
      sendJson(res, status, {
        ok: false,
        error: status < 500 ? err.message : 'Terjadi kesalahan internal pada server.',
      });
    }
  });
}

if (require.main === module) {
  const config = getConfig();
  const server = createServer();
  server.listen(config.port, config.host, () => {
    console.log(
      `[PACU ITIAK TURBO] Server berjalan di http://${config.host}:${config.port} | mode=${config.mode} | model=${config.model} | timeout=${config.timeoutMs}ms`
    );
  });
}

module.exports = {
  createServer,
  getConfig,
  clampInt,
  sanitizeText,
  sanitizePromptInput,
  sanitizeHexColor,
  normalizeStats,
  normalizeTurboEffect,
  resolveThinkingLevel,
  normalizeRacikResponse,
  normalizeKomentatorResponse,
  extractJsonText,
  classifyFallbackReason,
  buildLocalRacik,
  buildLocalKomentator,
  readLeaderboard,
  writeLeaderboard,
  RACIK_ITIAK_SCHEMA,
  KOMENTATOR_SCHEMA,
  serveStatic,
  getMimeType,
  MIME_TYPES,
};
