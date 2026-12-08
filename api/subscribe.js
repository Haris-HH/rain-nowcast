const P = require('../push-lib.js');
const store = require('./_store.js');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const b = req.body;
  if (!b || !b.sub || typeof b.sub.endpoint !== 'string' || !P.inRange(+b.lat, +b.lon)) return res.status(400).json({ error: 'bad request' });
  try {
    const old = await store.get(b.sub.endpoint);
    await store.set({ sub: b.sub, lat: +b.lat, lon: +b.lon, name: String(b.name || '').slice(0, 80), last: old ? old.last : 0, prefs: P.cleanPrefs(b.prefs), h: old ? old.h : undefined, hAt: old ? old.hAt : 0 });
    res.status(200).json({ ok: true });
  } catch { res.status(503).json({ error: 'storage unavailable' }); }
};
