// ส่ง Push ทดสอบถึงอุปกรณ์ที่สมัครไว้แล้ว (ต้องรู้ endpoint ของตัวเอง) · จำกัด 1 ครั้ง / 30 วินาที
const P = require('../push-lib.js');
const store = require('./_store.js');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  const ep = req.body && req.body.endpoint;
  if (typeof ep !== 'string') return res.status(400).json({ error: 'bad request' });
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return res.status(503).json({ error: 'push not configured' });
  P.init(process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY, process.env.VAPID_SUBJECT);
  try {
    const s = await store.get(ep);
    if (!s) return res.status(404).json({ error: 'not subscribed' });
    if (Date.now() - (s.testAt || 0) < 30e3) return res.status(429).json({ error: 'too frequent' });
    s.testAt = Date.now();
    const st = await P.send(s, 'ทดสอบการแจ้งเตือน', 'ระบบทำงานปกติ — ปิดแอปแล้วก็ยังได้รับแจ้งเตือน', 'test');
    if (st === 'gone') { await store.del(ep); return res.status(410).json({ error: 'subscription expired' }); }
    await store.set(s);
    res.status(st === 'ok' ? 200 : 502).json({ ok: st === 'ok' });
  } catch { res.status(503).json({ error: 'storage unavailable' }); }
};
