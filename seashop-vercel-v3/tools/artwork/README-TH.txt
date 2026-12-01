วิธีจับเฉพาะสกินที่หาย (v3.6.1)
เปิด Helper และ Start watcher ตามเดิม รัน Lua ชุดนี้ กด Collect loaded models
เปิด Inventory > Skins เลื่อนให้โหลดภาพครบ กด Finish ของ SEASHOP แล้ว Save skins only
คงหน้าต่าง SEASHOP ให้มองเห็นครบระหว่างจับภาพ ส่ง PNG_Checked ชุดใหม่กลับมาได้
ไม่ต้องลบภาพเดิมหรือจับทั้งเกมใหม่ รุ่นนี้แก้โค้ดแล้วแต่ยังไม่ได้ทดสอบกับ Roblox ของผู้ใช้จริง

Helper v3.6.1 / Lua exporter v3.6.1
เมื่อ Apply ภาพใหม่ โปรแกรมจัดขอบและขนาดให้อัตโนมัติ และเก็บตัวเลือกภาพเดิมที่ตรวจแล้วสำหรับเรนเดอร์รุ่นเดียวกัน
ภาพเดิมอยู่ครบ ส่วนสกินที่หายให้ Collect loaded models แล้วเปิด Inventory > Skins และกด Save skins only

SEASHOP v3.5.1 — แก้หยุดหลังเซฟไอคอน 49 รูป

อัปเดตทั้งสองไฟล์จาก ZIP นี้: Seashop_PNG_Export.lua และ Seashop_Capture.py
ปิดหน้าต่าง Lua/Helper เก่า แล้วเปิด Run_Capture.cmd ชุดใหม่และรัน Lua ชุดใหม่
ลำดับเปิดไม่บังคับ
กด Save All Fast ใน Lua; ถ้ายังไม่เจอ Helper จะขึ้น WAITING FOR HELPER และรอทำต่อ
ใน Helper เลือก workspace จริงของ executor แล้วกด Start watcher
รหัส Link 8 ตัวใน Lua ต้องตรงกับ Lua link code ที่ Helper แสดง
ถ้า Helper ไม่แสดงรหัสเดียวกัน ยังอ่านไฟล์คนละโฟลเดอร์ ให้เลือก workspace / Seashop_Targeted_Paths / PNG_Checked ที่ Lua เขียนไฟล์จริง

ไม่ใช้การเช็กนาฬิกาห่างกันไม่เกิน 8 วินาทีอีกแล้ว
ใช้ไฟล์ helper_probe.json / helper_reply.json ทดสอบการอ่านเขียนโฟลเดอร์เดียวกันด้วยรหัสประจำรอบ
ไฟล์ที่เซฟแล้วและตรวจผ่านจะใช้ต่อได้ ไม่ต้องลบทิ้ง
การรอ Helper ไม่เพิ่ม Failed และไม่เปลี่ยนรายการที่ยังไม่ได้ทำเป็น Failed
กด Stop เพื่อยกเลิกการรอได้

StarFruit visual preload failed เป็นปัญหาโหลด asset แยกจากการเชื่อม Helper; รุ่นนี้ไม่ได้รับรองว่ารูป StarFruit จะโหลดได้แล้ว
ยังไม่ได้ทดสอบบนเครื่อง Windows/Roblox ของคุณจริง

----- รายละเอียดรุ่นก่อนหน้า -----
SEASHOP Capture helper v3.5.0

ปิด Helper เก่าแล้วเปิด Run_Capture.cmd ใหม่ หัวหน้าต่างต้องแสดง v3.5.0
ไม่ต้องรัน Lua ก่อนเปิดหรือ Start watcher อีกต่อไป
เลือก workspace ของ executor หรือ Seashop_Targeted_Paths หรือ PNG_Checked ได้ทั้งหมด
หากเลือก workspace ชั้นนอกแล้วไม่มีโฟลเดอร์ โปรแกรมจะสร้าง Seashop_Targeted_Paths/PNG_Checked และเปิดรอได้
ต้องเลือก workspace ที่ executor เขียนไฟล์จริง; ไม่ใช่โฟลเดอร์ Downloads ที่ใช้เก็บโปรแกรมนี้
Lua ที่กำลังส่งงานอยู่ใช้ต่อได้ Helper จะรับงานค้างที่ยังไม่ได้ตอบกลับ
เพื่อเก็บรูปจริง Lua ยังทำหน้าที่แสดงโมเดลและส่งงานให้ Helper ตามเดิม

Apply จะนำเข้า rarity/Limited จาก manifest ใหม่เข้าเว็บด้วย โดยเก็บรูป Wiki ไว้เหมือนเดิม
ใช้ข้อมูลความแรร์จากเกม/ข้อมูลสำรองที่มีเท่านั้น ไม่กำหนด Limited ให้ทุกยูนิต

----- รายละเอียดรุ่นก่อนหน้า -----
อัปเดต v3.4.0: จัดกล้องตามใบหน้าหรือศีรษะ, เพิ่มไฟ 3 จุดใน world stage, จำค่าหมุนรายตัว
รุ่นกล้องเปลี่ยนจึงเก็บภาพโมเดลใหม่อีกครั้ง ส่วนไอคอนที่เซฟตรงสำเร็จแล้วใช้ต่อได้
ยังไม่ได้ทดสอบการเรนเดอร์จริงใน Roblox ด้วยรุ่นนี้
Apply จะเก็บแค็ตตาล็อก Wiki ของเว็บไว้ และภาพใหม่จะมีลำดับสูงกว่า Wiki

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
