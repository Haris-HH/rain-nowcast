// ที่เก็บผู้ติดตาม Push บน Upstash Redis (REST) — ไม่ต้องมีไดรเวอร์เพิ่ม
// Vercel Marketplace → Upstash Redis จะตั้ง env ให้เอง (ชื่อ UPSTASH_REDIS_REST_* หรือ KV_REST_API_*)
const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

async function cmd(args) {
  if (!URL_ || !TOKEN) throw new Error('storage not configured');
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN }, body: JSON.stringify(args) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
const parse = v => { try { return JSON.parse(v); } catch { return null; } };

module.exports = {
  cmd,
  configured: () => !!(URL_ && TOKEN),
  async all() { const r = (await cmd(['HGETALL', 'subs'])) || []; const out = []; for (let i = 1; i < r.length; i += 2) { const s = parse(r[i]); if (s) out.push(s); } return out; },
  async get(ep) { const v = await cmd(['HGET', 'subs', ep]); return v ? parse(v) : null; },
  set: s => cmd(['HSET', 'subs', s.sub.endpoint, JSON.stringify(s)]),
  del: ep => cmd(['HDEL', 'subs', ep])
};
