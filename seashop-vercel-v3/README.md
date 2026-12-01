# Current version: Seashop v3.6.1

Imported artwork, consistent icon sizing, portrait framing and team-only traits: see UPDATE-README.txt.
This release preserves the supplied PNG_Checked(2).rar artwork. Additional missing skin portraits require a one-time capture from Inventory > Skins; see UPDATE-README.txt.
Keep your existing BaseUrl and TrackerKey when updating seashop-tracker.lua.

# Seashop Anime Adventures Tracker v3

หน้าเว็บใช้เลย์เอาต์จาก Seashop Steal an Egg โดยเปลี่ยนการ์ดและหน้ารายละเอียดให้แสดงข้อมูล Anime Adventures

อัปเดตโปรเจกต์ Vercel เดิมโดยนำไฟล์ใน ZIP ไปทับในโฟลเดอร์ seashop-vercel-v3 บน GitHub รวม public/assets, public/index.html และ api/player.js ตั้ง Root Directory เป็น seashop-vercel-v3 และใช้ Environment Variables เดิมใน Production

รัน seashop-tracker.lua ในบัญชีที่จะติดตาม ตั้ง BaseUrl ให้ตรงโดเมน Vercel และ TrackerKey ให้ตรงกับ TRACKER_API_KEY เวอร์ชันก่อนยังส่งเพชร ทอง และเวฟได้ เวอร์ชันนี้ส่งรายการไอเทมเพิ่มเมื่ออ่านรายการที่แสดงในหน้าผลรอบได้ เก็บไฟล์ที่กรอกคีย์จริงไว้นอก repo

เปิด Dashboard ได้โดยตรงโดยไม่ต้องกรอก View Key ข้อมูลที่ tracker ส่งจะเปิดให้ผู้เข้าชมเว็บเห็น ส่วน tracker ยังใช้ TRACKER_API_KEY สำหรับส่งข้อมูล

Tracker ขอรายการกระเป๋าของบัญชีที่รันจากข้อมูล session ในเกมอัตโนมัติเมื่อเปิด Auto Track และอัปเดตทุก 45 วินาที หากรูปแบบข้อมูลเกมไม่รองรับ Tracker จะอ่านหน้า Items เมื่อมีการเปิดตามปกติ หน้าเว็บจะเก็บรายการล่าสุดที่ได้รับไว้ แท็บรางวัลรอบล่าสุดอ่านจากหน้าผลจบรอบแยกกัน บัญชีจะค้างในรายการสูงสุด 7 วันหลังการส่งล่าสุด และขึ้นสถานะออฟไลน์เมื่อขาดอัปเดต 60 วินาที
