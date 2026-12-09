# Widget เนทีฟ (iOS / Android)

PWA สร้าง widget บนหน้าจอหลักของ iOS/Android ไม่ได้ จึงต้องมีแอปเนทีฟ "บาง ๆ" ที่มี widget
ทั้งสองแบบดึงข้อมูลจาก endpoint เดียวกัน: `GET /api/widget?lat=..&lon=..` (ดู `serve.js` / `core.js`)

> สถานะ: **ยังไม่ได้ build/ทดสอบ** (ไม่มี Xcode / Android Studio) — เป็นซอร์สตั้งต้น คาดว่าต้องปรับเล็กน้อยตามเวอร์ชัน SDK

## ก่อนเริ่ม
1. Deploy `serve.js` ขึ้นโดเมน **https** (widget เรียก `/api/widget`)
2. แก้ `BASE_URL` ใน `Config` ของทั้งสองแพลตฟอร์ม

## Android — build APK บน GitHub (ไม่ต้องใช้ Android Studio)
โปรเจกต์ Gradle เต็มอยู่ใน `android/` (ไม่มี dependency เพิ่ม ใช้ Android SDK ล้วน)

1. push repo ขึ้น GitHub → แท็บ **Actions** → **build-android** → **Run workflow** (รอราว 3–6 นาที)
2. ได้ไฟล์ **rain-widget-apk** (zip) ที่ด้านล่างของหน้า run → ดาวน์โหลด → แตก zip ได้ `app-debug.apk`
3. ส่งไฟล์เข้ามือถือ (เช่น Google Drive / สายต่อ) → เปิดไฟล์ → อนุญาต "ติดตั้งแอปจากแหล่งที่ไม่รู้จัก" → ติดตั้ง
   (Play Protect อาจเตือนว่าเป็นแอปที่ไม่รู้จัก เพราะเป็น debug build ที่เซ็นด้วยคีย์ debug — เป็นแอปของคุณเอง)
4. เปิดแอป "ฝนจะตกอีกกี่นาที" → กด **ใช้ตำแหน่งของฉัน** (ไม่ให้ก็ได้ จะใช้กรุงเทพฯ)
5. กดค้างหน้าจอหลัก → **Widgets** → ฝนจะตกอีกกี่นาที → วาง

- ตัวนับถอยหลังใช้ `Chronometer` ของระบบ เดินเองทุกวินาทีโดยไม่เปลืองแบต ข้อมูลรีเฟรชทุก ~30 นาที (ขีดจำกัดของ Android) หรือกดปุ่มรีเฟรชบน widget
- ตำแหน่งอ่านจาก SharedPreferences `rainnow` (`lat`/`lon`) ซึ่งหน้าแอปเขียนให้ ใช้ตำแหน่งล่าสุดที่ระบบรู้ ไม่ใช้ GPS ต่อเนื่อง
- ถ้าอยาก build เองด้วย Android Studio: เปิดโฟลเดอร์ `android/` แล้ว Run ได้เลย
- สถานะ: **ยังไม่ผ่านการ build/ทดสอบจริง** ถ้า workflow แดง ส่ง log ท้ายสุดมาแก้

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
