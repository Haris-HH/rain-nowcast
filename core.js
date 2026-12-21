/* แกนกลางที่ใช้ร่วมกันทั้งเบราว์เซอร์และเซิร์ฟเวอร์ (Node)
   nowcast ฝน · PM2.5 · แผ่นดินไหว · น้ำท่วม · payload สำหรับ widget */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Core = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // RAIN_MM = เกณฑ์ "ฝนตกชัดเจน" 0.3 มม./15 นาที (≈1.2 มม./ชม.) ใช้ตัดสิน "ฝนกำลังจะตก" และการแจ้งเตือน (กันเตือนผิดจากละอองฝน)
  // DRIZZLE_MM = 0.05 · ถ้า "ตอนนี้" ถึงเกณฑ์นี้ ต้องบอกว่ามีฝนเบา ๆ อยู่ (light) ห้ามบอกว่าไม่มีฝน — คนเปียกฝนอยู่จริง
  const RAIN_MM = 0.3, DRIZZLE_MM = 0.05;
  const SEV = ['ปกติ', 'เฝ้าระวัง', 'เตือนภัย', 'อันตราย'];

  /* ---------- ฝน ---------- */
  // slots: [{start,end,mm}] (ms) · curPrecip: มม. ปัจจุบัน
  function nowcast(slots, curPrecip, now) {
    const cur = slots.find(s => now >= s.start && now < s.end);
    const future = slots.filter(s => s.end > now);
    const wet = s => s.mm >= RAIN_MM;
    if ((cur && wet(cur)) || curPrecip >= RAIN_MM) {
      const mm = Math.max(cur ? cur.mm : 0, curPrecip || 0);
      const stop = future.find(s => s.start > now && !wet(s));
      return { mode: 'rain', mm, until: stop ? stop.start : null };
    }
    // ฝนเบา (≥0.05 แต่ <0.3) ณ ตอนนี้ + เวลาที่คาดว่าจะซาลง (ช่วงแรกที่ต่ำกว่า 0.05)
    const mmNow = Math.max(cur ? cur.mm : 0, curPrecip || 0), light = mmNow >= DRIZZLE_MM;
    const calm = light ? future.find(s => s.start > now && s.mm < DRIZZLE_MM) : null;
    const lightInfo = light ? { light: true, lightMm: mmNow, lightUntil: calm ? calm.start : null } : { light: false };
    const nxt = future.find(wet);
    if (nxt) {
      const at = Math.max(nxt.start, now);
      return Object.assign({ mode: at - now < 20 * 60e3 ? 'soon' : 'later', at, mm: nxt.mm }, lightInfo);
    }
    const drizzle = future.some(s => s.start < now + 60 * 60e3 && s.mm >= DRIZZLE_MM) || light;
    return Object.assign({ mode: 'clear', drizzle }, lightInfo);
  }
  const slotsOf = m => m.time.map((t, i) => ({ start: t * 1000, end: t * 1000 + 900e3, mm: m.precipitation[i] || 0 }));

  /* ---------- PM2.5 (เกณฑ์ 24 ชม. ของกรมควบคุมมลพิษ ปี 2566) ---------- */
  const PM_BANDS = [[15, 'ดีมาก'], [25, 'ดี'], [37.5, 'ปานกลาง'], [75, 'เริ่มมีผลต่อสุขภาพ'], [Infinity, 'มีผลต่อสุขภาพ']];
  function pmLevel(v) {
    const name = PM_BANDS.find(b => v <= b[0])[1];
    const sev = v <= 37.5 ? 0 : v <= 75 ? 1 : v <= 150 ? 2 : 3;
    return { name, sev };
  }

  /* ---------- แผ่นดินไหว (USGS) ---------- */
  const rad = d => d * Math.PI / 180;
  function km(aLat, aLon, bLat, bLon) {
    const h = Math.sin(rad(bLat - aLat) / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLon - aLon) / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
  }
  function quakeSev(mag, dist) {
    if (mag >= 6 && dist <= 300 || mag >= 7 && dist <= 1000) return 3;
    if (mag >= 5 && dist <= 300 || mag >= 6 && dist <= 1000) return 2;
    if (mag >= 2.5 && dist <= 100 || mag >= 4 && dist <= 300 || mag >= 5 && dist <= 1000 || mag >= 6.5) return 1;
    return 0;
  }
  function quakes(feed, lat, lon) {
    const list = (feed.features || []).filter(f => f.properties && f.properties.mag != null).map(f => {
      const [x, y, depth] = f.geometry.coordinates, mag = f.properties.mag, dist = km(lat, lon, y, x);
      return { id: f.id, mag, dist: Math.round(dist), depth: Math.round(depth), time: f.properties.time, place: f.properties.place, tsunami: !!f.properties.tsunami, sev: quakeSev(mag, dist) };
    }).filter(q => q.sev > 0).sort((a, b) => b.sev - a.sev || b.mag - a.mag || a.dist - b.dist);
    return { list, top: list[0] || null, sev: list[0] ? list[0].sev : 0 };
  }

  /* ---------- น้ำท่วม (ประมาณการจาก GloFAS + ปริมาณฝน — ไม่ใช่ประกาศทางการ) ---------- */
  function flood(fl, rain24) {
    let ratio = null, peak = null, base = null, sevRiver = 0;
    const d = fl && fl.daily && fl.daily.river_discharge;
    if (d && d.length) {
      const split = (fl.daily.time || []).findIndex(t => t * 1000 >= Date.now() - 12 * 3600e3);
      const i = split > 0 ? split : Math.floor(d.length * 30 / 37);
      const past = d.slice(0, i).filter(v => v != null), fut = d.slice(i).filter(v => v != null);
      if (past.length && fut.length) {
        base = past.reduce((a, b) => a + b, 0) / past.length; peak = Math.max(...fut);
        if (base >= 1) { ratio = peak / base; sevRiver = ratio >= 5 ? 3 : ratio >= 3 ? 2 : ratio >= 1.8 ? 1 : 0; }
      }
    }
    const sevRain = rain24 >= 150 ? 3 : rain24 >= 90 ? 2 : rain24 >= 60 ? 1 : 0;
    let sev = Math.max(sevRiver, sevRain);
    if (sevRiver >= 1 && sevRain >= 1) sev = Math.min(3, sev + 1);
    return { sev, ratio, peak, base, rain24: Math.round(rain24), sevRiver, sevRain, hasRiver: ratio != null };
  }

  /* ---------- ดึงข้อมูลทั้งหมด ---------- */
  const J = (f, u) => f(u).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
  let _feed = { t: 0, v: null };
  async function usgs(f) {
    if (Date.now() - _feed.t < 5 * 60e3 && _feed.v) return _feed.v;
    const v = await J(f, 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson');
    _feed = { t: Date.now(), v }; return v;
  }
  async function hazards(lat, lon, f) {
    f = f || fetch.bind(globalThis);
    const q = `latitude=${lat}&longitude=${lon}&timeformat=unixtime`;
    const [aq, fl, rain, feed] = await Promise.allSettled([
      J(f, `https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=pm2_5,pm10,us_aqi&hourly=pm2_5&past_hours=24&forecast_hours=24`),
      J(f, `https://flood-api.open-meteo.com/v1/flood?${q}&daily=river_discharge&past_days=30&forecast_days=7`),
      J(f, `https://api.open-meteo.com/v1/forecast?${q}&hourly=precipitation&forecast_hours=24`),
      usgs(f)
    ]);
    const out = { pm: null, quake: null, flood: null, rain24: null };
    if (aq.status === 'fulfilled') {
      const c = aq.value.current, h = aq.value.hourly, now = Date.now() / 1000;
      const past = h.pm2_5.filter((v, i) => v != null && h.time[i] <= now).slice(-24);
      const next = h.pm2_5.filter((v, i) => v != null && h.time[i] > now);
      const avg24 = past.length ? past.reduce((a, b) => a + b, 0) / past.length : null;
      const v = c.pm2_5;
      out.pm = { value: v, avg24, peakNext: next.length ? Math.max(...next) : null, pm10: c.pm10, usAqi: c.us_aqi, ...pmLevel(v) };
    }
    if (rain.status === 'fulfilled') out.rain24 = rain.value.hourly.precipitation.reduce((a, b) => a + (b || 0), 0);
    if (fl.status === 'fulfilled' || out.rain24 != null) out.flood = flood(fl.status === 'fulfilled' ? fl.value : null, out.rain24 || 0);
    if (feed.status === 'fulfilled') out.quake = quakes(feed.value, lat, lon);
    out.sev = Math.max(0, ...['pm', 'quake', 'flood'].map(k => out[k] ? out[k].sev : 0));
    return out;
  }

  /* ---------- payload สำหรับ widget (ทุกแพลตฟอร์ม) ---------- */
  const WMO = c => c === 0 ? 'แจ่มใส' : c <= 2 ? 'มีเมฆบางส่วน' : c === 3 ? 'เมฆมาก' : c <= 48 ? 'หมอก' : c <= 57 ? 'ฝนปรอย' : c <= 67 ? 'ฝนตก' : c <= 77 ? 'หิมะ' : c <= 82 ? 'ฝนตกเป็นช่วง' : c <= 86 ? 'หิมะ' : 'พายุฝนฟ้าคะนอง';
  async function widget(lat, lon, f) {
    f = f || fetch.bind(globalThis);
    const q = `latitude=${lat}&longitude=${lon}&timeformat=unixtime`;
    const [fc, aq, feed] = await Promise.allSettled([
      J(f, `https://api.open-meteo.com/v1/forecast?${q}&current=temperature_2m,precipitation,weather_code&minutely_15=precipitation&forecast_minutely_15=28&past_minutely_15=2`),
      J(f, `https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=pm2_5`),
      usgs(f)
    ]);
    if (fc.status !== 'fulfilled') throw new Error('forecast unavailable');
    const d = fc.value, now = Date.now(), n = nowcast(slotsOf(d.minutely_15), d.current.precipitation, now);
    const mins = t => Math.max(0, Math.round((t - now) / 60e3));
    let headline, sub, minutes = null, eventAt = null;
    if (n.mode === 'rain') { headline = 'ฝนกำลังตก'; eventAt = n.until; minutes = n.until ? mins(n.until) : null; sub = n.until ? `ประมาณการ: หยุดใน ~${minutes} นาที` : 'ยังไม่มีสัญญาณว่าฝนจะหยุด'; }
    else if (n.mode === 'soon' || n.mode === 'later') { eventAt = n.at; minutes = mins(n.at); headline = `ฝนอาจตกใน ~${minutes} นาที`; sub = 'ประมาณการจากแบบจำลอง เวลาคลาดได้'; }
    else { headline = 'ไม่มีฝน'; sub = n.drizzle ? 'อาจมีละอองฝนบาง ๆ' : 'ใน 7 ชั่วโมงข้างหน้า'; }
    if (n.light && n.mode !== 'rain') {   // มีฝนเบาอยู่จริง → อย่าบอกว่าไม่มีฝน
      const calmIn = n.lightUntil ? mins(n.lightUntil) : null;
      headline = 'ฝนปรอยอยู่ตอนนี้';
      sub = (calmIn != null ? `คาดว่าซาลงใน ~${calmIn} นาที` : 'ยังต่อเนื่อง') + (minutes != null ? ` · ฝนตกชัดขึ้นใน ~${minutes} นาที` : '');
    }
    const pm = aq.status === 'fulfilled' ? aq.value.current.pm2_5 : null;
    const pml = pm != null ? pmLevel(pm) : null;
    const eq = feed.status === 'fulfilled' ? quakes(feed.value, lat, lon).top : null;
    const alerts = [];
    if (pml && pml.sev >= 1) alerts.push(`PM2.5 ${Math.round(pm)} · ${pml.name}`);
    if (eq && eq.sev >= 1) alerts.push(`แผ่นดินไหว M${eq.mag.toFixed(1)} ห่าง ${eq.dist} กม.`);
    return {
      updated: now, mode: n.mode, minutes, eventAt, headline, sub,
      temp: Math.round(d.current.temperature_2m), cond: WMO(d.current.weather_code),
      pm25: pm != null ? Math.round(pm) : null, pmLevel: pml ? pml.name : '', pmSev: pml ? pml.sev : 0,
      alert: alerts.join(' | '), alertSev: Math.max(pml ? pml.sev : 0, eq ? eq.sev : 0)
    };
  }

  return { RAIN_MM, DRIZZLE_MM, SEV, nowcast, slotsOf, pmLevel, PM_BANDS, km, quakeSev, quakes, flood, hazards, widget };
});
