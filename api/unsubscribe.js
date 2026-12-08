const store = require('./_store.js');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const ep = req.body && req.body.endpoint;
  if (typeof ep !== 'string') return res.status(400).json({ error: 'bad request' });
  try { await store.del(ep); res.status(200).json({ ok: true }); } catch { res.status(503).json({ error: 'storage unavailable' }); }
};
