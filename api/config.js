'use strict';

const { handleConfig } = require('../server/handlers');
const { createVercelHandler } = require('../server/vercel-adapter');

module.exports = createVercelHandler((req, res, ctx) => {
  handleConfig(req, res, ctx.config);
});
