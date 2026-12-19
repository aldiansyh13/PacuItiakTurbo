'use strict';

const { handleKomentator } = require('../server/handlers');
const { createVercelHandler } = require('../server/vercel-adapter');

module.exports = createVercelHandler(
  (req, res, ctx) => handleKomentator(req, res, ctx.config),
  {
    allowedMethods: ['POST'],
    methodError: 'Gunakan POST untuk /api/komentator',
  }
);
