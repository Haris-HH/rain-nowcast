// อ่าน log การทำนายของเรดาร์ (ใช้กับ scripts/refit.js) · ต้องมี Authorization: Bearer $CRON_SECRET
// GET /api/radarlog?from=0&n=200 → { total, records:[{t,p:[...]}] } ใหม่สุดก่อน
const store = require('./_store.js');
module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== 'Bearer ' + secret) return res.status(401).json({ error: 'unauthorized' });
  const from = Math.max(0, parseInt(req.query.from) || 0), n = Math.min(300, Math.max(1, parseInt(req.query.n) || 200));
  try {
    const [total, rows] = await Promise.all([store.cmd(['LLEN', 'radarlog']), store.cmd(['LRANGE', 'radarlog', from, from + n - 1])]);
    const records = (rows || []).map(x => { try { return JSON.parse(x); } catch { return null; } }).filter(Boolean);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ total, records });
  } catch { res.status(503).json({ error: 'storage unavailable' }); }
};
