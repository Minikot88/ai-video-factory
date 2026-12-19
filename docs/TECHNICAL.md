# การออกแบบทางเทคนิค

## ลำดับการผลิต

Codex อ่านแหล่งข้อมูลและเขียนแผนพร้อม style, ข้ออ้าง และ visualIntent
CLI เลือกสไตล์จากหัวข้อเมื่อผู้เขียนแผนระบุ auto. โปรแกรมประมวลผลฉากทีละฉาก
อ่านเสียงจาก cache หรือ provider แล้ว decode เป็น PCM ก่อนสร้างภาพ
วิดีโอแต่ละฉากและ PCM 48 kHz เก็บแยกกัน เมื่อประกอบฉากแล้วจึงเข้ารหัส AAC ครั้งเดียว
เพื่อลดช่องว่างจาก encoder padding ที่รอยต่อ

## ภาพ

`external-renderers.mjs` วางแผนคำสั่ง Blender, Remotion หรือ Manim รายฉาก
แล้วเรียกในขั้น Motion ของ Harness เมื่อผู้ใช้อนุญาต แผนรวม SHA-256 ของไฟล์หลัก
และไฟล์ที่ระบุใน `assets` พร้อม runtime metadata และ `revision` ในคีย์รายฉาก
ผลชั่วคราวผ่าน encoder และ integrity checks เดิมก่อนนำกลับมาใช้จาก Scene Cache

`illustration.mjs` สร้าง 2D และ motion graphics ด้วย SVG
`three-renderer.mjs` เปิด Chromium แบบ headless โดยใช้ profile ชั่วคราวและ browser sandbox
เสิร์ฟเฉพาะโมดูลของสกิลและ Three.js ผ่าน Playwright route และปฏิเสธ URL อื่น
`three-stage.mjs` วาดฉากด้วยกล้อง perspective. 2.5D ใช้ระนาบซ้อนเพื่อสร้าง parallax
และใช้รูปทรงแบบ flat. 3D ใช้แสง Hemisphere/Directional แบบ key และ rim พร้อมเงา
มี procedural terrain, กระแสเถ้า, ตัวละครใช้โครงกระดูกแบบลำดับชั้น และรอยต่อแบบ fade ภายในฉาก

ภาพต้นทางของงาน final มีขนาด 540×960 ที่ 15 ภาพต่อวินาที ก่อนปรับขนาดและออก
MP4 1080×1920 ที่ 30 FPS. รูปแบบอื่นเติมขอบตามสัดส่วน ข้อความฝังภาพอยู่ในบริเวณที่กันไว้
สำหรับวิดีโอแนวตั้ง และใช้ contact sheet จากเฟรมกึ่งกลางของทุกฉาก

ใช้ GLB หรือ glTF 2.0 แบบ embedded ขนาดไม่เกิน 32 MiB ใน assets/ ของโปรเจกต์
กำหนด `model.file`, `model.credit`, `model.license` และ `model.animation` ในฉาก
ชื่อคลิปใช้ AnimationMixer. สำหรับ rig ที่มี blendshape กำหนด `model.face` ให้ map
`open`, `round`, `wide`, `blink`, `warm` ไปยังชื่อ morph target ของโมเดล
แอสเซตในตัวอย่างสร้างด้วยโค้ดต้นฉบับทั้งหมด ไม่ใช้โมเดลจากต้นทางห้าโครงการ

## เสียงและเวลา

Lip timeline วัด RMS และความเปลี่ยนแปลงระหว่างตัวอย่างเสียงทุก 20 ms จาก PCM 16 kHz
ปากปิดเมื่อเงียบและเปลี่ยนขนาดตามพลังงานจริง การประมาณลักษณะปาก open/wide/round
จากสัญญาณเสียงเป็นระดับกว้าง ข้อมูลเสียงนี้เพียงอย่างเดียวระบุพยัญชนะไทยได้ไม่ครบ
รับผล alignment ภายนอกใน `scene.visemes` เป็นช่วง `{start,end,shape}`
ใช้หน่วยวินาทีจากต้นฉากและให้ช่วงเรียงตามเวลาห้ามซ้อนกัน
`mfa-thai-local` ใช้เสียง PCM 16 kHz ที่ถอดรหัสจากเสียงพากย์เดียวกับฉาก
ส่งเข้า MFA พร้อม transcript และโมเดลในเครื่อง `mfa-thai-json` ตรวจ SHA-256
ให้ตรงกับไฟล์เสียงที่นำมาใช้ ทั้งสองแบบส่งเวลาและระดับการเปิดปากให้ renderer เดิม
การกะพริบตาและท่าทางเป็น animation แยกจากจังหวะปาก

ดนตรีและ SFX สร้างในเครื่อง Sidechain ลดเสียงดนตรีเมื่อมีเสียงพูด
วัด LUFS ก่อนปรับ gain ไปที่ −16 LUFS และจำกัดยอดที่ระดับต่ำกว่า 0 dBFS
วัด true peak อีกครั้งหลังเข้ารหัสและถอดรหัส AAC ที่ส่งมอบ
ฝังซับเป็นช่วงย่อยตามส่วนของบทพากย์โดยประมาณ และส่งออก SRT/VTT แยก

## Cache และการกู้คืน

งานแต่ละชิ้นมี key ของเสียงและ key ของภาพแยกกัน การแก้ภาพจึงใช้เสียงเดิมได้
แก้ฉากแล้ว rerender จะประกอบ timeline จากจำนวนเฟรมของฉากตามลำดับล่าสุด
ไฟล์ metadata ของฉากเขียนหลังการ encode และคัดลอกเสร็จ ผลที่ไม่ผ่าน technical QA
ยังอยู่ใน final.pending.mp4 เพื่อวิเคราะห์ การรันงานมี render.lock ต่อโปรเจกต์
หากโปรแกรมถูกหยุดจากภายนอก ให้ตรวจ PID ใน lock ก่อนลบเฉพาะไฟล์ lock ของงานนั้น
การแก้ renderer รุ่นนี้สร้าง cache ภาพใหม่หนึ่งครั้งและยังใช้ cache เสียงเดิม

## macOS Apple Silicon

ใช้ Node.js arm64 และ Chrome/Chromium arm64. lockfile ระบุ optional package
สำหรับ sharp และ FFmpeg บน darwin-arm64 หาก FFmpeg ที่มากับ npm ไม่พร้อม
ให้ติดตั้ง FFmpeg ที่มี libx264, AAC และ audio filters แล้วตั้ง `VIDEO_FACTORY_FFMPEG`
อ้างถึง binary นั้น. หาก WebGL ใช้ GPU ไม่ได้ ให้ตั้ง `config.software` เป็น true แล้ววัด
ผลบนเครื่องจริง การรองรับ SwiftShader ขึ้นกับ Chromium build และแพลตฟอร์ม
ตรวจความพร้อมจาก lockfile/โค้ดแยกจากผลทดสอบ runtime บน macOS
