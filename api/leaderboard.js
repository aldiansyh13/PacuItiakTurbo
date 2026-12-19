'use strict';

const { handleLeaderboard } = require('../server/handlers');
const { createVercelHandler } = require('../server/vercel-adapter');

module.exports = createVercelHandler((req, res, ctx) =>
  handleLeaderboard(req, res, ctx.leaderboardPath)
);
