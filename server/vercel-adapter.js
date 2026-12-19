'use strict';

const { loadDotEnv, getConfig, resolvePublicDir } = require('./config');
const { prepareRuntimeLeaderboardPath } = require('./leaderboard');
const { sendJson } = require('./handlers');

loadDotEnv();

function createVercelHandler(handlerFn, options = {}) {
  return async function vercelHandler(req, res) {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    if (Array.isArray(options.allowedMethods) && !options.allowedMethods.includes(req.method)) {
      sendJson(res, 405, {
        ok: false,
        error: options.methodError || 'Method tidak diizinkan',
      });
      return;
    }

    try {
      const env = options.env || process.env;
      const config = getConfig(env);
      const publicDir = resolvePublicDir();
      const leaderboardPath = prepareRuntimeLeaderboardPath(env);
      await handlerFn(req, res, { config, publicDir, leaderboardPath });
    } catch (err) {
      const status = err && Number.isInteger(err.statusCode) ? err.statusCode : 500;
      sendJson(res, status, {
        ok: false,
        error: status < 500 ? err.message : 'Terjadi kesalahan internal pada server.',
      });
    }
  };
}

module.exports = {
  createVercelHandler,
};
