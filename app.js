'use strict';
const $ = id => document.getElementById(id);
const REFRESH_MS = 5 * 60e3;
let loc = JSON.parse(localStorage.getItem('loc') || 'null');
if (loc && loc.name === 'ตำแหน่งของฉัน') loc.gps = true;   // ค่าเก่าจากเวอร์ชันก่อน
let data = null, target = null, mode = 'loading', intensity = 0;

/* ---------- icon set (เส้นเดียวกันทั้งชุด) ---------- */
const CLOUD = 'M7 16a3.6 3.6 0 01-.5-7.2A5.2 5.2 0 0116.4 7.7 3.8 3.8 0 0116.8 16H7z';
const I = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/>',
  partly: '<path d="M8.5 3.5v1.6M3.2 8.5h1.6M4.8 4.8l1.1 1.1M12.2 4.8l-1.1 1.1"/><path d="M6.3 11.6a3.2 3.2 0 115.4-2.8"/><path d="M9.5 20a3.4 3.4 0 01-.4-6.8 4.8 4.8 0 019.2.8A3.5 3.5 0 0118 20H9.5z"/>',
  cloud: '<path d="M7 19a4 4 0 01-.6-7.95A5.6 5.6 0 0117 9.6 4.2 4.2 0 0117.5 19H7z"/>',
  fog: '<path d="M4 8h13M7 12h13M4 16h10M9 20h9"/>',
  drizzle: '<path d="'+'M7 14a3.6 3.6 0 01-.5-7.2A5.2 5.2 0 0116.4 5.7 3.8 3.8 0 0116.8 14H7z'+'"/><path d="M9 17.5v1.5M13 17.5v1.5M17 17.5v1.5"/>',
  rain: '<path d="M7 14a3.6 3.6 0 01-.5-7.2A5.2 5.2 0 0116.4 5.7 3.8 3.8 0 0116.8 14H7z"/><path d="M8.5 17l-1 3.2M12.5 17l-1 3.2M16.5 17l-1 3.2"/>',
  storm: '<path d="M7 14a3.6 3.6 0 01-.5-7.2A5.2 5.2 0 0116.4 5.7 3.8 3.8 0 0116.8 14H7z"/><path d="M12.8 14.5l-2.4 3.6h3l-2.2 3.6"/>',
  snow: '<path d="M7 14a3.6 3.6 0 01-.5-7.2A5.2 5.2 0 0116.4 5.7 3.8 3.8 0 0116.8 14H7z"/><path d="M8.5 17.5v.01M12 19.5v.01M15.5 17.5v.01"/>',
  drop: '<path d="M12 3.2s6 6.3 6 10.8a6 6 0 01-12 0c0-4.5 6-10.8 6-10.8z"/>',
  bell: '<path d="M6 16.5v-5.2a6 6 0 0112 0v5.2l1.6 2H4.4l1.6-2z"/><path d="M10 21a2.2 2.2 0 004 0"/>',
  bellOff: '<path d="M6 16.5v-5.2c0-.9.2-1.7.5-2.4M9 5.4a6 6 0 019 5.9v5.2l1.6 2H7"/><path d="M10 21a2.2 2.2 0 004 0M4 4l16 16"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 11-2.2-5.3M19.5 4.5v4.2h-4.2"/>',
  download: '<path d="M12 4v11m0 0l-4-4m4 4l4-4M5 20h14"/>',
  quake: '<path d="M2.5 12h4l2.2-6.5 3.8 13 2.7-8.5 1.3 2H21.5"/>',
  flood: '<path d="M3 8.5c2 0 2.2-1.5 4.5-1.5s2.5 1.5 4.5 1.5 2.2-1.5 4.5-1.5 2.5 1.5 4.5 1.5M3 13c2 0 2.2-1.5 4.5-1.5S10 13 12 13s2.2-1.5 4.5-1.5S19 13 21 13M3 17.5c2 0 2.2-1.5 4.5-1.5s2.5 1.5 4.5 1.5 2.2-1.5 4.5-1.5 2.5 1.5 4.5 1.5"/>',
  wind: '<path d="M3 8h9.5a2.7 2.7 0 10-2.7-2.7M3 12h15a3 3 0 11-3 3M3 16h6.5"/>',
  warn: '<path d="M12 3.5l9.5 16.5h-19L12 3.5zM12 10v4.5M12 17.2v.01"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  pin: '<path d="M12 21.5s7-6 7-11.5a7 7 0 10-14 0c0 5.5 7 11.5 7 11.5z"/><circle cx="12" cy="10" r="2.5"/>'
};
const ico = (n, s = 18) => `<svg class="i i-${n}" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;
document.querySelectorAll('[data-ico]').forEach(b => b.insertAdjacentHTML('afterbegin', ico(b.dataset.ico, 17)));

/* ---------- weather code → icon/text ---------- */
const WMO = c => c === 0 ? ['sun','ท้องฟ้าแจ่มใส'] : c <= 2 ? ['partly','มีเมฆบางส่วน'] : c === 3 ? ['cloud','เมฆมาก'] :
  c <= 48 ? ['fog','หมอก'] : c <= 57 ? ['drizzle','ฝนปรอย'] : c <= 67 ? ['rain','ฝนตก'] : c <= 77 ? ['snow','หิมะ'] :
  c <= 82 ? ['rain','ฝนตกเป็นช่วง'] : c <= 86 ? ['snow','หิมะ'] : ['storm','พายุฝนฟ้าคะนอง'];
const level = mm => mm >= 4 ? 'ตกหนักมาก' : mm >= 1.5 ? 'ตกหนัก' : mm >= 0.5 ? 'ตกปานกลาง' : 'ตกเล็กน้อย';

/* ---------- data ---------- */
async function load() {
  if (!loc) return;
  showPlace(); loadHazards(); loadRadar();
  const u = new URL('https://api.open-meteo.com/v1/forecast');
  u.search = new URLSearchParams({
    latitude: loc.lat, longitude: loc.lon, timeformat: 'unixtime', timezone: 'auto',
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,weather_code,wind_speed_10m,is_day',
    minutely_15: 'precipitation', forecast_minutely_15: 28, past_minutely_15: 2,
    hourly: 'temperature_2m,precipitation_probability,weather_code', forecast_hours: 12
  });
  try {
    const r = await fetch(u); if (!r.ok) throw 0;
    data = await r.json();
    localStorage.setItem('cache', JSON.stringify(data));
  } catch {
    const c = localStorage.getItem('cache');
    if (!c) { $('headline').textContent = 'ออฟไลน์ และยังไม่มีข้อมูล'; return; }
    data = JSON.parse(c); $('updated').textContent = 'OFFLINE';
  }
  render();
}

const slots = () => Core.slotsOf(data.minutely_15);
const analyse = () => Core.nowcast(slots(), data.current.precipitation, Date.now());

/* ---------- render ---------- */
function render() {
  const c = data.current, a = fuse(analyse());
  mode = a.mode; target = a.at || a.until || null; fusedMm = a.mm || 0; fusedNote = a.note || ''; radarOnly = !!a.radarOnly;
  fusedLight = !!a.light && a.mode !== 'rain'; fusedLightUntil = a.lightUntil || null;
  document.body.dataset.state = fusedLight ? 'rain' : a.mode === 'later' ? 'clear' : a.mode;
  document.body.dataset.day = c.is_day;
  intensity = a.mode === 'rain' ? Math.min(1, .35 + a.mm / 4) : fusedLight ? .2 : a.mode === 'soon' ? .08 : 0;

  $('temp').textContent = Math.round(c.temperature_2m) + '°';
  $('feels').textContent = 'รู้สึก ' + Math.round(c.apparent_temperature) + '°';
  $('hum').textContent = Math.round(c.relative_humidity_2m) + '%';
  $('cond').textContent = WMO(c.weather_code)[1];
  $('wind').textContent = Math.round(c.wind_speed_10m);
  $('updated').textContent = 'LIVE · ' + new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

  // bars
  const S = slots().filter(s => s.end > Date.now() - 900e3).slice(0, 24), now = Date.now();
  const max = Math.max(1, ...S.map(s => s.mm));
  $('bars').innerHTML = S.map((s, i) => {
    const h = s.mm >= 0.01 ? Math.max(6, s.mm / max * 100) : 0;
    const cls = (s.mm < 0.01 ? 'zero ' : '') + (now >= s.start && now < s.end ? 'now' : '');
    return `<div class="${cls}" style="height:${h || 3}%;animation-delay:${i * 25}ms" title="${s.mm.toFixed(1)} มม."></div>`;
  }).join('');

  // hours
  const H = data.hourly;
  $('hours').innerHTML = H.time.map((t, i) => {
    const d = new Date(t * 1000);
    return `<div><span class="muted">${d.getHours().toString().padStart(2, '0')}:00</span><span class="ic">${ico(WMO(H.weather_code[i])[0], 26)}</span>
      <span>${Math.round(H.temperature_2m[i])}°</span><span class="p">${ico('drop', 11)}${H.precipitation_probability[i] ?? 0}%</span></div>`;
  }).join('');
  tick();
}

/* ---------- live countdown (วิ่งทุกวินาที) ---------- */
function fmt(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  return { h: Math.floor(s / 3600), m: Math.floor(s % 3600 / 60), s: s % 60 };
}
function tick() {
  if (!data) return;
  const c = $('count'), now = Date.now();
  const set = (eye, head, sub) => { $('eyebrow').textContent = eye; $('headline').textContent = head; $('sub').textContent = sub; };
  const showWord = w => { c.className = 'count big-word'; c.innerHTML = w; };
  const showTime = ms => {
    const t = fmt(ms);
    c.className = t.h ? 'count long' : 'count';
    c.innerHTML = t.h ? `<span>${t.h}</span><small>ชม.</small><span>${t.m}</span><small>นาที</small>`
      : `<span>${t.m}</span><small>นาที</small><span class="sec">${String(t.s).padStart(2, '0')}</span><small class="s">วิ</small>`;
  };
  if (fusedLight) {   // ฝนเบา/ละอองฝนอยู่ตอนนี้ (เกินเกณฑ์ 0.05 มม.) — ต้องไม่บอกว่า "ไม่มีฝน"
    const hm = t => new Date(t).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น.';
    showWord('ฝนปรอย'); $('eyebrow').textContent = 'ตอนนี้';
    $('headline').textContent = 'มีฝนเบา ๆ อยู่';
    let s = fusedLightUntil ? 'คาดว่าซาลงประมาณ ' + hm(fusedLightUntil) : 'ยังต่อเนื่องไปอีกอย่างน้อยหลายชั่วโมง';
    if ((mode === 'soon' || mode === 'later') && target) {
      const left = target - now; if (left <= 0) { load(); return; }
      s += ' · ฝนตกชัดขึ้นประมาณ ' + hm(target) + ' (อีก ' + fmtThai(left) + ')'; maybeNotify(left);
    }
    $('sub').textContent = s;
    return;
  }
  if (mode === 'rain') {
    set('ตอนนี้', 'ฝนกำลังตก', '');
    const mm = fusedMm;
    if (radarOnly) {   // เรดาร์เห็นฝน แต่แบบจำลองว่าแห้ง → ไม่รู้ความแรง/เวลาหยุด ห้ามเดา
      showWord('ฝนตก'); $('eyebrow').textContent = 'ตอนนี้';
      $('sub').textContent = (rd.heavy ? 'เรดาร์เห็นฝนแรง' : 'เรดาร์เห็นฝนเหนือตำแหน่งคุณ') + ' · แบบจำลองยังไม่เห็นฝน จึงบอกเวลาหยุดไม่ได้';
      return;
    }
    if (target) { showTime(target - now); $('sub').textContent = `${level(mm)} · คาดว่าฝนหยุดใน ${fmtThai(target - now)}`; }
    else { showWord('ฝนตก'); $('sub').textContent = `${level(mm)} · ยังไม่มีสัญญาณว่าฝนจะหยุดใน 7 ชม.`; }
    $('eyebrow').textContent = 'ฝนจะหยุดใน';
  } else if (mode === 'soon' || mode === 'later') {
    const left = target - now;
    if (left <= 0) { load(); return; }
    showTime(left);
    $('eyebrow').textContent = 'ฝนจะตกใน';
    $('headline').textContent = mode === 'soon' ? 'เตรียมร่ม! ฝนกำลังมา' : 'ยังมีเวลา แต่ฝนกำลังจะมา';
    $('sub').textContent = 'ประมาณ ' + new Date(target).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น. · ประมาณการ เวลาคลาดได้หลายสิบนาที';
    if (fusedNote) $('sub').textContent += ' · ' + fusedNote;
    maybeNotify(left);
  } else {
    showWord('ไม่มีฝน');
    $('eyebrow').textContent = 'ใน 7 ชั่วโมงข้างหน้า';
    $('headline').textContent = analyse().drizzle ? 'ไม่มีฝนที่ต้องกังวล' : 'ฟ้าโปร่ง ออกไปได้เลย';
    $('sub').textContent = WMO(data.current.weather_code)[1];
  }
  if (mode === 'rain' && fusedNote) $('sub').textContent += ' · ' + fusedNote;
}
/* ---------- radar: ตรวจยืนยัน/เสริมแบบจำลอง ---------- */
let rd = null, fusedMm = 0, fusedNote = '', radarOnly = false, fusedLight = false, fusedLightUntil = null;
// กฎรวมผล (ตั้งใจให้เรียบง่าย): เรดาร์ "เห็นฝนที่ตัวคุณ" ชนะแบบจำลอง · เรดาร์เห็นกลุ่มฝนกำลังเข้าใกล้ + แบบจำลองว่าแห้ง → เตือนเร็วขึ้น
function fuse(a) {
  if (!rd) return a;
  if (rd.rainingNow && a.mode !== 'rain')
    return { mode: 'rain', mm: 0, until: null, radarOnly: true };
  if (rd.etaAt && rd.etaMin <= 40 && (a.mode === 'clear' || (a.mode === 'later' && rd.etaAt < a.at - 20 * 60e3)))
    return { mode: rd.etaMin <= 30 ? 'soon' : 'later', at: rd.etaAt, mm: a.mm || 0, note: 'เรดาร์เห็นกลุ่มฝนเคลื่อนเข้ามา' };
  if (a.mode === 'rain' && !rd.rainingNow && (rd.nearestKm == null || rd.nearestKm > 30))
    return Object.assign({}, a, { note: 'เรดาร์ยังไม่เห็นฝนใกล้คุณ (แบบจำลองอาจเกินจริง หรืออยู่นอกเขตเรดาร์)' });
  return a;
}
let radarTimer = 0, radarLoading = false;
async function loadRadar() {
  if (!loc || !window.Radar || radarLoading) return;
  radarLoading = true;
  try { rd = await Radar.analyse(loc.lat, loc.lon); } catch { rd = null; }
  radarLoading = false;
  renderRadar();
  if (data) render();
}
function renderRadar() {
  const line = $('radarLine'), cv = $('radarCv');
  clearInterval(radarTimer);
  if (!rd) { line.textContent = 'โหลดเรดาร์ไม่ได้ในตอนนี้ — ใช้แบบจำลองอย่างเดียว'; $('radarTime').textContent = ''; return; }
  const age = Math.round((Date.now() - rd.frameTime) / 60e3);
  $('radarTime').textContent = 'ภาพล่าสุด ' + new Date(rd.frameTime).toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' }) + ' น. (อายุ ~' + age + ' นาที)';
  let msg;
  if (rd.rainingNow) msg = (rd.heavy ? 'เรดาร์เห็นฝนแรงเหนือตำแหน่งคุณ' : 'เรดาร์เห็นฝนเหนือตำแหน่งคุณ');
  else if (rd.etaMin != null && rd.motion) msg = `กลุ่มฝนเคลื่อนจากทาง${rd.motion.from} ~${rd.motion.speedKmh} กม./ชม. คาดถึงคุณใน ~${rd.etaMin} นาที (เดาจากการเคลื่อนที่ ไม่ใช่พยากรณ์)`;
  else if (rd.motion && rd.motion.speedKmh < 3 && rd.nearestKm != null) msg = `ยังไม่มีฝนเหนือคุณ · ฝนใกล้สุด ~${Math.round(rd.nearestKm)} กม. และแทบไม่เคลื่อนที่`;
  else if (rd.motion && rd.nearestKm != null) msg =`ยังไม่มีฝนเหนือคุณ · ฝนใกล้สุด ~${Math.round(rd.nearestKm)} กม. เคลื่อนจากทาง${rd.motion.from} ~${rd.motion.speedKmh} กม./ชม. แต่ไม่ได้มุ่งมาทางคุณ`;
  else if (rd.nearestKm != null) msg = `ยังไม่มีฝนเหนือคุณ · ฝนใกล้สุด ~${Math.round(rd.nearestKm)} กม. (ประเมินทิศทางไม่ได้)`;
  else msg = 'ไม่พบฝนในรัศมี ~75 กม. (หรืออยู่นอกเขตครอบคลุมของเรดาร์)';
  line.textContent = msg;
  const o = Radar.outlook(rd), pe = $('radarProb');
  pe.hidden = !o;
  if (o) { pe.dataset.level = o.level; pe.textContent = `โอกาสฝนเข้าเหนือคุณใน 40 นาที ≈ ${o.pct}% · ${o.why}`; }
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches, last = rd.frames.length - 1;
  if (still) { Radar.drawFrame(cv, rd, last, null); return; }
  let i = 0, t0 = performance.now();
  const step = () => {
    if (document.hidden) return;
    Radar.drawFrame(cv, rd, i, ((performance.now() - t0) / 3500 % 1) * Math.PI * 2);
    i = (i + 1) % rd.frames.length;
  };
  step(); radarTimer = setInterval(step, 450);
}
setInterval(loadRadar, 5 * 60e3);

function fmtThai(ms) { const t = fmt(ms); return t.h ? `${t.h} ชม. ${t.m} นาที` : `${t.m} นาที`; }
setInterval(tick, 1000);
setInterval(load, REFRESH_MS);
document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });

/* ---------- theme ---------- */
const SUN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 119.5 4a7 7 0 0010.5 10.5z"/></svg>';
function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  $('themeBtn').innerHTML = t === 'light' ? MOON : SUN;
  $('themeBtn').setAttribute('aria-label', t === 'light' ? 'เปลี่ยนเป็นธีมมืด' : 'เปลี่ยนเป็นธีมสว่าง');
  document.querySelector('meta[name=theme-color]').content = t === 'light' ? '#CFE3F4' : '#070B1A';
}
$('themeBtn').onclick = () => {
  const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  localStorage.setItem('theme', t); applyTheme(t);
};
matchMedia('(prefers-color-scheme:light)').addEventListener('change', e => { if (!localStorage.getItem('theme')) applyTheme(e.matches ? 'light' : 'dark'); });
applyTheme(document.documentElement.dataset.theme);

/* ---------- place name (reverse geocode) ---------- */
function showPlace() {
  $('place').textContent = loc.name;
  navigator.serviceWorker?.controller?.postMessage({ type: 'loc', loc: { lat: loc.lat, lon: loc.lon, name: loc.name } });
  $('coords').textContent = loc.gps ? `พิกัด ${loc.lat.toFixed(3)}, ${loc.lon.toFixed(3)}` : '';
  if (loc.gps && !loc.resolved) reverse(loc);
}
async function reverse(l) {
  try {
    const r = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${l.lat}&longitude=${l.lon}&localityLanguage=th`).then(r => r.json());
    const parts = [r.locality, r.city && r.city !== r.locality ? r.city : r.principalSubdivision].filter(Boolean);
    if (!parts.length) return;
    if (loc !== l) return;                      // ผู้ใช้เปลี่ยนตำแหน่งไปแล้ว
    l.name = parts.join(', '); l.resolved = true;
    localStorage.setItem('loc', JSON.stringify(l)); showPlace(); syncPush();
  } catch {}
}

/* ---------- ภัยพิบัติ / PM2.5 ---------- */
const SEVN = Core.SEV;
const getPrefs = () => Object.assign({ rain: true, pm: true, quake: true, flood: true }, JSON.parse(localStorage.getItem('alerts') || '{}'));
function ago(ms) { const m = Math.round((Date.now() - ms) / 60e3); return m < 60 ? m + ' นาทีที่แล้ว' : Math.round(m / 60) + ' ชม.ที่แล้ว'; }
let haz = null, hazAlerted = {};
async function loadHazards() {
  if (!loc) return;
  try { haz = await Core.hazards(loc.lat, loc.lon); localStorage.setItem('hazCache', JSON.stringify(haz)); }
  catch { const c = localStorage.getItem('hazCache'); if (c) haz = JSON.parse(c); }
  renderHazards();
}
function hazRow(kind, sev, title, value, lines) {
  return `<div class="haz" data-sev="${sev}"><span class="hz-ic">${ico(kind, 22)}</span>
    <div class="hz-b"><div class="hz-t"><b>${title}</b><em>${SEVN[sev]}</em></div><div class="hz-v">${value}</div>${lines.map(l => `<p>${l}</p>`).join('')}</div></div>`;
}
function renderHazards() {
  const box = $('hazards'), bar = $('alertBar');
  if (!haz) { box.innerHTML = '<p class="muted">ยังไม่มีข้อมูล</p>'; return; }
  const rows = [], worst = [];
  if (haz.pm) {
    const p = haz.pm;
    rows.push(hazRow('wind', p.sev, 'PM2.5', `${Math.round(p.value)} <small>µg/m³ · ${p.name}</small>`,
      [p.avg24 != null ? `เฉลี่ย 24 ชม. ${Math.round(p.avg24)}${p.peakNext != null ? ` · คาดสูงสุดใน 24 ชม. ${Math.round(p.peakNext)}` : ''}` : '', p.sev >= 1 ? 'ควรสวมหน้ากาก N95 เมื่อออกนอกอาคาร' : ''].filter(Boolean)));
    if (p.sev >= 2) worst.push([p.sev, `PM2.5 ${Math.round(p.value)} µg/m³ — ${p.name}`]);
  }
  if (haz.quake) {
    const q = haz.quake, t = q.top;
    rows.push(t ? hazRow('quake', q.sev, 'แผ่นดินไหว', `M${t.mag.toFixed(1)} <small>ห่าง ${t.dist} กม. · ลึก ${t.depth} กม.</small>`,
      [`${t.place} · ${ago(t.time)}`, q.list.length > 1 ? `มีอีก ${q.list.length - 1} เหตุการณ์ใน 24 ชม.` : '', t.tsunami ? 'มีประกาศเตือนสึนามิ' : ''].filter(Boolean))
      : hazRow('quake', 0, 'แผ่นดินไหว', 'ไม่พบ <small>ใกล้คุณใน 24 ชม.</small>', []));
    if (t && q.sev >= 2) worst.push([q.sev, `แผ่นดินไหว M${t.mag.toFixed(1)} ห่าง ${t.dist} กม.`]);
  }
  if (haz.flood) {
    const f = haz.flood;
    rows.push(hazRow('flood', f.sev, 'น้ำท่วม / ฝนหนัก', `${f.rain24} <small>มม. ใน 24 ชม. ข้างหน้า</small>`,
      [f.hasRiver ? `ระดับน้ำคาดสูงสุด ${f.ratio.toFixed(1)}× ของค่าเฉลี่ย 30 วัน` : 'ไม่มีข้อมูลแม่น้ำใกล้จุดนี้']));
    if (f.sev >= 2) worst.push([f.sev, `เสี่ยงน้ำท่วม — ฝน ${f.rain24} มม./24 ชม.`]);
  }
  box.innerHTML = rows.join('');
  $('hazTime').textContent = 'อัปเดต ' + new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });
  worst.sort((a, b) => b[0] - a[0]);
  bar.hidden = !worst.length;
  if (worst.length) { bar.dataset.sev = worst[0][0]; bar.innerHTML = ico('warn', 20) + '<div>' + worst.map(w => `<b>${w[1]}</b>`).join('') + '</div>'; }
  localNotifyHazard(worst);
}
function localNotifyHazard(worst) {              // สำรอง เมื่อไม่มีเซิร์ฟเวอร์ Push
  if (pushMode !== 'local' || !worst.length) return;
  const [sev, text] = worst[0];
  if ((hazAlerted[text] || 0) > Date.now() - 6 * 3600e3) return;
  hazAlerted[text] = Date.now();
  swReg().then(r => r && r.showNotification(SEVN[sev] + ': ' + text, { body: loc.name, icon: 'icon-192.png', tag: 'hazard' }));
}
setInterval(loadHazards, 10 * 60e3);
const cfg = $('alertDlg');
$('alertCfgBtn').onclick = () => { const p = getPrefs(); $('oRain').checked = p.rain; $('oPm').checked = p.pm; $('oQuake').checked = p.quake; $('oFlood').checked = p.flood; cfg.showModal(); };
cfg.addEventListener('close', () => {
  localStorage.setItem('alerts', JSON.stringify({ rain: $('oRain').checked, pm: $('oPm').checked, quake: $('oQuake').checked, flood: $('oFlood').checked }));
  syncPush();
});

/* ---------- notifications (Web Push + local fallback) ---------- */
let notified = 0, pushMode = 'off';
const note = t => { $('notifyNote').textContent = t || ''; };
const b64 = k => Uint8Array.from(atob((k + '='.repeat((4 - k.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
async function swReg() { return 'serviceWorker' in navigator ? navigator.serviceWorker.ready : null; }
function maybeNotify(left) {                    // สำรอง: ตอนเปิดแอปอยู่ แต่ยังไม่มี Push จากเซิร์ฟเวอร์
  if (pushMode !== 'local' || !getPrefs().rain || left > 15 * 60e3 || Date.now() - notified < 30 * 60e3) return;
  notified = Date.now();
  swReg().then(r => r && r.showNotification('ฝนจะตกใน ' + fmtThai(left), { body: loc.name, icon: 'icon-192.png', tag: 'rain' }));
}
async function syncPush() {                      // ส่งตำแหน่งล่าสุดให้เซิร์ฟเวอร์ตรวจฝนให้ — คืน true เมื่อเซิร์ฟเวอร์รับแล้วเท่านั้น
  if (pushMode !== 'push') return false;
  try {
    const sub = await (await swReg()).pushManager.getSubscription(); if (!sub) return false;
    const r = await fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sub, lat: loc.lat, lon: loc.lon, name: loc.name, prefs: getPrefs() }) });
    return r.ok;
  } catch { return false; }
}
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
async function enableNotify() {
  // iPhone รับ Push ได้เมื่อติดตั้งเป็นแอปบนหน้าจอโฮมแล้วเท่านั้น (iOS 16.4+)
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone())
    return note('บน iPhone ต้องเพิ่มแอปไปที่หน้าจอโฮมก่อน: กดปุ่มแชร์ › เพิ่มไปยังหน้าจอโฮม แล้วเปิดจากไอคอนนั้น จึงจะกดเปิดแจ้งเตือนได้');
  if (!('Notification' in window) || !('PushManager' in window)) return note('เบราว์เซอร์นี้ไม่รองรับการแจ้งเตือนแบบ Push');
  const p = await Notification.requestPermission();
  if (p !== 'granted') { localStorage.setItem('notify', '0'); updateNotifyUI(); return note('การแจ้งเตือนถูกปิดกั้น เปิดได้ที่การตั้งค่าของเครื่อง/เบราว์เซอร์'); }
  try {
    const reg = await swReg(), r = await fetch('/api/vapid');
    if (!r.ok) throw new Error('server not configured');
    const { key } = await r.json();
    await reg.pushManager.getSubscription() || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) });
    pushMode = 'push';
    if (!await syncPush()) throw new Error('server rejected');
  } catch (e) { pushMode = 'local'; }
  localStorage.setItem('notify', '1');
  updateNotifyUI();
}
async function disableNotify() {
  try {
    const sub = await (await swReg()).pushManager.getSubscription();
    if (sub) { fetch('/api/unsubscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {}); await sub.unsubscribe(); }
  } catch {}
  pushMode = 'off'; localStorage.setItem('notify', '0'); updateNotifyUI();
}
function updateNotifyUI() {
  const on = pushMode !== 'off';
  $('notifyBtn').innerHTML = ico(on ? 'bell' : 'bellOff', 17) + (on ? 'แจ้งเตือนฝน: เปิด' : 'แจ้งเตือนก่อนฝนตก');
  $('notifyBtn').setAttribute('aria-pressed', on);
  $('testPushBtn').hidden = pushMode !== 'push';
  note(pushMode === 'push' ? 'แจ้งเตือนฝนและภัยพิบัติที่เลือกไว้ แม้ปิดแอปอยู่' : pushMode === 'local' ? 'ยังเชื่อมเซิร์ฟเวอร์ Push ไม่ได้ จึงแจ้งเตือนได้เฉพาะตอนเปิดแอปไว้' : '');
}
$('notifyBtn').onclick = () => pushMode === 'off' ? enableNotify() : disableNotify();
async function initNotify() {
  if (localStorage.getItem('notify') !== '1' || !('Notification' in window) || Notification.permission !== 'granted') return updateNotifyUI();
  try { const sub = await (await swReg()).pushManager.getSubscription(); pushMode = sub ? 'push' : 'local'; if (sub) syncPush(); } catch { pushMode = 'local'; }
  updateNotifyUI();
}
$('testPushBtn').onclick = async () => {
  try {
    const sub = await (await swReg()).pushManager.getSubscription();
    if (!sub) return note('ยังไม่ได้สมัครรับ Push — กดปิดแล้วเปิดแจ้งเตือนใหม่');
    note('กำลังส่ง…');
    const r = await fetch('/api/test', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) });
    note(r.ok ? 'ส่งแล้ว — ลองล็อกหน้าจอหรือปิดแอป แล้วรอสักครู่ จะเห็นการแจ้งเตือน'
      : r.status === 404 ? 'เซิร์ฟเวอร์ยังไม่มีข้อมูลของเครื่องนี้ — กดปิดแล้วเปิดแจ้งเตือนใหม่'
      : r.status === 429 ? 'ส่งถี่เกินไป รอสักครู่แล้วลองใหม่' : r.status === 410 ? 'การสมัครหมดอายุ — กดปิดแล้วเปิดแจ้งเตือนใหม่' : 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง');
  } catch { note('ส่งไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่'); }
};
$('refreshBtn').onclick = load;

/* ---------- location ---------- */
// คืน { ok:true } หรือ { ok:false, code } — code: 'unsupported' | 'denied' | 'unavailable' | 'timeout' | 'insecure'
function gps() {
  return new Promise(res => {
    if (!window.isSecureContext) return res({ ok: false, code: 'insecure' });
    if (!navigator.geolocation) return res({ ok: false, code: 'unsupported' });
    navigator.geolocation.getCurrentPosition(p => {
      loc = { lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3), name: 'ตำแหน่งของฉัน', gps: true };
      localStorage.setItem('loc', JSON.stringify(loc)); res({ ok: true });
    }, e => res({ ok: false, code: e.code === 1 ? 'denied' : e.code === 3 ? 'timeout' : 'unavailable' }),
    { timeout: 15000, maximumAge: 600e3, enableHighAccuracy: false });
  });
}
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const GPS_HELP = {
  denied: IOS ? 'ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง — เปิดที่ ตั้งค่า › ความเป็นส่วนตัวและความปลอดภัย › บริการหาตำแหน่ง แล้วเลือกเบราว์เซอร์ที่ใช้เป็น "ขณะใช้แอป" จากนั้นรีเฟรชหน้านี้ หรือค้นหาเมืองด้านบนแทน'
              : 'ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง — กดไอคอนล็อกข้างที่อยู่เว็บ แล้วอนุญาต "ตำแหน่ง" จากนั้นลองใหม่ หรือค้นหาเมืองด้านบนแทน',
  timeout: 'หาตำแหน่งไม่ทันเวลา — ลองออกไปที่โล่งหรือเปิด Wi-Fi/GPS แล้วกดใหม่ หรือค้นหาเมืองด้านบนแทน',
  unavailable: 'ยังหาตำแหน่งไม่ได้ในตอนนี้ — ตรวจว่าเปิดบริการหาตำแหน่งของเครื่องแล้ว หรือค้นหาเมืองด้านบนแทน',
  unsupported: 'เบราว์เซอร์นี้ไม่รองรับการหาตำแหน่ง — ค้นหาเมืองด้านบนแทน',
  insecure: 'ต้องเปิดผ่าน https เพื่อใช้ตำแหน่ง — ค้นหาเมืองด้านบนแทน'
};
const dlg = $('dlg');
$('locBtn').onclick = () => dlg.showModal();
$('gpsBtn').onclick = async () => {
  const msg = $('gpsMsg'); msg.textContent = 'กำลังหาตำแหน่ง…'; msg.dataset.err = '';
  const r = await gps();
  if (r.ok) { msg.textContent = ''; dlg.close(); load(); syncPush(); }
  else { msg.textContent = GPS_HELP[r.code]; msg.dataset.err = '1'; $('q').focus(); }
};
dlg.addEventListener('close', () => { $('gpsMsg').textContent = ''; });
let tm;
$('q').oninput = e => {
  clearTimeout(tm);
  tm = setTimeout(async () => {
    const q = e.target.value.trim(); if (q.length < 2) return;
    const r = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=th`).then(r => r.json()).catch(() => ({}));
    $('results').innerHTML = (r.results || []).map((x, i) =>
      `<li data-i="${i}">${x.name} <small>${x.admin1 || ''} ${x.country || ''}</small></li>`).join('');
    $('results').onclick = ev => {
      const li = ev.target.closest('li'); if (!li) return;
      const x = r.results[li.dataset.i];
      loc = { lat: x.latitude, lon: x.longitude, name: x.name };
      localStorage.setItem('loc', JSON.stringify(loc)); dlg.close(); load(); syncPush();
    };
  }, 300);
};
$('searchForm').onsubmit = e => e.preventDefault();

/* ---------- rain canvas ---------- */
const cv = $('rain'), ctx = cv.getContext('2d');
let W, H, drops = [], splashes = [];
function size() { const d = devicePixelRatio || 1; W = cv.width = innerWidth * d; H = cv.height = innerHeight * d; ctx.setTransform(d, 0, 0, d, 0, 0); W /= d; H /= d; }
addEventListener('resize', size); size();
const reduce = matchMedia('(prefers-reduced-motion:reduce)').matches;
let cur = 0;
(function frame() {
  const light = document.documentElement.dataset.theme === 'light', rc = light ? '30,95,160' : '160,220,255';
  cur += (intensity - cur) * 0.02;          // ค่อยๆ เปลี่ยนความหนาแน่น
  ctx.clearRect(0, 0, W, H);
  if (!reduce) {
    const want = Math.floor(cur * 220);
    while (drops.length < want) drops.push({ x: Math.random() * (W + 200), y: -20, l: 10 + Math.random() * 18, v: 12 + Math.random() * 10, o: .2 + Math.random() * .35 });
    ctx.lineWidth = 1.1;
    const slant = 3 + cur * 5;
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      ctx.strokeStyle = `rgba(${rc},${d.o * (light ? 1.4 : 1)})`;
      ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - d.l * slant / 20, d.y + d.l); ctx.stroke();
      d.y += d.v; d.x -= d.v * slant / 20;
      if (d.y > H) {
        if (Math.random() < .35) splashes.push({ x: d.x, y: H - 2, r: 1, a: .4 });
        if (drops.length > want) drops.splice(i, 1); else { d.y = -20; d.x = Math.random() * (W + 200); }
      }
    }
    for (let i = splashes.length - 1; i >= 0; i--) {
      const s = splashes[i]; s.r += .6; s.a -= .025;
      if (s.a <= 0) { splashes.splice(i, 1); continue; }
      ctx.strokeStyle = `rgba(${rc},${s.a})`;
      ctx.beginPath(); ctx.ellipse(s.x, s.y, s.r * 2, s.r * .6, 0, 0, 7); ctx.stroke();
    }
  }
  requestAnimationFrame(frame);
})();

/* ---------- PWA ---------- */
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
let dip;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); dip = e; $('installBtn').hidden = false; });
$('installBtn').onclick = async () => { dip.prompt(); await dip.userChoice; $('installBtn').hidden = true; };

/* ---------- boot ---------- */
(async () => {
  if (data = null, localStorage.getItem('cache') && loc) { data = JSON.parse(localStorage.getItem('cache')); try { render(); } catch {} }
  if (!loc) { await gps(); if (!loc) loc = { lat: 13.756, lon: 100.502, name: 'กรุงเทพฯ' }; }
  load(); initNotify();
})();
