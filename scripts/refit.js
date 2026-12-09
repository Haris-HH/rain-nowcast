#!/usr/bin/env node
/* ฟิตโมเดล "โอกาสฝนเข้าใน 40 นาที" ใหม่จาก log จริงที่เซิร์ฟเวอร์สะสม (api/_collect.js)
   ใช้:  node scripts/refit.js                       ← ดึงจาก https://rain-nowcast.vercel.app/api/radarlog (ใช้ CRON_SECRET ใน .env.push)
         node scripts/refit.js --file log.jsonl      ← อ่านไฟล์ (1 เรคอร์ดต่อบรรทัด)
         node scripts/refit.js --url https://...     ← โดเมนอื่น
   ป้ายกำกับ: จุดที่ตอน t "ยังไม่มีฝนเหนือจุด" แล้วมี now=1 ในเฟรมถัดไปภายใน 40 นาที = 1
   ไม่แก้ radar.js ให้เอง — แสดงผลเทียบกับโมเดลปัจจุบัน แล้วให้คนตัดสินใจ */
const fs = require('fs'), path = require('path');
const { POINTS } = require('../api/_collect.js');
const Radar = require('../radar.js');
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const H = 40 * 60e3, MIN_POS = 150;
const geo = Object.fromEntries(POINTS.map(([id, la, lo]) => [id, { la, lo }]));

async function load() {
  const file = arg('--file');
  if (file) return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
  const base = arg('--url', 'https://rain-nowcast.vercel.app');
  let secret = process.env.CRON_SECRET;
  if (!secret) { try { secret = /^CRON_SECRET=(.+)$/m.exec(fs.readFileSync(path.join(__dirname, '..', '.env.push'), 'utf8'))[1].trim(); } catch {} }
  if (!secret) throw new Error('ไม่พบ CRON_SECRET (ตั้ง env หรือมี .env.push)');
  const all = []; let from = 0, total = Infinity;
  while (from < total) {
    const r = await fetch(`${base}/api/radarlog?from=${from}&n=200`, { headers: { Authorization: 'Bearer ' + secret } });
    if (!r.ok) throw new Error('radarlog ' + r.status);
    const j = await r.json(); total = j.total; all.push(...j.records); from += 200; if (!j.records.length) break;
  }
  return all;
}

function dataset(records) {
  const recs = records.slice().sort((a, b) => a.t - b.t), last = recs.length ? recs[recs.length - 1].t : 0, rows = [];
  for (let i = 0; i < recs.length; i++) {
    const r = recs[i]; if (r.t + H > last) break;                       // ยังไม่ครบ 40 นาที → ยังตัดสินไม่ได้
    const fut = recs.filter(x => x.t > r.t && x.t <= r.t + H);
    if (fut.length < 3) continue;                                         // log ขาดช่วง
    for (const p of r.p) {
      if (p.now || p.near == null || p.near > 70 || !geo[p.id]) continue; // ให้ตรงกับเงื่อนไขตอนฟิตครั้งแรก (มีฝนในรัศมี ≤70 กม. และยังไม่ตกเหนือจุด)
      const y = fut.some(x => (x.p.find(q => q.id === p.id) || {}).now === 1) ? 1 : 0;
      rows.push({ ...p, ...geo[p.id], y, t: r.t });
    }
  }
  return rows;
}

const sig = z => 1 / (1 + Math.exp(-z));
let USE_F = false;   // ใส่ฟีเจอร์พยากรณ์ (fm/fs) ด้วยหรือไม่
const vec = r => { const x = [1, Math.log(r.near + 1), r.c15 * 4, r.c30 * 4, r.c60 * 4]; if (USE_F) x.push(Math.min(r.fm, 5), Math.min(r.fs, 10) / 2); return x; };
const dot = (x, w) => x.reduce((a, b, j) => a + b * w[j], 0);
function fit(rows, lam = 5, it = 1500, lr = 0.3) {
  const X = rows.map(vec), D = X[0].length, w = new Array(D).fill(0);
  for (let t = 0; t < it; t++) {
    const g = new Array(D).fill(0);
    for (let i = 0; i < rows.length; i++) { const e = sig(dot(X[i], w)) - rows[i].y; for (let j = 0; j < D; j++) g[j] += e * X[i][j]; }
    for (let j = 0; j < D; j++) w[j] -= lr * (g[j] / rows.length + (j ? lam * w[j] / rows.length : 0));
  }
  return w;
}
function auc(ps, ys) {
  const idx = ps.map((_, i) => i).sort((a, b) => ps[a] - ps[b]), rank = new Array(ps.length); let i = 0;
  while (i < idx.length) { let j = i; while (j + 1 < idx.length && ps[idx[j + 1]] === ps[idx[i]]) j++; for (let k = i; k <= j; k++) rank[idx[k]] = (i + j) / 2 + 1; i = j + 1; }
  let rs = 0, n1 = 0; ys.forEach((y, k) => { if (y) { rs += rank[k]; n1++; } });
  const n0 = ys.length - n1; return n1 && n0 ? (rs - n1 * (n1 + 1) / 2) / (n1 * n0) : NaN;
}
const logloss = (ps, ys) => -ys.reduce((a, y, i) => a + Math.log(Math.max(1e-6, y ? ps[i] : 1 - ps[i])), 0) / ys.length;

// โมเดลปัจจุบัน (อ่านจาก radar.js โดยตรง ให้เทียบกับสิ่งที่ใช้อยู่จริง)
const cur = r => Radar.outlook({ nearestKm: r.near, etaMin: null, feat: { c15: r.c15, c30: r.c30, c60: r.c60 } }).pct / 100;

(async () => {
  const records = await load();
  console.log(`records=${records.length}` + (records.length ? ` ช่วง ${new Date(Math.min(...records.map(r => r.t))).toISOString()} → ${new Date(Math.max(...records.map(r => r.t))).toISOString()}` : ''));
  const rows = dataset(records), pos = rows.filter(r => r.y).length;
  console.log(`เคสที่ตัดสินได้=${rows.length} · ฝนมาถึงจริง=${pos}  (ควรมี ≥ ${MIN_POS} เคสบวกจากหลายวัน/หลายสภาพอากาศก่อนเชื่อผล)`);
  if (pos < +arg('--gate', 10)) { console.log('ข้อมูลยังน้อยเกินไปที่จะฟิต — รอสะสมเพิ่ม'); return; }

  const splits = [[r => r.lo < 101.5, r => r.lo >= 101.5], [r => r.lo >= 101.5, r => r.lo < 101.5], [r => r.la >= 13, r => r.la < 13], [r => r.la < 13, r => r.la >= 13]];
  const A = [], C = [], LA = [], LC = [], oof = [];
  for (const [a, b] of splits) {
    const tr = rows.filter(a), te = rows.filter(b), ys = te.map(r => r.y);
    if (tr.filter(r => r.y).length < 5 || te.filter(r => r.y).length < 3) continue;
    const w = fit(tr), p = te.map(r => sig(dot(vec(r), w))), pc = te.map(cur);
    A.push(auc(p, ys)); C.push(auc(pc, ys)); LA.push(logloss(p, ys)); LC.push(logloss(pc, ys)); te.forEach((r, i) => oof.push([p[i], r.y]));
  }
  const m = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(3) : 'n/a';
  console.log(`\nทดสอบกับภูมิภาคที่ไม่เคยเห็นตอนฟิต (${A.length} การแบ่ง):`);
  console.log(`  โมเดลที่ใช้อยู่   AUC=${m(C)}  logloss=${m(LC)}`);
  console.log(`  โมเดลฟิตใหม่     AUC=${m(A)}  logloss=${m(LA)}`);
  console.log('\nCalibration ของโมเดลฟิตใหม่ (out-of-fold):');
  for (const [lo, hi] of [[0, .02], [.02, .05], [.05, .1], [.1, .2], [.2, .4], [.4, .7], [.7, 1.01]]) {
    const g = oof.filter(x => x[0] >= lo && x[0] < hi); if (!g.length) continue;
    console.log(`  ทำนาย ${(lo * 100).toFixed(0)}–${Math.min(100, hi * 100).toFixed(0)}%  n=${String(g.length).padStart(5)}  เกิดจริง ${(100 * g.reduce((s, x) => s + x[1], 0) / g.length).toFixed(0)}%`);
  }
  // พยากรณ์ Open-Meteo: วัดเอง + โมเดลรวม (ทดสอบข้ามภูมิภาคแบบเดียวกัน)
  const wf = rows.filter(r => r.fm != null);
  if (wf.length >= 50 && wf.filter(r => r.y).length >= +arg('--gate', 10)) {
    const FA = [], RA = [], BA = [];
    for (const [a, b] of splits) {
      const tr = wf.filter(a), te = wf.filter(b), ys = te.map(r => r.y);
      if (tr.filter(r => r.y).length < 5 || te.filter(r => r.y).length < 3) continue;
      FA.push(auc(te.map(r => r.fm + r.fs / 10), ys));
      USE_F = false; const w0 = fit(tr); RA.push(auc(te.map(r => sig(dot(vec(r), w0))), ys));
      USE_F = true; const w1 = fit(tr); BA.push(auc(te.map(r => sig(dot(vec(r), w1))), ys));
      USE_F = false;
    }
    console.log(`\nเทียบแหล่งข้อมูล (เคสที่มีพยากรณ์ ${wf.length}, ${FA.length} การแบ่ง):  AUC`);
    console.log(`  พยากรณ์ Open-Meteo อย่างเดียว  ${m(FA)}`);
    console.log(`  เรดาร์อย่างเดียว              ${m(RA)}`);
    console.log(`  เรดาร์ + พยากรณ์ (โมเดลรวม)   ${m(BA)}`);
  } else console.log('\n(ยังไม่มีข้อมูลพยากรณ์พอจะเทียบ — เริ่มเก็บคู่กับเรดาร์แล้ว รอสะสมเพิ่ม)');
  USE_F = false;
  const w = fit(rows).map(x => +x.toFixed(3));
  console.log(`\nW ที่ฟิตจากข้อมูลทั้งหมด: [${w.join(', ')}]`);
  const better = parseFloat(m(A)) > parseFloat(m(C)) + 0.005;
  console.log(pos < MIN_POS ? `⚠ เคสบวกยังไม่ถึง ${MIN_POS} — อย่าเพิ่งแทนค่า W ใน radar.js` :
    better ? '✓ ฟิตใหม่ดีกว่าอย่างมีนัย → พิจารณาแทนค่า W ใน radar.js แล้วรัน hindcast ซ้ำ' : '= ฟิตใหม่ไม่ดีกว่าชัดเจน → คงโมเดลเดิม');
})().catch(e => { console.error('ผิดพลาด:', e.message); process.exit(1); });
