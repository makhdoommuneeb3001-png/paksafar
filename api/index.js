// Vercel serverless entry — exports the Express app as a function.
// Vercel serves api/index.js at /api and /api/* (filesystem routing), so no
// /api rewrite is needed in vercel.json. Runs the one-time init (DB probe +
// ensure admin) on cold start, then hands the request to Express.
const { app, ready } = require('../server/index');

module.exports = async (req, res) => {
  await ready();
  return app(req, res);
};
