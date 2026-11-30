SEASHOP v3.5.0

แก้ Helper แจ้ง Run Lua first ทั้งที่รันแล้ว
- ปิดหน้าต่าง Helper เก่า แล้วเปิด Run_Capture.cmd จากชุดใหม่นี้ (หัวหน้าต่าง v3.5.0)
- เลือกได้ทั้ง workspace ของ executor, Seashop_Targeted_Paths หรือ PNG_Checked
- เปิด Helper และ Start watcher รอก่อน Lua ได้; ไม่มีการบังคับให้มีโฟลเดอร์ส่งออกอยู่ก่อน
- ถ้า Lua ส่งงานค้างไว้แล้ว เริ่ม watcher จะรับงานนั้นต่อ ไม่ข้าม token แรก
- ยังต้องเลือกโฟลเดอร์ที่ executor เขียนไฟล์จริง; Folder ใน Downloads ที่เก็บตัวโปรแกรมไม่ใช่ workspace ของ executor

สีการ์ด/สถานะบนเว็บ
- Rare ฟ้า / Epic ม่วง / Legendary ทอง / Mythic Rainbow / Secret แดง / Exclusive ชมพู
- ครอบคลุมยูนิต ไอเทม และรางวัล พร้อมป้าย Limited และ Shiny ตามข้อมูลที่อ่านได้จริง
- มีข้อมูลความแรร์สำรองจาก game dump; รายการที่ไม่มีข้อมูลใช้สีกลาง ไม่เดาความแรร์
- Tracker/API ส่งและเก็บ rarity/limited; ข้อมูลสดมีลำดับเหนือข้อมูลสำรอง
- แก้สีอย่างเดียวไม่ต้อง Export รูปใหม่
- Tracker ใหม่อยู่ seashop-tracker.lua: ใช้ BaseUrl และ TrackerKey เดิมของคุณ

วิธีอัปเดต: แทนไฟล์โปรเจกต์เดิมแล้วอัปโหลดตามเดิม
Vercel Root Directory: seashop-vercel-v3
ยังไม่ได้ deploy เว็บจริงจากที่นี่

ตรวจแล้ว: ขั้นตอนเลือกโฟลเดอร์/Start/Stop/งานค้าง/จับภาพจำลอง, การนำเข้า metadata, Lua syntax และ API, และสี/ป้ายในเบราว์เซอร์
ยังไม่ได้ทดสอบ Helper บน Windows ของคุณหรือการเรนเดอร์ใน Roblox จริง
รายการ Missing ของรูปยังเป็นอีกปัญหาหนึ่ง ไม่ได้หายไปจากการแก้สีและตัวเลือกโฟลเดอร์
