'use strict';

const { handleRacikItiak } = require('../server/handlers');
const { createVercelHandler } = require('../server/vercel-adapter');

module.exports = createVercelHandler(
  (req, res, ctx) => handleRacikItiak(req, res, ctx.config),
  {
    allowedMethods: ['POST'],
    methodError: 'Gunakan POST untuk /api/racik-itiak',
  }
);
