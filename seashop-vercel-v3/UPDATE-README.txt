Seashop v3.3.0 — Fast exporter / trait rarity + rainbow

แตก ZIP แล้วนำไฟล์ข้างในไปทับโฟลเดอร์ seashop-vercel-v3 เดิม
ห้ามทำโฟลเดอร์ seashop-vercel-v3 ซ้อนกัน และไม่เปลี่ยน Vercel Root Directory
Commit + Push ผ่าน GitHub Desktop จากนั้นตรวจหน้าเว็บว่าขึ้น v3.3.0

ส่วนที่แก้
- สี trait ตาม Data.Traits; Rare ฟ้า, Epic ม่วง, Legendary ทอง, Mythic rainbow
- Superior / Range / Nimble ระดับ III เป็น Epic พร้อมเลขระดับบน badge
- ส่ง trait, tier และ rarity จริงผ่าน Tracker/API รองรับข้อมูลสตริงรุ่นเก่าด้วย
- ทีมที่ใส่ใช้ equipped_units UUID ตรงกับ owned_units และส่ง ID ของยูนิต
- ส่ง rarity ของยูนิตให้กรอบการ์ดใช้สีตรงกับข้อมูลเกม
- เพิ่มเลขเวอร์ชันด้านบนและท้ายหน้า พร้อมเปลี่ยน cache query ของ JS/CSS
- tools/artwork เป็น exporter v3.3.0 แบบ 4 workers, dedup, resume และตรวจโหลดครบ

หลังอัปเว็บ ต้องรัน seashop-tracker.lua รุ่นใหม่นี้ด้วยจึงจะมีข้อมูล tier จริง
ใส่ BaseUrl และ TrackerKey เดิมของคุณในสคริปต์ฝั่งเครื่อง ไม่อัปโหลดคีย์จริงลง GitHub
Environment Variables ใช้ชุดเดิม ไม่มีตัวใหม่
รายละเอียดการส่งออกรูป: tools/artwork/README-TH.txt

การตรวจ: ผ่าน syntax และทดสอบจำลอง Scheduler/Tracker/API/DOM
ยังไม่ทดสอบ exporter ใน Roblox/executor จริง และยังไม่ deploy production ให้
