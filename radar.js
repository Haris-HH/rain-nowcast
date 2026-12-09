/* เรดาร์ฝนจาก RainViewer (ฟรี ใส่เครดิตแล้ว) — ทำงานในเบราว์เซอร์
   1) ตรวจว่าเรดาร์เห็นฝน "ที่ตำแหน่งคุณ" ตอนนี้ไหม
   2) ประเมินทิศ/ความเร็วที่กลุ่มฝนเคลื่อน จากภาพ 2 เฟรมที่ห่างกัน ~30 นาที (block matching)
      แล้วคาดว่ากลุ่มฝนจะถึงตำแหน่งคุณเมื่อไหร่
   ข้อจำกัด: ไม่มีพยากรณ์เรดาร์ล่วงหน้าจากแหล่งนี้ — ETA เป็นการเลื่อนภาพตามความเร็วคงที่
   (ไม่รู้ว่ากลุ่มฝนจะโตหรือสลาย) · พิกเซลโปร่งใส = ไม่พบฝน แต่แยกจาก "นอกเขตเรดาร์" ไม่ได้ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Radar = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const API = 'https://api.rainviewer.com/public/weather-maps.json';
  const Z = 7, N = 2 ** Z, S = 256 * N;      // global pixel space ที่ zoom 7
  const WIN = 128;                           // หน้าต่างรอบตำแหน่ง 128×128 px (≈ ±78 กม. ที่เส้นศูนย์สูตร)
  const DS = 2, M = WIN / DS;                // ย่อ 2× สำหรับหาทิศทาง → 64×64 cells
  const FRAMES = 7;                          // ~1 ชั่วโมงย้อนหลังสำหรับภาพเคลื่อนไหว
  const BACK = 3;                            // เทียบกับเฟรมที่ย้อนไป 3 ขั้น (~30 นาที)

  const kmPerPx = lat => 40075 * Math.cos(lat * Math.PI / 180) / S;
  const toWorld = (lat, lon) => ({ x: (lon + 180) / 360 * S, y: (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * S });

  let _meta = { t: 0, v: null };
  async function meta() {
    if (_meta.v && Date.now() - _meta.t < 2 * 60e3) return _meta.v;
    const r = await fetch(API); if (!r.ok) throw new Error('radar index ' + r.status);
    _meta = { t: Date.now(), v: await r.json() }; return _meta.v;
  }

  const tiles = new Map();                   // path|x|y -> Promise<Uint8ClampedArray|null>
  function tile(host, path, tx, ty) {
    const k = path + '|' + tx + '|' + ty;
    if (!tiles.has(k)) {
      tiles.set(k, (async () => {
        if (tx < 0 || ty < 0 || tx >= N || ty >= N) return null;
        const r = await fetch(`${host}${path}/256/${Z}/${tx}/${ty}/0/0_0.png`, { mode: 'cors' });
        if (!r.ok) return null;
        const bm = await createImageBitmap(await r.blob());
        const c = new OffscreenCanvas(256, 256), g = c.getContext('2d', { willReadFrequently: true });
        g.drawImage(bm, 0, 0); return g.getImageData(0, 0, 256, 256).data;
      })().catch(() => null));
      if (tiles.size > 120) tiles.delete(tiles.keys().next().value);
    }
    return tiles.get(k);
  }

  // ตัดหน้าต่าง WIN×WIN (RGBA) รอบจุดศูนย์กลาง c จากกระเบื้อง 1–4 แผ่น
  async function windowOf(host, path, c) {
    const x0 = Math.round(c.x - WIN / 2), y0 = Math.round(c.y - WIN / 2), out = new Uint8ClampedArray(WIN * WIN * 4);
    const jobs = [];
    for (let ty = Math.floor(y0 / 256); ty <= Math.floor((y0 + WIN - 1) / 256); ty++)
      for (let tx = Math.floor(x0 / 256); tx <= Math.floor((x0 + WIN - 1) / 256); tx++)
        jobs.push(tile(host, path, tx, ty).then(d => ({ d, tx, ty })));
    for (const { d, tx, ty } of await Promise.all(jobs)) {
      if (!d) continue;
      for (let y = 0; y < WIN; y++) {
        const gy = y0 + y - ty * 256; if (gy < 0 || gy > 255) continue;
        for (let x = 0; x < WIN; x++) {
          const gx = x0 + x - tx * 256; if (gx < 0 || gx > 255) continue;
          const s = (gy * 256 + gx) * 4, o = (y * WIN + x) * 4;
          out[o] = d[s]; out[o + 1] = d[s + 1]; out[o + 2] = d[s + 2]; out[o + 3] = d[s + 3];
        }
      }
    }
    return out;
  }

  const echo = (d, i) => d[i * 4 + 3] > 0;
  function coarse(d) {                       // mask ย่อ 2×: cell = มีฝนอย่างน้อย 2 จาก 4 px
    const m = new Uint8Array(M * M);
    for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
      let n = 0;
      for (let dy = 0; dy < DS; dy++) for (let dx = 0; dx < DS; dx++) n += echo(d, (y * DS + dy) * WIN + x * DS + dx) ? 1 : 0;
      m[y * M + x] = n >= 2 ? 1 : 0;
    }
    return m;
  }

  // หาการเลื่อน (sx,sy) ที่ทำให้ mask เก่า E ซ้อนกับ mask ใหม่ L มากที่สุด (Jaccard)
  function match(E, L, maxShift) {
    let best = { score: 0, sx: 0, sy: 0 };
    for (let sy = -maxShift; sy <= maxShift; sy++) for (let sx = -maxShift; sx <= maxShift; sx++) {
      let inter = 0, uni = 0;
      for (let y = 0; y < M; y++) {
        const ey = y - sy;
        for (let x = 0; x < M; x++) {
          const ex = x - sx, e = (ey >= 0 && ey < M && ex >= 0 && ex < M) ? E[ey * M + ex] : 0, l = L[y * M + x];
          if (e & l) inter++; if (e | l) uni++;
        }
      }
      const sc = uni ? inter / uni : 0;
      if (sc > best.score + 1e-9) best = { score: sc, sx, sy };
    }
    return best;
  }

  const DIRS = ['เหนือ', 'ตะวันออกเฉียงเหนือ', 'ตะวันออก', 'ตะวันออกเฉียงใต้', 'ใต้', 'ตะวันตกเฉียงใต้', 'ตะวันตก', 'ตะวันตกเฉียงเหนือ'];
  const compass = deg => DIRS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];

  // opt (ใช้ทดสอบ/จูน): asOf = ย้อนไปวิเคราะห์ ณ เฟรมที่ n · back · minScore · pct · pass · maxShift
  async function analyse(lat, lon, opt = {}) {
    const m = await meta(), all = (m.radar && m.radar.past) || [];
    const past = opt.asOf != null ? all.slice(0, opt.asOf + 1) : all;
    const back = opt.back || BACK, minScore = opt.minScore ?? 0.3, pct = opt.pct ?? 0.1, pass = opt.pass ?? 2;
    if (past.length < back + 1) throw new Error('not enough radar frames');
    const c = toWorld(lat, lon), host = m.host;
    const use = past.slice(-Math.max(FRAMES, back + 1));
    const wins = await Promise.all(use.map(f => windowOf(host, f.path, c)));
    const frames = use.map((f, i) => ({ time: f.time * 1000, data: wins[i] }));
    const L = frames[frames.length - 1], Ef = frames[frames.length - 1 - back];
    const cx = WIN / 2, cy = WIN / 2, kpp = kmPerPx(lat);

    // ฝนที่ตำแหน่งคุณตอนนี้ (รัศมี ~3 px ≈ 3.6 กม.)
    let near = 0, heavy = false, nearestKm = Infinity;
    for (let y = 0; y < WIN; y++) for (let x = 0; x < WIN; x++) {
      const i = y * WIN + x; if (!echo(L.data, i)) continue;
      const d = Math.hypot(x - cx, y - cy);
      if (d < nearestKm / kpp) nearestKm = d * kpp;
      if (d <= 3) { near++; const r = L.data[i * 4], g = L.data[i * 4 + 1], b = L.data[i * 4 + 2]; if ((r > 200 && b > 200 && g < 200) || (r > 200 && g < 120)) heavy = true; }
    }
    const rainingNow = near >= 3;
    if (opt.onlyNow) return { rainingNow, frameTime: L.time, nearestKm: isFinite(nearestKm) ? nearestKm : null };

    // ทิศ/ความเร็ว + ETA
    const mL = coarse(L.data), mE = coarse(Ef.data);
    const nL = mL.reduce((a, b) => a + b, 0), nE = mE.reduce((a, b) => a + b, 0);
    const dtMin = (L.time - Ef.time) / 60e3;
    const out = { frameTime: L.time, frames, win: WIN, kmPerPx: kpp, rainingNow, heavy, nearestKm: isFinite(nearestKm) ? nearestKm : null,
      echoCells: nL, motion: null, etaAt: null, etaMin: null };
    if (nL >= 15 && nE >= 15 && dtMin > 0) {
      const best = match(mE, mL, opt.maxShift || 14), moving = best.sx !== 0 || best.sy !== 0;
      const kmCell = kpp * DS, speed = Math.hypot(best.sx, best.sy) * kmCell / dtMin * 60;   // กม./ชม.
      out.match = +best.score.toFixed(2);
      if (best.score >= minScore) {
        const heading = Math.atan2(best.sx, -best.sy) * 180 / Math.PI;            // ทิศที่เคลื่อนไป (องศาจากเหนือ)
        out.motion = { speedKmh: Math.round(speed), toDeg: Math.round((heading + 360) % 360), from: compass(heading + 180), confidence: best.score };
        if (moving && !rainingNow) {
          const vx = best.sx / dtMin, vy = best.sy / dtMin, v2 = vx * vx + vy * vy, ccx = M / 2, ccy = M / 2;
          const taus = [];
          for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
            if (!mL[y * M + x]) continue;
            const dx = ccx - x, dy = ccy - y, tau = (dx * vx + dy * vy) / v2;
            if (tau <= 0 || tau > 120) continue;
            if (Math.hypot(dx - tau * vx, dy - tau * vy) <= pass) taus.push(tau);   // ผ่านเข้าใกล้จุดศูนย์กลาง ≤ ~5 กม.
          }
          if (taus.length >= 6) { taus.sort((a, b) => a - b); const t = taus[Math.floor(taus.length * pct)]; out.etaMin = Math.max(0, Math.round(t)); out.etaAt = L.time + t * 60e3; }
        }
      }
    }
    return out;
  }

  // ---- วาด "จอเรดาร์" บน canvas: เฟรมเคลื่อนไหว + วงระยะ + ตำแหน่งผู้ใช้ ----
  function drawFrame(canvas, res, idx, sweep) {
    const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, sc = W / res.win;
    g.clearRect(0, 0, W, H);
    g.fillStyle = '#071329'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(94,225,255,.18)'; g.lineWidth = 1;
    for (const km of [25, 50, 75]) { g.beginPath(); g.arc(W / 2, H / 2, km / res.kmPerPx * sc, 0, 7); g.stroke(); }
    g.beginPath(); g.moveTo(W / 2, 0); g.lineTo(W / 2, H); g.moveTo(0, H / 2); g.lineTo(W, H / 2); g.stroke();
    const f = res.frames[idx], tmp = canvas._tmp || (canvas._tmp = document.createElement('canvas'));
    tmp.width = tmp.height = res.win;
    tmp.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(f.data), res.win, res.win), 0, 0);
    g.imageSmoothingEnabled = true; g.globalAlpha = .92; g.drawImage(tmp, 0, 0, W, H); g.globalAlpha = 1;
    if (sweep != null) {
      const grd = g.createConicGradient ? g.createConicGradient(sweep, W / 2, H / 2) : null;
      if (grd) { grd.addColorStop(0, 'rgba(94,225,255,.22)'); grd.addColorStop(.12, 'rgba(94,225,255,0)'); grd.addColorStop(1, 'rgba(94,225,255,0)'); g.fillStyle = grd; g.fillRect(0, 0, W, H); }
    }
    g.fillStyle = '#5EE1FF'; g.beginPath(); g.arc(W / 2, H / 2, 4, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(W / 2, H / 2, 7, 0, 7); g.stroke();
    const mins = Math.round((res.frames[res.frames.length - 1].time - f.time) / 60e3);
    g.fillStyle = 'rgba(244,248,255,.85)'; g.font = `${Math.round(W / 22)}px system-ui, sans-serif`; g.textBaseline = 'top';
    g.fillText(mins === 0 ? 'ล่าสุด' : `-${mins} น.`, 8, 8);
  }

  /* โอกาสที่ฝนจะเข้าเหนือตำแหน่งภายใน 40 นาที — ปรับเทียบจาก hindcast (ดู hindcast.html)
     ตัวอย่าง: เรดาร์จริงไทย 2 ชม. 1,316 เคส / 63 เคสที่ฝนมาถึง ณ 2026-12-09 → ช่วงเวลาเดียว ตัวเลขอาจเปลี่ยนตามฤดู/สภาพอากาศ
     เส้นทางเดาจากการเคลื่อนที่ (มี ETA): 8/11 = 73% (CI 43–90%) · ฝนใกล้ ≤16 กม.: 48/333 ≈ 14% · 16–30 กม.: ~2–4% · >30 กม.: ~1–2% */
  const CALIB = { eta: 0.7, near: 0.14, mid: 0.03, far: 0.01 };
  function outlook(r) {
    if (!r || r.rainingNow) return null;
    let p, why;
    if (r.etaMin != null && r.etaMin <= 40) { p = CALIB.eta; why = 'กลุ่มฝนกำลังเคลื่อนเข้ามาทางคุณ'; }
    else if (r.nearestKm != null && r.nearestKm <= 16) { p = CALIB.near; why = 'มีฝนอยู่ใกล้ ๆ แต่ยังไม่ชัดว่าจะมาทางคุณ'; }
    else if (r.nearestKm != null && r.nearestKm <= 30) { p = CALIB.mid; why = 'ฝนอยู่ห่างพอสมควร'; }
    else { p = CALIB.far; why = r.nearestKm == null ? 'ไม่พบฝนในรัศมีที่เรดาร์เห็น' : 'ฝนอยู่ไกล'; }
    return { pct: Math.round(p * 100), level: p >= .5 ? 'high' : p >= .1 ? 'mid' : 'low', why };
  }

  return { analyse, drawFrame, compass, kmPerPx, outlook, _t: { match, coarse, M, WIN } };
});
