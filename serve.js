// เซิร์ฟเวอร์สำหรับรันเอง (dev / VPS):  node serve.js   (PORT env ได้)
// บน Vercel ไม่ใช้ไฟล์นี้ — ใช้โฟลเดอร์ api/ แทน (ดู DEPLOY.md)
const http = require('http'), fs = require('fs'), path = require('path');
const webpush = require('web-push');
const Core = require('./core.js');
const P = require('./push-lib.js');

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };
const PORT = process.env.PORT || 8123;
const VAPID_FILE = path.join(__dirname, 'vapid.json'), SUBS_FILE = path.join(__dirname, 'subs.json');
const PRIVATE = new Set(['vapid.json', 'subs.json', 'serve.js', 'push-lib.js', 'package.json', 'package-lock.json']);
const wcache = new Map();

let vapid;
try { vapid = JSON.parse(fs.readFileSync(VAPID_FILE, 'utf8')); }
catch { vapid = webpush.generateVAPIDKeys(); fs.writeFileSync(VAPID_FILE, JSON.stringify(vapid)); }
P.init(vapid.publicKey, vapid.privateKey, process.env.VAPID_SUBJECT);

let subs = [];
try { subs = JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8')); } catch {}
const save = () => fs.writeFileSync(SUBS_FILE, JSON.stringify(subs));
const body = q => new Promise(r => { let d = ''; q.on('data', c => (d += c, d.length > 1e5 && q.destroy())); q.on('end', () => { try { r(JSON.parse(d)); } catch { r(null); } }); });
const json = (r, code, o) => { r.writeHead(code, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(o)); };

http.createServer(async (q, r) => {
  const url = q.url.split('?')[0];
  if (url === '/api/vapid') return json(r, 200, { key: vapid.publicKey });
  if (url === '/api/subscribe' && q.method === 'POST') {
    const b = await body(q);
    if (!b || !b.sub || !b.sub.endpoint || !P.inRange(+b.lat, +b.lon)) return json(r, 400, { error: 'bad request' });
    const old = subs.find(s => s.sub.endpoint === b.sub.endpoint);
    subs = subs.filter(s => s.sub.endpoint !== b.sub.endpoint);
    subs.push({ sub: b.sub, lat: +b.lat, lon: +b.lon, name: String(b.name || '').slice(0, 80), last: old ? old.last : 0, prefs: P.cleanPrefs(b.prefs), h: old ? old.h : undefined });
    save(); return json(r, 200, { ok: true });
  }
  if (url === '/api/unsubscribe' && q.method === 'POST') {
    const b = await body(q); subs = subs.filter(s => s.sub.endpoint !== (b && b.endpoint)); save(); return json(r, 200, { ok: true });
  }
  if (url === '/api/test' && q.method === 'POST') {
    const b = await body(q), s = subs.find(x => x.sub.endpoint === (b && b.endpoint));
    if (!s) return json(r, 404, { error: 'not subscribed' });
    await P.send(s, 'ทดสอบการแจ้งเตือน', 'ระบบแจ้งเตือนฝนทำงานปกติ'); return json(r, 200, { ok: true });
  }
  if (url === '/api/widget' && q.method === 'GET') {
    const u = new URL(q.url, 'http://x'), lat = +u.searchParams.get('lat'), lon = +u.searchParams.get('lon');
    if (!u.searchParams.has('lat') || !P.inRange(lat, lon)) return json(r, 400, { error: 'lat/lon required' });
    const key = lat.toFixed(2) + ',' + lon.toFixed(2), hit = wcache.get(key);
    if (hit && Date.now() - hit.t < 5 * 60e3) return json(r, 200, hit.v);
    try { const v = await Core.widget(+lat.toFixed(3), +lon.toFixed(3)); wcache.set(key, { t: Date.now(), v }); if (wcache.size > 500) wcache.delete(wcache.keys().next().value); return json(r, 200, v); }
    catch { return json(r, 502, { error: 'upstream unavailable' }); }
  }
  let p = decodeURIComponent(url); if (p === '/') p = '/index.html';
  const f = path.join(__dirname, path.normalize(p));
  if (!f.startsWith(__dirname) || f.includes('node_modules') || PRIVATE.has(path.basename(f))) { r.writeHead(403); return r.end(); }
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404); return r.end('not found'); }
    r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); r.end(d);
  });
}).listen(PORT, () => console.log('http://localhost:' + PORT));

async function deliver(s, note) {
  const res = await P.send(s, note.title, note.text, note.tag);
  if (res === 'gone') { subs = subs.filter(x => x !== s); save(); }
}
async function checkRain() {
  for (const s of [...subs]) { try { const n = await P.evalRain(s); if (n) { save(); await deliver(s, n); } } catch {} }
}
async function checkHazards() {
  for (const s of [...subs]) { try { const ns = await P.evalHazards(s); save(); for (const n of ns) await deliver(s, n); } catch {} }
}
setInterval(checkRain, 5 * 60e3);
setInterval(checkHazards, 20 * 60e3);
setTimeout(checkHazards, 15e3);
