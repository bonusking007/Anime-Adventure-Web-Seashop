SEASHOP v3.2.0 / Full Data catalogue exporter

รอบนี้เริ่มจากแค็ตตาล็อก Data ของเกม ไม่ใช่ของในบัญชีผู้เล่น และไม่มี whitelist จำกัดเพียงไม่กี่ Item

ไฟล์และ Root
- ใช้ชื่อ Seashop_PNG_Export.lua เดิม
- output เดิม: executor workspace/Seashop_Targeted_Paths/PNG_Checked
- Root เว็บไซต์ยังเป็น seashop-vercel-v3
- เครื่องมืออยู่ tools/artwork ภายในโปรเจกต์เว็บ

วิธีใช้
1. เปิด Roblox หน้าต่างใหญ่ แล้วรัน Seashop_PNG_Export.lua ชุดนี้
2. รอ Reading game Data จบ ดู Catalog / Ready / Missing
3. เปิด Run_Capture.cmd เลือก executor workspace แล้ว Start watcher
4. กลับเกม กด Save All ครั้งเดียว ส่งออกทุก ID ที่มีภาพหรือโมเดลให้ใช้งาน
5. รอรายงาน Saved / Missing / Failed / Unverified / Pending
   กด Stop ได้ รันใหม่แล้ว Save All จะข้ามไฟล์ที่ตรวจว่าเซฟสำเร็จไว้แล้ว
6. Apply saved PNGs to website เลือกโฟลเดอร์ที่ข้างในมี public, api, vercel.json
7. อัปโหลดไฟล์เว็บทับโปรเจกต์เดิมแล้ว Commit / Push ตามเดิม

แหล่งข้อมูล
- อ่าน ModuleScript ทุกตัวใต้ ReplicatedStorage.src.Data.Items และ Units
- อ่าน Traits, ข้อมูล Skins และ GhostLegacyUnits เมื่อมี
- อ่านทีละโมดูล มี timeout และรายงาน require_failed / parse_failed แทนหยุดเงียบ
- ใช้ Image ID ใน definition เมื่อมี เลือกเฉพาะฟิลด์ภาพ ไม่เอาตัวเลขราคา/จำนวนเป็น Asset ID
- Item ใช้โมเดลตรง ID หรือ explicit model key ใต้ packages.assets.ItemModels
- Unit ตรวจหาโมเดลชื่อตรง ID / character_model ใน ReplicatedStorage และต้องมี Head + Torso + Root
- อ่านโมเดลที่โหลดไว้ใน PlayerGui และ _FX_CACHE เพิ่มได้ แต่ไม่ใช้ภาพแคปการ์ดเป็นต้นภาพ
- ชื่อซ้ำจะไม่เลือกโมเดลจากชื่อแบบเดา หากไม่มี ID ที่แยกได้จะรายงาน Missing
- สกินใช้ ID สกินที่ระบุจริง ไม่แทนด้วยโมเดลตัวปกติที่สี/ชุดไม่ตรง

ข้อมูลสำรองจากไฟล์เกมที่ส่งมา
- อ่านโครงสร้าง Lua ของโมดูล Items/Units ด้วย parser สำเร็จ ไม่มี parse error
- พบ Item 551 ID และ Unit 1,201 ID = 1,752 definitions
- รายการอยู่ catalog_snapshot.json และฝังใน Lua แล้ว ไม่ต้องคัดลอก JSON เข้า executor เอง
- นี่คือ snapshot จาก dump ที่ได้รับ ไม่ใช่หลักฐานว่าเกมเวอร์ชันปัจจุบันมีเท่านี้เสมอ
- เวลาใช้งานจริงจะอ่าน live Data เพิ่ม/แทนข้อมูลเก่า และระบุ provenance ทุกรายการ
- รายการที่มีเฉพาะใน snapshot ทำให้ผลรวมเป็น INCOMPLETE เสมอ ไม่อ้างว่าตรวจ current Data ครบแล้ว

ข้อจำกัดที่รายงานจริง
- Data มีรายการได้ แม้ client ไม่มีโมเดลของรายการนั้น
- dump ที่ได้รับมีโมเดล Unit ไม่ครบ การอ่านรายชื่อครบไม่ได้ทำให้มีโมเดลครบ
- เครื่องมือนี้ไม่สร้างโมเดล/รูปที่หายไป ไม่เรียก remote ที่ยังไม่ทราบการทำงานเพื่อเสกโมเดล
- หากโมเดลอยู่เฉพาะเซิร์ฟเวอร์ หรือ loader ของเกมยังไม่ส่งให้ client จะอยู่ใน missing.json พร้อม ID
- ปุ่ม Collect loaded models เป็นทางเสริมสำหรับโมเดลที่เกมโหลดเพิ่ม ไม่ใช่ขอบเขตหลักของแค็ตตาล็อก
- ภาพที่ preload texture ไม่เสร็จอาจเซฟไฟล์ไว้ได้ แต่จะนับ Unverified และไม่นำเข้าเว็บอัตโนมัติ

รายงาน (อยู่ PNG_Checked)
- artwork_manifest.json: ทุก ID, ชื่อ, category, definitionPath, sourcePath, assetId, status, error, file
- coverage.json: ข้อมูลเดียวกันพร้อมยอดรวมและผล complete
- missing.json: รายการที่ยังไม่เป็น saved รวม missing, failed, pending, unverified
- debug.txt: เหตุการณ์และข้อผิดพลาด
- COMPLETE ขึ้นเมื่อทุก ID มีภาพ saved, ไม่มี snapshot-only และไม่มี module error เท่านั้น
- แม้ COMPLETE ก็หมายถึง definitions ที่เครื่องมือนี้ค้นพบใน Data ที่เข้าถึงได้ ไม่ยืนยันทรัพยากรที่ไม่เคย replicate จากเซิร์ฟเวอร์

การจับคู่ภาพบนเว็บ
- ใช้ Item ID / Unit ID เป็นหลัก ชื่อใช้เป็น fallback เมื่อไม่กำกวม
- ชื่อซ้ำแต่ ID ต่างกันเซฟแยกไฟล์ ไม่เขียนทับกัน
- มี hash ในชื่อไฟล์เพื่อป้องกันชื่อ ID ถูก sanitize แล้วชนกัน
- Helper แปลง PNG เป็น WebP lossless โดยรักษาความละเอียด
- Import เฉพาะ saved; ไม่ลบคลังภาพเดิม; สำรอง game-images.js ก่อนนำเข้า
- เก็บ coverage summary เป็น public/assets/artwork-coverage.json
- เว็บ v3.2.0 แสดง ID ที่ backend ส่งมาได้ทั้งทีมและคลัง Unit

สิ่งที่ตรวจแล้ว
- syntax Lua/Python/JavaScript
- completeness: saved ครบ, missing, unverified, snapshot-only, require error
- ชื่อไฟล์ 1,752 ID ใน snapshot ไม่ชนกัน
- สอง ID ชื่อเหมือนกันนำเข้าเป็นคนละภาพและไม่สร้าง alias ชื่อกำกวม
- marker crop และ alpha ของโมเดล Item
- ทดสอบจำลองโมดูลอ่านพลาดแล้วตัวอ่านยังจบ ไม่ค้างรอไม่มีกำหนด
- ยังไม่มีการรันกับ Roblox/Wave จริงจากที่นี่ จึงยังไม่รับรองว่า PNG ครบทุกชิ้นในเกมปัจจุบัน
