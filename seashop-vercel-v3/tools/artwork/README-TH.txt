SEASHOP v3.3.0 — ส่งออกแบบ Fast + ทำต่อจากภาพที่ตรวจผ่านแล้ว

เริ่มใช้งาน
1. Stop/Close สคริปต์เก่า และปิด helper เก่า
2. รัน Seashop_PNG_Export.lua ชุดนี้ใน executor แล้วรอ Scan จบ
3. เปิด Run_Capture.cmd เลือก workspace ของ executor แล้ว Start watcher
4. กลับเข้า Roblox กด Save All Fast เปิดกรอบภาพให้เห็นครบทั้งสี่มุม
5. เสร็จแล้วกลับ helper กด Apply saved PNGs to website
6. เลือกโฟลเดอร์ seashop-vercel-v3 ที่มี public/assets/game-images.js
7. Commit และ Push เว็บตามเดิม Root Directory ยังคง seashop-vercel-v3

ส่วนที่เร็วขึ้น
- โหลด original pixels พร้อมกันไม่เกิน 4 งาน และรวมงานที่ใช้ asset เดียวกัน
- ถ้า EditableImage ใช้ไม่ได้หลายครั้ง จะเปลี่ยนไปใช้ capture แทนการรอซ้ำทุก ID
- รูปไอคอนเดียวกันที่ต้อง capture จะถ่ายครั้งเดียวแล้วคัดลอกตามชื่อ ID
- เตรียม visual assets พร้อมกันไม่เกิน 4 งาน; ถ่ายหน้าจอทีละภาพ
- ตรวจสถานะ Success ของ asset ทุกตัวก่อนอนุญาตให้ capture
- จำกัด preload สองรอบ รอบละ 8 วินาที; ถ้าไม่พร้อมจะ Failed ไม่บันทึกภาพขาดเป็นสำเร็จ
- ยกเลิก worker ที่ timeout เพื่อลดงานค้าง
- เขียนรายงานเป็นช่วงประมาณ 2 วินาทีและเมื่อจบ แทนการเขียนทั้งชุดทุกภาพ
- helper จำตำแหน่งกรอบ แต่ตรวจ marker ทั้งสี่ก่อนถ่ายทุกครั้ง
- ลดช่วงตรวจคำขอจาก 400ms เป็น 60ms และใช้ PNG lossless ที่บีบอัดเบาลง
- แสดงเวลาที่ใช้และ ETA ของคิวเรนเดอร์ ไม่รวม Missing ในคิวถ่ายภาพ

ไฟล์เก่า
- ไม่ต้องลบ PNG เดิม
- ภาพ Saved ที่ตรวจผ่าน renderer 3.2.2 ทำต่อได้ ไม่ต้องเริ่มใหม่
- ภาพจาก renderer ก่อน 3.2.2 ต้องตรวจ/ส่งออกใหม่ เพราะรุ่นนั้นอาจเซฟภาพขาด
- การปรับ Turn 180 ทำให้รูปนั้นถูกส่งออกใหม่ ไม่ข้ามจาก cache มุมเก่า
- Apply ใช้เฉพาะ status saved จากรายงานปัจจุบัน ไม่หยิบไฟล์เก่าที่ตกค้างมาเอง

ข้อจำกัด
- จำนวน Catalog คือจำนวน ID ไม่ใช่จำนวนภาพพร้อมดาวน์โหลด
- Ready คือมี image/model ให้ลองส่งออก ไม่ได้ยืนยันว่าโหลด asset สำเร็จแล้ว
- Missing คือยังไม่มี asset บน client รายการนั้นถูกข้ามทันทีและคงไว้ในรายงาน
- ไม่สามารถรับรอง 1,859 ภาพใน 5 นาที เวลาใช้จริงขึ้นกับโมเดล/FX/เครือข่าย/หน้าจอ
- ไม่ลดความละเอียดหรือข้ามการตรวจโหลดเพื่อให้ตัวเลขดูเสร็จเร็วขึ้น
- FX/PBR/Neon/Glass ใช้ฉาก Workspace เฉพาะ client และคืนกล้องหลังจบ/Stop/Close
- ส่วนประกอบที่เกมสร้างเพิ่มผ่าน setup script ยังต้องตรวจแยก ไม่เดาหรือเรียกเมธอดที่ไม่ทราบอาร์กิวเมนต์
- Unverified / Failed / Missing ไม่ถูก Apply อัตโนมัติ
- Stop แล้วเริ่มใหม่จะลองรายการที่ยังไม่สำเร็จได้

รายงานเดิม: Seashop_Targeted_Paths/PNG_Checked/
coverage.json, missing.json, artwork_manifest.json, provider_report.json, debug.txt
speed ใน coverage มี workers, directAssets, directFailures, reusedAssets, renderJobs, seconds

เว็บ v3.3.0 (อยู่ใน seashop-vercel-v3.zip)
- สี trait ตาม rarity: Rare ฟ้า / Epic ม่วง / Legendary ทอง / Mythic rainbow
- Superior/Range/Nimble tier III ใช้ Epic ตาม Data.Traits
- รองรับชื่อเก่า, trait object, tier และ rarity ที่ Tracker อ่านจากเกม
- ต้องใช้ seashop-tracker.lua รุ่นใหม่และอัปเดต API/เว็บด้วย จึงส่ง tier จริงได้
- ใช้ TrackerKey เดิมของคุณเองในสคริปต์ฝั่งเครื่อง ไม่ใส่คีย์จริงลง GitHub
- เลขเว็บ v3.3.0 เห็นได้ด้านบนและท้ายหน้า

ทดสอบ syntax, workers, dedup, resume, stop, partial preload rejection, trait/API/Tracker ด้วยข้อมูลจำลอง
ยังไม่ได้ทดสอบการจับภาพจริงใน Roblox/executor จึงยังไม่ยืนยันเวลารวมและภาพครบทุกชิ้น
