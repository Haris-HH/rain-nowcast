// สร้างค่าลับสำหรับ Push แล้วเขียนลงไฟล์ .env.push (อยู่ใน .gitignore — ห้าม commit)
//   node scripts/gen-vapid.js
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const webpush = require('web-push');
const out = path.join(__dirname, '..', '.env.push');
if (fs.existsSync(out) && !process.argv.includes('--force')) {
  console.log('มี .env.push อยู่แล้ว (ไม่เขียนทับ). ใช้ --force ถ้าต้องการสร้างใหม่ — คีย์ใหม่จะทำให้ผู้ใช้เดิมต้องสมัครแจ้งเตือนใหม่');
  process.exit(0);
}
const k = webpush.generateVAPIDKeys();
fs.writeFileSync(out, [
  `VAPID_PUBLIC_KEY=${k.publicKey}`,
  `VAPID_PRIVATE_KEY=${k.privateKey}`,
  `VAPID_SUBJECT=https://rain-nowcast.vercel.app`,
  `CRON_SECRET=${crypto.randomBytes(24).toString('hex')}`, ''
].join('\n'), { mode: 0o600 });
console.log('สร้าง .env.push แล้ว (ค่าลับ ห้ามส่งให้ใคร/ห้าม commit)');
console.log("1) VAPID_SUBJECT ตั้งเป็น URL เว็บไว้แล้ว (ไม่ต้องใช้อีเมล) แก้ได้ถ้าโดเมนต่างจากนี้");
console.log('2) นำค่าทั้ง 4 ไปใส่ที่ Vercel → Settings → Environment Variables');
console.log('3) ใส่ CRON_SECRET ตัวเดียวกันที่ GitHub → Settings → Secrets → Actions (พร้อม APP_URL)');
