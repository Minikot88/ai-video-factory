# Security และ licensing report

- **Sources.** ตรวจ static snapshot 48 ต้นทางจาก URL และ revision ใน
  SOURCE-ANALYSIS. เก็บไฟล์ upstream ที่ใช้ตรวจนอก Skill และ ZIP.
  ไม่มีการรันสคริปต์ upstream หรือเรียก GitHub Actions.
- **Dependencies.** ไม่มี dependency runtime ใหม่ในรุ่นนี้. npm audit เป็น
  การตรวจ npm advisory และไม่ครอบคลุม browser, FFmpeg binary หรือโมเดล.
- **Provider boundary.** Local diagnostics ใช้ registry และไม่ส่งงาน generation.
  Cloud media guard ต้องมีคำอนุญาต flag, credential และงบที่เหมาะสมก่อน
  runtime dispatch. Development tests แทน transport ด้วย mock.
- **Reference and asset boundary.** ตรวจ local realpath ให้อยู่ในโปรเจกต์,
  จำกัดขนาดไฟล์และเวลาอ่าน reference, ใช้ argv ของ FFmpeg และ whitelist
  protocol file. URL ใช้เป็น metadata และไม่ดาวน์โหลดหรืออ่านเครือข่ายภายใน.
  Asset license และ source credit เป็นข้อมูลที่ผู้ใช้รับรอง
  การตรวจ metadata เพียงอย่างเดียวไม่ยืนยันสิทธิ์จากเจ้าของ.
- **State and cache.** Series state ใช้ lock, revision เหมือน optimistic
  concurrency, atomic write และ hash สำหรับ episode context. การทดสอบ
  ยืนยันว่าการแก้ฉากหนึ่งไม่เปลี่ยน scene key อื่น. เส้นทางที่หยุดที่ stage
  ทำเฉพาะ dependency ที่จำเป็นก่อน callback เพื่อหลีกเลี่ยงผลข้างเคียงที่ไม่เกี่ยวข้อง.
- **Distribution.** Installer ตรวจรายการ SHA256SUMS ก่อนติดตั้ง และย้าย
  รุ่นก่อนออกนอกโฟลเดอร์ที่ Codex สแกน. ZIP ไม่มี upstream repositories,
  model weights, project/cache, credential หรือสื่อทดสอบ
