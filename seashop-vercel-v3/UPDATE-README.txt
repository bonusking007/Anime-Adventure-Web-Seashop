อัปเดตเว็บ Seashop (หน้ารายละเอียดผู้เล่นใหม่ + โหมดตัวอย่าง + แท็บ Unit ทั้งหมด)

วิธีอัปเดต
1. แตก seashop-vercel-v3.zip แล้วอัปไฟล์ข้างในทับโฟลเดอร์ seashop-vercel-v3 เดิมใน GitHub
   (ห้ามเปลี่ยนชื่อโฟลเดอร์ ห้ามทำโฟลเดอร์ซ้อน) Root Directory ใน Vercel ยังเป็น seashop-vercel-v3
2. ไม่ต้องเพิ่ม Environment Variables ใหม่ (UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN, TRACKER_API_KEY เดิม)
3. หลัง Deploy ให้ตรวจว่า Deployment ที่รันอยู่เป็น commit ที่มีโฟลเดอร์ seashop-vercel-v3

ไฟล์ที่เปลี่ยน
- api/player.js  รับ units, readStatus แยก "อ่านไม่ได้ / ยังไม่โหลด / ว่างจริง"
                 และไม่ให้ [] จากการอ่านล้มเหลวเขียนทับข้อมูลเดิม (ต้องมี readStatus.inventory = "empty" ถึงจะยอมรับว่าว่างจริง)
- api/image.js   เพิ่ม kind=avatarfull (รูปเต็มตัว 2D)
- public/index.html, public/assets/app.js, public/assets/styles.css  หน้ารายละเอียดใหม่
- seashop-tracker.lua  ส่ง readStatus ตามที่อ่านได้จริง (ใส่ TrackerKey ของคุณเองเหมือนเดิม และเก็บไฟล์ที่ใส่คีย์ไว้นอก repo)

โหมดตัวอย่าง
- เปิดที่ https://animeadventurewebseashop.vercel.app/#preview หรือกดปุ่ม "ดูตัวอย่างหน้ารายละเอียด" ตอนยังไม่มีบัญชี
- เป็นข้อมูลสมมุติทั้งหมด มีแถบเตือนสีเหลืองตลอด ไม่นับในจำนวนผู้ใช้ และไม่ถูกส่งหรือเก็บใน Redis

แท็บ Unit ทั้งหมด
- รองรับข้อมูล units = [{name, level, id?, traits?}] โดยตัวซ้ำเป็นคนละแถว
- Tracker ยังไม่ส่ง units เพราะยังไม่ทราบ field จริงของ collection ในเกม
  ต้องรัน Seashop_Inventory_Check.lua แล้วส่ง owned_paths.json/.txt กลับมาก่อน
