// เรียกทุก 5 นาที (cron-job.org หรือ Vercel Cron บนแพลน Pro) พร้อม header  Authorization: Bearer $CRON_SECRET
// ตรวจฝนทุกครั้ง · ตรวจภัยพิบัติเมื่อผ่านไป ≥ 20 นาที
const P = require('../push-lib.js');
const store = require('./_store.js');
const { collect } = require('./_collect.js');
const HAZ_EVERY = 20 * 60e3;

module.exports = async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== 'Bearer ' + secret) return res.status(401).json({ error: 'unauthorized' });
  if (!process.env.VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return res.status(503).json({ error: 'push not configured' });
  P.init(process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY, process.env.VAPID_SUBJECT);
  let subs;
  try { subs = await store.all(); } catch { return res.status(503).json({ error: 'storage unavailable' }); }

  const now = Date.now(); let sent = 0, removed = 0;
  const handle = async s => {
    try {
      const notes = [];
      const r = await P.evalRain(s, now); if (r) notes.push(r);
      if (now - (s.hAt || 0) >= HAZ_EVERY) notes.push(...await P.evalHazards(s, now));
      let gone = false;
      for (const n of notes) { const st = await P.send(s, n.title, n.text, n.tag); if (st === 'ok') sent++; if (st === 'gone') { gone = true; break; } }
      if (gone) { await store.del(s.sub.endpoint); removed++; } else await store.set(s);
    } catch {}
  };
  for (let i = 0; i < subs.length; i += 10) await Promise.all(subs.slice(i, i + 10).map(handle));
  // เก็บค่าที่เรดาร์ทำนายไว้ฟิตโมเดลภายหลัง — ไม่ให้กระทบการส่ง push (จำกัดเวลา + กัน error)
  let radar;
  try { radar = await Promise.race([collect(store), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 25e3))]); }
  catch (e) { radar = { error: String((e && e.message) || e).slice(0, 80) }; }
  res.status(200).json({ subs: subs.length, sent, removed, radar });
};
