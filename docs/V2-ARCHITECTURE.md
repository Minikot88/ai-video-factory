# สถาปัตยกรรม v2.0.0

จุดเริ่มต้นคือ v1.2.1 ที่ commit b0bef78. งานรุ่นนี้ใช้ Skill เดียว
และคง Harness, cache รายฉาก, FFmpeg, Sharp, Three.js และอะแดปเตอร์เดิม

## แผนพัฒนา

1. สำรวจต้นทางตาม revision และแยก license ของ repo ออกจาก license เฉพาะไฟล์
2. เพิ่มแกนการเลือกงานและ contract กลางสำหรับ renderer กับ provider
3. เพิ่ม series bible, continuity state, shot data และงานอธิบายแบบ local
4. เชื่อมข้อมูลเข้า Harness และตรวจผลกระทบกับ cache เดิม
5. ทดสอบแบบไม่ผลิตสื่อ จัดทำ matrix สร้าง ZIP และยืนยันการติดตั้งจริง

## ขอบเขตของชั้นระบบ

Codex เป็นผู้ค้นข้อมูล วางบท และทำ creative direction สำหรับหัวข้อทั่วไป
CLI อ่าน short brief และให้เส้นทางที่ตรวจได้ผ่าน router. การเลือก content type,
genre, style, platform และ backend เป็นคนละแกน เมื่อข้อมูลหรือเครื่องมือยังขาด
ระบบระบุข้อจำกัดเพื่อให้ผู้ใช้เลือกวิธีที่ตรงกับงาน

Series state จัดเก็บตัวละคร โลก ข้อเท็จจริงและ change impact ในเครื่อง
และผูก episode กับ revision ที่อนุมัติใน project.json. Renderer รับ scene
data ที่ผ่าน validation ผ่าน pipeline เดิม. Runtime ไม่มีการติดตั้งหรือนำ upstream
Skill มารัน. การทดสอบรุ่นนี้วัด code path และโครงสร้างโดยไม่สร้างสื่อ
