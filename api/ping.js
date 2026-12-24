'use strict';
const L = require('./_lib');

// GET: called daily by the Vercel cron (vercel.json), because Upstash archives free databases that go unused.
// The cron's own call leaves its time in Redis and any other call just reads it, so opening /api/ping tells when the cron
// last ran ({ lastCron: null } = never). Vercel keeps logs only for a short while and none at all for calls it never makes.
const KEY = 'dp:cron';
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).json({ error: 'method' });
  if (!L.configured()) return res.status(503).json({ error: 'unavailable' });
  try {
    const cron = /^vercel-cron\//.test(req.headers['user-agent'] || ''), now = new Date().toISOString();
    if (cron) await L.cmd('SET', KEY, now);
    const lastCron = cron ? now : await L.cmd('GET', KEY);
    if (!cron) res.setHeader('Cache-Control', 's-maxage=60');    // the CDN absorbs repeated calls; the daily one always reaches Redis
    res.status(200).json({ ok: true, lastCron });
  } catch (e) {
    res.status(500).json({ error: 'server' });                   // shows up as a failed run in the Vercel cron logs
  }
};
