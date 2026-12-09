# Deploy ขึ้น Vercel

โครงสร้างบน Vercel: ไฟล์ static (PWA) + ฟังก์ชันใน `api/` · `serve.js` ใช้เฉพาะรันเอง (ไม่ถูกอัปโหลด)

| ส่วน | ต้องตั้งค่า? |
|---|---|
| หน้าเว็บ PWA, `/api/widget` | ไม่ต้อง — ใช้ได้ทันที |
| Push (ฝน/ภัยพิบัติ แม้ปิดแอป) | ต้องมี VAPID keys + Upstash Redis + ตัวเรียก cron |

## 1) Deploy (ทำเอง เพราะต้องล็อกอิน)
```powershell
cd D:\Haris\project\weather
npx vercel login
npx vercel          # ครั้งแรก: ตอบคำถามตั้งค่าโปรเจกต์ (framework = Other)
npx vercel --prod
```

## 2) เปิดใช้ Push ให้ได้รับแจ้งเตือนแม้ปิดแอป (ทำครั้งเดียว)
ภาพรวม: เครื่องผู้ใช้สมัครรับ Push → เก็บใน Upstash → GitHub Actions เรียก `/api/cron` ทุก 5 นาที → เซิร์ฟเวอร์ตรวจฝน/ภัยพิบัติแล้วส่ง Push เข้าเครื่อง (เครื่องรับได้แม้ปิดแอปและปิดเบราว์เซอร์)

1. **สร้างค่าลับ**
   ```powershell
   node scripts/gen-vapid.js
   ```
   ได้ไฟล์ `.env.push` (อยู่ใน .gitignore) `VAPID_SUBJECT` ตั้งเป็น URL เว็บไว้แล้ว (เป็นช่องติดต่อสำหรับผู้ให้บริการ Push ไม่ใช่อีเมลแจ้งเตือน ไม่ต้องใช้อีเมล) แก้เฉพาะเมื่อโดเมนต่างจากนี้
2. **Upstash Redis**: Vercel → Project → Storage / Marketplace → เพิ่ม Upstash Redis (ตัวแปร `UPSTASH_REDIS_REST_*` หรือ `KV_REST_API_*` ถูกตั้งให้เอง)
3. **Vercel env**: Project → Settings → Environment Variables → ใส่ 4 ค่าจาก `.env.push` (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET`) ให้ครบทุก environment แล้ว Redeploy
4. **GitHub Secrets**: repo → Settings → Secrets and variables → Actions → New repository secret
   - `APP_URL` = `https://rain-nowcast.vercel.app` (ไม่มี / ท้าย)
   - `CRON_SECRET` = ค่าเดียวกับในข้อ 3
5. repo → Actions → **push-cron** → Run workflow เพื่อลองครั้งแรก ต้องผ่าน (สีเขียว)

ตรวจว่าพร้อม: `https://<โดเมน>/api/vapid` ต้องได้ `{"key":"..."}` (ไม่ใช่ 503)

ข้อจำกัดของ GitHub Actions cron: ขั้นต่ำ 5 นาที และอาจช้าได้ 5–15 นาทีช่วงคนใช้เยอะ จึงตั้งให้แจ้งล่วงหน้า ~20 นาที · repo ที่ไม่มีการอัปเดต 60 วันจะถูกปิด schedule อัตโนมัติ (กด enable ใหม่ได้) · ถ้าต้องการความแม่นกว่านี้ ใช้ Vercel Pro (`crons` ใน vercel.json) หรือ cron-job.org เรียก `/api/cron` พร้อม header `Authorization: Bearer <CRON_SECRET>`

## 3) เปิดแจ้งเตือนบนอุปกรณ์
- **iPhone (iOS 16.4+)**: เปิดเว็บใน Safari → ปุ่มแชร์ → **เพิ่มไปยังหน้าจอโฮม** → เปิดจากไอคอนบนหน้าจอโฮม → กด **แจ้งเตือนก่อนฝนตก** → อนุญาต (Push บน iPhone ทำงานได้เฉพาะแบบนี้ ไม่ทำงานในแท็บเบราว์เซอร์)
- **Android / คอมพิวเตอร์**: เปิดเว็บใน Chrome/Edge → กดปุ่มแจ้งเตือน → อนุญาต
- กด **ทดสอบแจ้งเตือน** (ขึ้นเมื่อเปิดสำเร็จ) แล้วล็อกหน้าจอ/ปิดแอป ควรเห็นการแจ้งเตือนภายในไม่กี่วินาที
- ถ้าเซิร์ฟเวอร์ยังตั้งค่าไม่เสร็จ ปุ่มจะบอกว่า "แจ้งเตือนได้เฉพาะตอนเปิดแอปไว้" แทนที่จะแสดงว่าเปิดใช้งานสำเร็จ

## 4) widget เนทีฟ
แก้ `BASE_URL` ใน `widgets-native/` เป็นโดเมน Vercel — ดู `widgets-native/README.md`

## เก็บข้อมูลเพื่อปรับโมเดลเรดาร์ให้แม่นขึ้น (อัตโนมัติ)
ทุกครั้งที่ cron รัน ระบบจะเก็บ "ค่าที่เรดาร์ทำนาย" ใน 25 เมืองทั่วไทย (เฉพาะเมื่อมีเฟรมเรดาร์ใหม่ ~ทุก 10 นาที) ลง Upstash (`radarlog`, เก็บ ~30 วัน ≈ 9 MB, ~1,000 คำสั่ง/วัน) ไม่ต้องตั้งค่าเพิ่ม

เมื่อสะสมไปหลายสัปดาห์ (โดยเฉพาะช่วงฝนตกหนัก) ให้รัน:
```
node scripts/refit.js
```
สคริปต์จะดึง log (ใช้ `CRON_SECRET` จาก `.env.push`), ติดป้าย "ฝนมาถึงจริงไหมใน 40 นาที" จากเฟรมถัดไป, เทียบโมเดลที่ใช้อยู่กับโมเดลฟิตใหม่บนภูมิภาคที่ไม่เคยเห็น และบอกว่าควรแทนค่า `W` ใน `radar.js` หรือไม่ (ต้องมีเคสที่ฝนมาถึงจริง ≥150 จากหลายสภาพอากาศ) — ไม่แก้ไฟล์ให้เอง
