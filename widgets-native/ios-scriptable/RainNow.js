// Widget iOS ผ่านแอป Scriptable (ฟรี, ไม่ต้องใช้ Mac/Xcode)
// วิธีใช้: เปิด Scriptable → + → วางสคริปต์นี้ → ตั้งชื่อ "RainNow"
//         แล้วเพิ่ม widget Scriptable ที่หน้าจอหลัก → Edit Widget → Script = RainNow
const BASE = "https://rain-nowcast.vercel.app";   // เปลี่ยนถ้าใช้โดเมนอื่น
const FALLBACK = { lat: 13.756, lon: 100.502 };   // ใช้เมื่อหาตำแหน่งไม่ได้ (กรุงเทพฯ)

const SEV = ["#3DDC97", "#FFC857", "#FF8A3D", "#FF4D6D"];
let d = null;
try {
  let p = FALLBACK;
  try { const l = await Location.current(); p = { lat: l.latitude, lon: l.longitude }; } catch (e) {}
  d = await new Request(`${BASE}/api/widget?lat=${p.lat.toFixed(3)}&lon=${p.lon.toFixed(3)}`).loadJSON();
} catch (e) {}

const w = new ListWidget();
w.backgroundColor = new Color("#0B1B3F");
w.setPadding(14, 14, 12, 14);
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
w.url = BASE;

const add = (text, size, color, weight) => {
  const t = w.addText(text);
  t.font = weight ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = new Color(color); t.lineLimit = 2; return t;
};

if (!d || d.error) {
  add("ไม่มีข้อมูล", 16, "#F4F8FF", true);
  add("แตะเพื่อเปิดแอป", 12, "#8FA0C4");
} else {
  add(d.headline, 17, "#F4F8FF", true);
  if (d.eventAt) {                                   // นับถอยหลังสด ๆ ไม่ต้องรอรีเฟรช
    const t = w.addDate(new Date(d.eventAt));
    t.applyTimerStyle();
    t.font = Font.lightSystemFont(34);
    t.textColor = new Color("#5EE1FF");
  }
  add(d.sub, 12, "#8FA0C4");
  w.addSpacer();
  if (d.alert) add(d.alert, 11, SEV[Math.max(1, Math.min(3, d.alertSev))]);
  const row = w.addStack(); row.centerAlignContent();
  const a = row.addText(`${d.temp}° ${d.cond}`); a.font = Font.systemFont(13); a.textColor = new Color("#F4F8FF");
  row.addSpacer();
  const b = row.addText(`PM2.5 ${d.pm25 ?? "-"}`); b.font = Font.systemFont(13); b.textColor = new Color(SEV[d.pmSev || 0]);
}

if (config.runsInWidget) Script.setWidget(w); else await w.presentSmall();
Script.complete();
