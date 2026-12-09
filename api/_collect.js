// เก็บ "ค่าที่ทำนาย" จากเรดาร์ทุกเฟรมใหม่ (~ทุก 10 นาที) ใน ~25 จุดทั่วไทย เพื่อนำไปฟิตโมเดลใหม่ภายหลัง (scripts/refit.js)
// ป้ายกำกับ (ฝนมาถึงจริงไหม) ไม่ต้องเก็บ: อ่านจากเฟรมถัดไปของจุดเดียวกันตอนฟิต
// ข้อมูลใน Redis: radar:last (เวลาเฟรมล่าสุดที่เก็บ), radarlog (list, ใหม่สุดก่อน, เก็บ ~30 วัน)
const Radar = require('../radar.js');
const { PNG } = require('pngjs');
Radar.setDecoder(buf => PNG.sync.read(Buffer.from(buf)).data);

// [id, lat, lon] — เมืองใหญ่กระจายทุกภาค
const POINTS = [
  ['bkk', 13.756, 100.502], ['cnx', 18.788, 98.985], ['cri', 19.907, 99.83], ['nan', 18.783, 100.78], ['mhs', 19.301, 97.968],
  ['pls', 16.82, 100.26], ['tak', 16.884, 99.125], ['nsw', 15.704, 100.137], ['kkc', 16.44, 102.835], ['udn', 17.41, 102.79],
  ['skn', 17.16, 104.15], ['nrt', 14.975, 102.1], ['ubn', 15.244, 104.847], ['kan', 14.02, 99.53], ['hhn', 12.57, 99.96],
  ['ryg', 12.68, 101.28], ['cti', 12.61, 102.104], ['trt', 12.24, 102.517], ['chp', 10.495, 99.18], ['sri', 9.14, 99.33],
  ['nst', 8.43, 99.96], ['pkt', 7.88, 98.39], ['krb', 8.086, 98.906], ['hyi', 7.0, 100.47], ['nwt', 6.426, 101.823]
];
const KEEP = 4320;   // ~30 วัน ที่ 1 เรคอร์ด/10 นาที

const r3 = x => Math.round(x * 1000) / 1000;

// พยากรณ์ฝนของ Open-Meteo (ที่แอปใช้อยู่จริง) ณ ตอนเก็บ: fm = ปริมาณสูงสุดต่อ 15 นาที, fs = ผลรวม ภายใน 40 นาทีข้างหน้า (มม.)
// เก็บคู่กับเรดาร์ เพื่อวัดความแม่นของพยากรณ์เอง และฟิตโมเดลรวมได้ภายหลัง · 1 คำขอสำหรับทุกจุด · ล้มเหลวได้โดยไม่กระทบ log เรดาร์
async function forecast() {
  const u = new URL('https://api.open-meteo.com/v1/forecast');
  u.search = new URLSearchParams({ latitude: POINTS.map(p => p[1]).join(','), longitude: POINTS.map(p => p[2]).join(','),
    minutely_15: 'precipitation', forecast_minutely_15: 8, past_minutely_15: 0, timeformat: 'unixtime', timezone: 'UTC' });
  const r = await fetch(u, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error('open-meteo ' + r.status);
  const j = await r.json(), arr = Array.isArray(j) ? j : [j], now = Date.now() / 1000;
  if (arr.length !== POINTS.length) throw new Error('open-meteo size');
  return arr.map(x => {
    let fm = 0, fs = 0;
    x.minutely_15.time.forEach((t, i) => {
      if (t + 900 > now && t < now + 2400) { const v = x.minutely_15.precipitation[i] || 0; fm = Math.max(fm, v); fs += v; }
    });
    return { fm: Math.round(fm * 100) / 100, fs: Math.round(fs * 100) / 100 };
  });
}

async function sample(opt = {}) {
  const out = [];
  for (let i = 0; i < POINTS.length; i += 8) {            // 8 จุดพร้อมกัน (กระเบื้องซ้ำใช้แคช)
    const part = await Promise.all(POINTS.slice(i, i + 8).map(async ([id, la, lo]) => {
      const r = await Radar.analyse(la, lo, Object.assign({ lite: true, strict: true }, opt));
      const o = Radar.outlook(r);
      return { id, t: r.frameTime, now: r.rainingNow ? 1 : 0, near: r.nearestKm == null ? null : Math.round(r.nearestKm * 10) / 10,
        c15: r3(r.feat.c15), c30: r3(r.feat.c30), c60: r3(r.feat.c60), eta: r.etaMin, p: o ? o.pct : null };
    }));
    out.push(...part);
  }
  return out;
}

// store: { cmd(args) } · คืน { logged, t } หรือ { skipped } ถ้าเฟรมนี้เก็บแล้ว
async function collect(store, opt = {}) {
  const t = opt.asOf != null ? null : await Radar.latest();
  if (t != null) {
    const last = Number(await store.cmd(['GET', 'radar:last'])) || 0;
    if (t <= last) return { skipped: 'frame already logged' };
  }
  const pts = await sample(opt);
  const fc = opt.asOf != null ? null : await forecast().catch(() => null);   // ไม่มีพยากรณ์ก็ยังเก็บเรดาร์
  if (fc) pts.forEach((p, i) => Object.assign(p, fc[i]));
  const frameTime = pts[0].t;
  if (pts.some(p => p.t !== frameTime)) throw new Error('mixed frame times');   // เฟรมใหม่โผล่ระหว่างทาง → ปล่อยรอบหน้า
  const rec = { t: frameTime, ft: Date.now(), p: pts.map(({ t: _t, ...rest }) => rest) };
  await store.cmd(['LPUSH', 'radarlog', JSON.stringify(rec)]);
  await store.cmd(['LTRIM', 'radarlog', 0, KEEP - 1]);
  if (t != null) await store.cmd(['SET', 'radar:last', String(frameTime)]);
  return { logged: pts.length, t: frameTime, forecast: !!fc };
}

module.exports = { collect, sample, POINTS };
