/* ตรรกะ Push ที่ใช้ร่วมกันระหว่าง serve.js (รันเอง) และ api/cron.js (Vercel)
   s = { sub, lat, lon, name, prefs, last, h }  — ฟังก์ชัน eval* แก้ s ตรงๆ แล้วคืนรายการแจ้งเตือนที่ต้องส่ง */
const webpush = require('web-push');
const Core = require('./core.js');

const PREFS = { rain: true, pm: true, quake: true, flood: true };
const cleanPrefs = p => Object.fromEntries(Object.keys(PREFS).map(k => [k, !p || p[k] !== false]));
const inRange = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 90 && Math.abs(b) <= 180;

function init(pub, priv, subject) { webpush.setVapidDetails(subject || 'mailto:admin@localhost.invalid', pub, priv); }

// คืน 'ok' | 'gone' (สมาชิกหมดอายุ ควรลบ) | 'fail'
async function send(s, title, text, tag) {
  try { await webpush.sendNotification(s.sub, JSON.stringify({ title, body: text, tag: tag || 'rain' })); return 'ok'; }
  catch (e) { return e.statusCode === 404 || e.statusCode === 410 ? 'gone' : 'fail'; }
}

const WET = Core.RAIN_MM, WINDOW = 15 * 60e3, RAIN_COOLDOWN = 45 * 60e3;
async function evalRain(s, now = Date.now()) {
  if (s.prefs && s.prefs.rain === false) return null;
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lon}&timeformat=unixtime&minutely_15=precipitation&forecast_minutely_15=8&past_minutely_15=1&current=precipitation`;
  const d = await (await fetch(u)).json();
  const n = Core.nowcast(Core.slotsOf(d.minutely_15), d.current.precipitation, now);
  if (n.mode !== 'soon' && !(n.mode === 'later' && n.at - now <= WINDOW)) return null;
  if (n.at - now > WINDOW || now - (s.last || 0) <= RAIN_COOLDOWN) return null;
  s.last = now;
  const mins = Math.max(1, Math.round((n.at - now) / 60e3));
  return { title: `ฝนจะตกใน ${mins} นาที`, text: (s.name ? s.name + ' · ' : '') + 'เตรียมร่มไว้ก่อน', tag: 'rain' };
}

// PM2.5 / น้ำท่วม: แจ้งเมื่อระดับสูงขึ้น หรือซ้ำหลัง cooldown · แผ่นดินไหว: แจ้งเฉพาะเหตุการณ์ใหม่
async function evalHazards(s, now = Date.now()) {
  const pr = s.prefs || PREFS;
  if (!pr.pm && !pr.quake && !pr.flood) return [];
  const hz = await Core.hazards(+(+s.lat).toFixed(3), +(+s.lon).toFixed(3));
  const first = !s.h; s.h = s.h || { pm: 0, pmAt: 0, flood: 0, floodAt: 0, quakes: [] };
  const pre = s.name ? s.name + ' · ' : '', out = [];
  if (hz.pm) {
    if (hz.pm.sev < 1) s.h.pm = 0;
    else if (pr.pm && (hz.pm.sev > s.h.pm || now - s.h.pmAt > 24 * 3600e3)) {
      s.h.pm = hz.pm.sev; s.h.pmAt = now;
      out.push({ title: `PM2.5 ${Math.round(hz.pm.value)} µg/m³ · ${hz.pm.name}`, text: pre + 'ควรสวมหน้ากาก N95 และลดกิจกรรมกลางแจ้ง', tag: 'pm' });
    }
  }
  if (hz.flood) {
    if (hz.flood.sev < 2) s.h.flood = 0;
    else if (pr.flood && (hz.flood.sev > s.h.flood || now - s.h.floodAt > 12 * 3600e3)) {
      s.h.flood = hz.flood.sev; s.h.floodAt = now;
      out.push({ title: `เสี่ยงน้ำท่วม · ฝน ${hz.flood.rain24} มม. ใน 24 ชม.`, text: pre + 'ติดตามประกาศทางการ โทร 1784', tag: 'flood' });
    }
  }
  if (hz.quake) {
    const fresh = hz.quake.list.filter(q => !s.h.quakes.includes(q.id));
    s.h.quakes = [...hz.quake.list.map(q => q.id), ...s.h.quakes].slice(0, 60);
    if (!first && pr.quake && fresh.length) {
      const t = fresh[0];
      out.push({ title: `แผ่นดินไหว M${t.mag.toFixed(1)} ห่าง ${t.dist} กม.`, text: pre + t.place, tag: 'quake' });
    }
  }
  s.hAt = now;
  return out;
}

module.exports = { PREFS, cleanPrefs, inRange, init, send, evalRain, evalHazards };
