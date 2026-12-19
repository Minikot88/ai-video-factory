# Acceptance Checklist — AI Video Factory 1.1.0

ต่อยอด repository เดิมจาก 5c40aa4. ทดสอบใน Windows โดยใช้ Node.js 26
และ Chrome headless. ตัวอย่างสารคดีคุโรคามิใช้เสียงจริงจาก Edge TTS ภาษาไทย
ที่บันทึกไว้ในการทดสอบครั้งก่อน จึงเรนเดอร์ซ้ำได้โดยใช้เสียงชุดเดียวกันทั้งสี่แบบ

| ความสามารถ | สถานะ | หลักฐาน |
|---|---|---|
| 2D Cartoon, 2.5D Documentary, 3D Cartoon, Motion Graphics | PASS | แยกสี่ไฟล์ 1080×1920, H.264/AAC, 1,800 เฟรมที่ 30 FPS; วิดีโอ 60.00 วินาทีและ container รายงาน 60.02 วินาทีจากเสียง AAC |
| GLB/glTF และ skeletal clip | PASS | โมเดลธงต้นฉบับทั้งสอง container รายงานหนึ่ง skinned mesh และเล่น clip FlagBend ผ่าน AnimationMixer |
| กล้อง แสง เงา procedural environment, particles, transitions | PASS | Three.js ใช้ Radeon RX 9060 XT ผ่าน ANGLE D3D11. ตรวจ 6 ฉากจาก contact sheet และตรวจความเปลี่ยนแปลงของเฟรมทุกฉาก |
| CPU rendering | PASS เฉพาะ smoke test | โมเดลทดสอบสองรูปแบบเรนเดอร์ด้วย SwiftShader บน Windows |
| Lip sync | PARTIAL | timeline มาจาก PCM จริง และปากปิดเมื่อเงียบ รองรับ timed visemes ที่แนบมา. ระบบไม่มีตัว align พยัญชนะไทยอัตโนมัติและไม่ได้ทดสอบ morph target ของใบหน้าจากโมเดลภายนอก |
| เลือกสไตล์ | PASS | สกิลเลือกสไตล์จาก brief และ visual evidence ในแผน มีตัวเลือกอัตโนมัติแบบกฎสำหรับ CLI. Unit test 7 สไตล์. ทดสอบ preview เพิ่มสำหรับ Infographic, Whiteboard และ Cinematic Documentary |
| ความสัมพันธ์บทกับภาพและ safe area | PASS สำหรับชุดทดสอบ | ตรวจภาพ 6 ฉากต่อแบบ เห็นประตู อ่าว ภูเขาไฟ เถ้าทับถม ผังระดับ และทางเข้าประตูตามบท. ปรับกล้องและตำแหน่งตัวละครหลังตรวจรอบแรก |
| มาตรฐานภาพสำหรับงานผลิตทั่วไป | PARTIAL | ภาพเวกเตอร์และ low-poly ต้นฉบับทำงานครบชุดตัวอย่าง ยังต้องเลือกหรือสร้าง assets เพิ่มเมื่อเนื้อหานอกขอบเขตภาพที่มี และยังไม่ได้ทำ visual approval กับผู้ชม |
| Ducking, SFX, loudness และ synchronization | PASS ด้านเทคนิค | ถอดรหัสทุกไฟล์และวัด −16.57 LUFS / −2.04 dBTP. สัญญาณเสียงที่ได้ตรงกันทั้งสี่ไฟล์. ความหน่วงจากการเทียบ envelope อยู่ที่ 0 ms ที่ความละเอียดการวัด 10 ms ในทุกฉาก |
| การฟังตรวจเสียงพากย์ เพลง และการออกเสียง | PARTIAL | วัดสัญญาณจริงและตรวจคลิปเสียงที่แยกออกได้ แต่เครื่องมือในแชทไม่ส่งเสียงให้ผู้ตรวจฟัง จึงยังไม่มีผลตรวจความเข้าใจคำพูดด้วยการฟัง |
| Scene Editing, Cache, Research References และ MP4 | PASS | เปลี่ยน label ฉาก 3 ของแต่ละแบบแล้ว cache hit 5, miss 1. คืนแผนเดิมแล้ว hit ทั้ง 6. ชุดส่งออกมีอ้างอิง ซับ และ metadata |
| Dependency และ standalone | PASS ในขอบเขตที่ตรวจ | npm audit รายงาน 0 รายการ ชุดรันใช้ Node, FFmpeg, Chrome และ npm packages ไม่อ้างต้นทางขณะทำงาน. FFmpeg จาก npm เป็น build เก่าและตรวจ CVE ของไบนารีด้วย npm audit ไม่ได้ |
| macOS Apple Silicon | PARTIAL | ตรวจ lockfile สำหรับ sharp/libvips และ FFmpeg แบบ darwin-arm64 พร้อมแยก path Chrome และ FFmpeg override. ไม่มีเครื่อง Apple Silicon สำหรับรันจริง |
| Paid APIs และ Google AI Studio browser | BLOCKED สำหรับการทดสอบจริง | ต้องมี credential และสิทธิ์ค่าใช้จ่ายสำหรับ Paid API. Google AI Studio browser automation อยู่นอก adapter ที่ทดสอบ |

## การทำซ้ำ

รันจากโฟลเดอร์สกิลและระบุโปรเจกต์ซากุระจิมะเดิมที่มี cache เสียง Edge

```text
npm ci --ignore-scripts
node --test --experimental-test-coverage --test-coverage-include="core/*.mjs" tests/*.test.mjs
node scripts/acceptance.mjs projects/1797502925955-sakurajima projects/advanced-acceptance
node scripts/inspect-acceptance.mjs projects/advanced-acceptance
node scripts/verify-model.mjs projects/advanced-acceptance/models
node scripts/verify-model.mjs projects/advanced-acceptance/models-software --software
```

ผล automated tests ผ่าน 7 รายการ. Coverage ของโมดูล core ที่โหลดในการทดสอบประมาณ
80.79% ของบรรทัด. Browser code ตรวจแยกผ่านการเรนเดอร์จริง
แต่ละแบบมี output/final.mp4, contact-sheet.png, qa.json และ media-verification.json
พร้อม acceptance.json ใน workspace. ไม่มีการเรียก GitHub Actions หรือบริการเสียงเสียเงิน
