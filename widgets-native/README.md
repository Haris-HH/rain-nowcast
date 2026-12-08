# Widget เนทีฟ (iOS / Android)

PWA สร้าง widget บนหน้าจอหลักของ iOS/Android ไม่ได้ จึงต้องมีแอปเนทีฟ "บาง ๆ" ที่มี widget
ทั้งสองแบบดึงข้อมูลจาก endpoint เดียวกัน: `GET /api/widget?lat=..&lon=..` (ดู `serve.js` / `core.js`)

> สถานะ: **ยังไม่ได้ build/ทดสอบ** (ไม่มี Xcode / Android Studio) — เป็นซอร์สตั้งต้น คาดว่าต้องปรับเล็กน้อยตามเวอร์ชัน SDK

## ก่อนเริ่ม
1. Deploy `serve.js` ขึ้นโดเมน **https** (widget เรียก `/api/widget`)
2. แก้ `BASE_URL` ใน `Config` ของทั้งสองแพลตฟอร์ม

## Android
1. สร้างโปรเจกต์ Android Studio (package `th.rainnow`, minSdk 24)
2. คัดลอกไฟล์ใน `android/app/src/main` ไปไว้ตำแหน่งเดียวกัน
3. ใส่ `MANIFEST-SNIPPET.xml` ลงใน `AndroidManifest.xml` + สิทธิ์ INTERNET + string `widget_desc`
4. Run → กดค้างหน้าจอหลัก → Widgets → เลือก "ฝนจะตกอีกกี่นาที"
- ตัวนับถอยหลังใช้ `Chronometer` ของระบบ เดินเองทุกวินาทีโดยไม่เปลืองแบตฯ ข้อมูลรีเฟรชทุก ~30 นาที (ขีดจำกัดของ Android) หรือแตะปุ่มรีเฟรช
- ให้ตามตำแหน่งผู้ใช้: แอปหลักเขียน `lat`/`lon` (Float) ลง SharedPreferences ชื่อ `rainnow`

## iOS
1. Xcode → File → New → Target → Widget Extension (ชื่อ RainWidget, ไม่ต้องติ๊ก Live Activity/Configuration Intent)
2. แทนที่ไฟล์ Swift ที่สร้างให้ด้วย `ios/RainWidget/RainWidget.swift`
3. เปิด App Groups ทั้งแอปหลักและ widget (`group.th.rainnow`) ถ้าต้องการให้ตามตำแหน่งผู้ใช้
4. Run → กดค้างหน้าจอหลัก → + → ค้นหา "ฝนจะตก"
- ตัวนับถอยหลังใช้ `Text(date, style: .timer)` เดินเองบนหน้าจอ รองรับ Lock Screen (accessoryRectangular)
- iOS เป็นผู้กำหนดความถี่รีเฟรชจริง (ขอไว้ทุก 15 นาที) ต้องมี Apple Developer account ถ้าจะลงเครื่องจริงนานเกิน 7 วัน

## Windows 11 / Edge
Widget ของ PWA อยู่ใน `manifest.webmanifest` (`widgets`) + `widgets/rain-template.json` + handler ใน `sw.js`
ติดตั้งเว็บแอปผ่าน Edge แล้วเปิดแผง Widgets → เพิ่ม
