# AI Video Factory

**Universal AI Video Studio v2.0.1** รองรับการเรียก Blender, Remotion และ Manim
รายฉากผ่าน Harness และ Scene Cache พร้อม Provider Diagnostics และ Thai MFA แบบ local

- `docs/UNIVERSAL-STUDIO-TH.md` คู่มือใช้งานและตัวอย่างข้อมูลแผน
- `docs/EXTERNAL-RENDERERS-TH.md` วิธีเชื่อม renderer ที่ติดตั้งอยู่กับโปรเจกต์
- `docs/AI-PROVIDERS-TH.md` การตั้งค่า ComfyUI, Gemini และ Thai MFA
- `docs/V2.0.1-ACCEPTANCE.md` หลักฐานและขอบเขตทดสอบ

ระบบสร้างวิดีโอภาษาไทยผ่าน Codex และ Node.js รองรับภาพ 2D, motion graphics และ Three.js สำหรับ 2.5D/3D
Codex ค้นคว้าและเขียนแผนฉาก ส่วนโปรแกรมสร้างเสียง ภาพเคลื่อนไหว เพลง ซับ และ MP4 ในเครื่อง
Edge TTS เป็นบริการออนไลน์ฟรีที่ส่งข้อความบทพากย์ไปยัง Microsoft
ควรตรวจสิทธิ์และเงื่อนไขบริการก่อนใช้งานเชิงพาณิชย์

## ติดตั้ง

ต้องมี Node.js 22 ขึ้นไป รัน `npm ci --ignore-scripts` ในโฟลเดอร์นี้
Windows x64 ใช้ FFmpeg ที่มากับ dependency ได้ ใช้ `VIDEO_FACTORY_FFMPEG`
เพื่อระบุ FFmpeg รุ่นที่ดูแลอยู่ หรือใช้ FFmpeg ใน PATH หากแพ็กเกจไม่มี binary
ติดตั้งฟอนต์ไทย เช่น Tahoma หรือ Noto Sans Thai และใช้ Chrome/Chromium ที่มี WebGL 2
สำหรับ Three.js กำหนด `VIDEO_FACTORY_CHROMIUM` ได้ถ้า browser อยู่คนละตำแหน่ง
วิธีติดตั้งบน Apple Silicon มีรายละเอียดใน docs/TECHNICAL.md

เมื่อแตก ZIP ให้เปิด terminal ในโฟลเดอร์ ai-video-factory ที่แตกจากไฟล์
จากนั้นใช้คำสั่งเดียวกันบน Windows, macOS และ Linux

```text
node scripts/install.mjs install --test-no-media
node scripts/install.mjs upgrade --test-no-media
node scripts/uninstall.mjs
```

เลือกคำสั่งตามสถานะการติดตั้ง ตัวติดตั้งตรวจ SHA-256 ก่อนนำไฟล์เข้า
`~/.agents/skills/ai-video-factory`. การอัปเกรดสำรองรุ่นก่อนและย้าย
`projects/` ที่อยู่ในสกิลไปต่อ ส่วนการถอนติดตั้งย้ายโฟลเดอร์ทั้งชุดไปยัง
ตำแหน่งสำรองที่รายงานใน terminal. ใช้ `--skills-dir=PATH` เพื่อทดสอบในโฟลเดอร์แยก

## สร้างวิดีโอ

เรียก Skill ai-video-factory ใน Codex พร้อมหัวข้อ ระบบใช้การค้นเว็บของ Codex
เพื่อเขียนแผนก่อนส่งเข้า renderer ตัวอย่างแผน

```json
{
  "topic": "หัวข้อ",
  "style": "auto",
  "sources": [{"url":"https://example.org","accessed":"2026-12-17","claim":"ข้อเท็จจริงที่ตรวจสอบแล้ว"}],
  "scenes": [{"label":"บทนำ","text":"บทพากย์ภาษาไทย","visual":"gate","motif":"gate","seconds":10,"visualIntent":"ภาพประกอบประโยคเปิดเรื่อง"}]
}
```

แทน URL ตัวอย่างด้วยแหล่งที่เปิดอ่านจริง แล้วใช้คำสั่ง

```text
node core/cli.mjs import plan.json
node core/cli.mjs render PROJECT_DIR --draft
node core/cli.mjs render PROJECT_DIR
node core/cli.mjs render PROJECT_DIR --style=3d-cartoon
node core/cli.mjs edit PROJECT_DIR scene-3 "บทพากย์ใหม่"
node core/cli.mjs render PROJECT_DIR
npm test
```

## Harness และวิดีโอสินค้า

รัน `npm run test:no-media` สำหรับ unit, integration แบบ mock และ dry run ที่ไม่มีการ encode fixture

```text
node core/cli.mjs capabilities
node core/cli.mjs render PROJECT_DIR --jobs=2 --stop-after=scene-1:repair
node core/cli.mjs resume PROJECT_DIR --jobs=2
node core/cli.mjs status PROJECT_DIR
node core/cli.mjs edit-scene PROJECT_DIR scene-2 patch.json
node core/cli.mjs product "ทำคลิปแนะนำรองเท้าจากภาพนี้" PHOTO.jpg --credit=OWNER --license=LICENSE
```

คำสั่ง product สร้างแผนสามฉากและคัดลอกภาพเข้า assets/ จากนั้นใช้ render
กับโฟลเดอร์ที่ CLI รายงาน ภาพสินค้าขยับด้วยการแพนหรือซูมจากมุมเดิม
ช็อตที่ใช้ภาพต้นแบบเดียวกันอาจดูคล้ายกัน ควรให้รูปมุมอื่นสำหรับงานที่ต้องเห็นรายละเอียดเพิ่มเติม
ตั้ง `pronunciation` ใน project.json เป็น mapping จากคำเขียนไปเป็นคำอ่านได้
โดยบทพากย์ที่ส่งไปยัง TTS เปลี่ยนตามพจนานุกรม แต่ซับยังใช้ข้อความต้นฉบับ

ตัวอย่างคำสั่งสำหรับการเรียกสกิลใน Codex

- ทำสารคดีภาษาไทย 60 วินาทีเรื่องประตูโทริอิที่คุโรคามิ พร้อมแหล่งอ้างอิง
- ใช้รูปที่แนบทำวิดีโอแนะนำสินค้าแนวตั้ง ให้เห็นสินค้าจากมุมเดิมและเก็บโลโก้เหมือนต้นฉบับ
- แก้ฉาก 2 ให้แพนช้า แล้วใช้ cache ของฉากอื่น

ดูหลักฐานและข้อจำกัดรุ่นนี้ที่ docs/V1.2-ACCEPTANCE.md และ docs/HARNESS.md

แก้ project.json เพื่อเปลี่ยนภาพและระยะเวลาฉากได้โดยตรง เช่น `motif`,
`characterId`, `expression`, `model` และ `items`
ไฟล์ output มี MP4, thumbnail, contact sheet, SRT, VTT, เครดิต, publishing.json และ qa.json
โปรเจกต์เดิมที่ไม่มีค่า style ใช้ renderer legacy โดยยังออกไฟล์ที่ path เดิม
โปรเจกต์ใหม่เลือกสไตล์จากแผนหรือหัวข้อ และเก็บ draft แยกใน preview/
ระบบใช้ hash ของฉาก เสียง รุ่น renderer และเนื้อหาโมเดลเพื่อใช้ cache เดิม
ค่าเริ่มต้น 1080×1920 ที่ 30 FPS ปรับ width และ height เป็นเลขคู่ได้ใน config
ภาพใช้พื้นที่ออกแบบแนวตั้งและเติมขอบเมื่อสัดส่วนต่างออกไป

## เสียง

ค่าเริ่มต้นใช้ provider edge และเสียง th-TH-NiwatNeural
เปลี่ยน voice เป็น th-TH-PremwadeeNeural หรือเสียงอังกฤษที่บริการรองรับได้
กำหนด provider เป็น file เพื่อใช้ไฟล์เสียงที่มีสิทธิ์ โดยใส่ audioFile ในแต่ละฉาก
Gemini ใช้ provider gemini และ GEMINI_API_KEY ส่วน ElevenLabs ใช้
provider elevenlabs, ELEVENLABS_API_KEY และ elevenVoiceId
ทั้งสองต้องระบุ `--allow-paid` ตอน render หลังเจ้าของอนุมัติค่าใช้จ่าย
ห้ามบันทึกคีย์ในไฟล์โปรเจกต์

## สไตล์และคุณภาพ

มี 2D Cartoon, 2.5D Documentary, 3D Cartoon, Motion Graphics, Infographic,
Whiteboard และ Cinematic Documentary. ภาพ procedural ที่รวมมาใช้กับภูเขาไฟ
อ่าว ประตู เถ้าทับถม และผังวัดระดับ สำหรับหัวข้ออื่นให้เลือกภาพแผนผังหรือใช้โมเดลที่มีสิทธิ์
3D ใช้กล้องมุมต่างกัน แสง เงา อนุภาค และ GLB/glTF แบบ self-contained
ปากขยับจาก waveform เสียงจริงและรับ timed visemes จากเครื่องมือภายนอกได้
ซับช่วงย่อยแบ่งเวลาตามความยาวข้อความภายในช่วงเสียงของฉาก
ตรวจการสะกด เนื้อหาภาพ และจังหวะเสียงก่อนใช้เผยแพร่
QA ถอดรหัสทั้งไฟล์ นับเฟรม ตรวจ codec, ขนาด, FPS, ภาพดำ, LUFS และ true peak
การส่งออกจบที่ชุดไฟล์พร้อมตรวจและโพสต์

## โครงสร้าง

- `core/pipeline.mjs` ควบคุมงานและ cache
- `core/illustration.mjs` และ `core/three-stage.mjs` สร้างภาพ
- `core/lip-sync.mjs`, `core/music.mjs` และ `core/audio-master.mjs` จัดการเสียง
- `config.json` เป็นค่าตั้งต้นของโปรเจกต์ใหม่
- `docs/GAP-ANALYSIS.md`, `docs/TECHNICAL.md` และ `docs/ACCEPTANCE.md` เก็บการออกแบบและหลักฐาน
