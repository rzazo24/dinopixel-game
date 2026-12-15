'use strict';
const L = require('./_lib');

// GET: one tiny read, called daily by the Vercel cron (vercel.json). Upstash archives free databases that go unused.
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' });
  if (!L.configured()) return res.status(503).json({ error: 'unavailable' });
  try {
    await L.cmd('ZCARD', L.boardKey('all'));
    res.setHeader('Cache-Control', 's-maxage=60');               // the CDN absorbs repeated calls; the daily one always reaches Redis
    res.status(200).json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: 'server' });                   // shows up as a failed run in the Vercel cron logs
  }
};
