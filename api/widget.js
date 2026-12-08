const Core = require('../core.js');
const { inRange } = require('../push-lib.js');
module.exports = async (req, res) => {
  const lat = Number(req.query.lat), lon = Number(req.query.lon);
  if (req.query.lat == null || req.query.lon == null || !inRange(lat, lon)) return res.status(400).json({ error: 'lat/lon required' });
  try {
    const v = await Core.widget(+lat.toFixed(3), +lon.toFixed(3));
    res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');
    res.status(200).json(v);
  } catch { res.status(502).json({ error: 'upstream unavailable' }); }
};
