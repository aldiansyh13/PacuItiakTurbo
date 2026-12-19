'use strict';

const { getAudioManifest } = require('../../server/audio-manifest');
const { sendJson } = require('../../server/handlers');
const { createVercelHandler } = require('../../server/vercel-adapter');

module.exports = createVercelHandler(
  (req, res, ctx) => {
    sendJson(res, 200, getAudioManifest(ctx.publicDir));
  },
  {
    allowedMethods: ['GET'],
    methodError: 'Gunakan GET untuk /api/audio/manifest',
  }
);
