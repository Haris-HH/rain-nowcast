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

## 2) เปิดใช้ Push (ไม่ทำก็ได้ แอปจะแจ้งเตือนได้เฉพาะตอนเปิดไว้)
1. สร้างคีย์ใหม่ (อย่าใช้ `vapid.json` ในเครื่อง และห้าม commit):
   ```powershell
   node -e "console.log(require('web-push').generateVAPIDKeys())"
   ```
2. Vercel → Project → Storage / Marketplace → เพิ่ม **Upstash Redis** (ตัวแปร `UPSTASH_REDIS_REST_*` หรือ `KV_REST_API_*` จะถูกตั้งให้เอง)
3. Project → Settings → Environment Variables:

   | ชื่อ | ค่า |
   |---|---|
   | `VAPID_PUBLIC_KEY` | publicKey จากข้อ 1 |
   | `VAPID_PRIVATE_KEY` | privateKey จากข้อ 1 (ความลับ) |
   | `VAPID_SUBJECT` | `mailto:อีเมลของคุณ` |
   | `CRON_SECRET` | สตริงสุ่มยาว ๆ |
4. Redeploy: `npx vercel --prod`

## 3) ตั้งตัวเรียก cron (จำเป็นสำหรับ Push)
เรียก `GET https://<โดเมน>/api/cron` ทุก **5 นาที** พร้อม header `Authorization: Bearer <CRON_SECRET>`
- แพลน **Hobby ของ Vercel รัน cron ได้วันละครั้งเท่านั้น** จึงไม่พอสำหรับเตือนฝน → ใช้ตัวเรียกภายนอกฟรี เช่น cron-job.org
- แพลน Pro: เพิ่มใน `vercel.json` → `"crons": [{ "path": "/api/cron", "schedule": "*/5 * * * *" }]` (Vercel ส่ง `CRON_SECRET` ให้เอง)

ตรวจว่าใช้ได้: `/api/cron` ไม่มี header → 401 · มี header ถูกต้อง → `{"subs":N,"sent":N,"removed":N}`

## 4) widget เนทีฟ
แก้ `BASE_URL` ใน `widgets-native/` เป็นโดเมน Vercel — ดู `widgets-native/README.md`
