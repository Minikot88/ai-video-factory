# Capability และ Provider Matrix

เอกสารนี้เก็บสถานะ ณ v2.0.0 ดู `V2.0.1-ACCEPTANCE.md` สำหรับ Blender,
Remotion, Manim, Provider Diagnostics และ Thai MFA ที่เพิ่มใน v2.0.1

**IMPLEMENTED** หมายถึงมีเส้นทางโค้ด. **TESTED** หมายถึงทดสอบตามขอบเขตที่ระบุ
ด้วย unit, integration mock หรือ dry run. **UNVERIFIED** ใช้กับคุณภาพสื่อจริง,
platform หรือ provider ที่ไม่ได้เรียกใช้งาน

| หมวด | สถานะ v2.0.0 |
|---|---|
| Router | TESTED. Thai/English, content type, genre, visual style, series, platform, aspect, hardware และ route ที่ไม่มีค่าใช้จ่ายเป็นค่าเริ่มต้น |
| Film & Series | TESTED สำหรับ season/episode state, cast, world facts, revision check, dependent invalidation, dialogue split และกล้องแบบระบุแผน. PARTIAL สำหรับการเขียนบทจาก Codex, การแสดงหลายคนในช็อตเดียว และคุณภาพการเล่าเรื่อง |
| Anime / Motion Comic | IMPLEMENTED เป็นรูปแบบ procedural SVG และ panel layout. UNVERIFIED เมื่อเรนเดอร์จริง. Turnaround, acting rig, smear/impact choreography และ asset-sheet generation ยัง PARTIAL |
| Pixel Art | TESTED เฉพาะ validation และ geometry แบบไม่ rasterize. มี palette, tilemap และ actor frame cycle. Export atlas editor, isometric engine และการตรวจไฟล์ H.264 จริงยัง PARTIAL |
| Documentary | TESTED สำหรับ citation gate, evidence cards, timeline, coordinate path และ reconstruction label ใน renderer local. PARTIAL สำหรับการตรวจข้ออ้างจริง, แผนที่ GIS และ archival rights review |
| Universal Animation | Three.js/2.5D/3D และ FFmpeg เดิมมีหลักฐาน v1.2.1 และก่อนหน้า. รูปแบบ SVG ใหม่ IMPLEMENTED แบบ procedural. Claymation, realistic 3D, stop motion และ isometric ต้องใช้ MP4 ที่มีสิทธิ์จากภายนอก หรือยัง BLOCKED สำหรับการสร้างด้วย renderer โดยตรง |
| Education | TESTED สำหรับข้อกำหนดข้อมูล, animated bars, หน่วย, สมการ Unicode และแผนผัง. PARTIAL สำหรับ LaTeX, Manim, cutaway, exploded view และ audio-aligned pen strokes |
| Music | TESTED สำหรับบรรทัดเนื้อเพลงที่จัดเวลา, อินพุตเสียงมีสิทธิ์, spectral/RMS functions และ onset heuristic. PARTIAL สำหรับ beat-synced editing แบบเต็ม, การสร้างเพลง และ ASMR |
| Social / Sports | TESTED สำหรับ presets, ตำแหน่งผู้เล่นบนสนาม, bilingual caption data และ metadata publishing. PARTIAL สำหรับการเลือกไฮไลต์, auto-localization และ SEO ที่ต้องให้ Codex ทำ |
| Reference Intelligence | TESTED ด้วย fake transport. Local bounded cut/palette/onset analysis มีโค้ด. URL เป็น handoff ที่ไม่ดาวน์โหลด. ยังไม่มี semantic vision evaluator ที่ตรวจลำดับเหตุการณ์หรือกล้องจริง |
| Harness | TESTED สำหรับงานขนานจำกัด Retry, stage checkpoints, resume, stage closure และการแก้ฉากโดย cache ของฉากอื่นคงเดิม. มี project, scene และ asset caches กับ episode invalidation. Season/shot cache store แยกยัง PARTIAL |
| QA | TESTED สำหรับ factual source presence, camera, pixel/data bounds, voice registry, asset rights metadata และ cache fingerprints. Render QA ใช้ gate เดิม. Vision, historical accuracy และ pronunciation ต้องตรวจเพิ่ม |

| Provider / Backend | ความสามารถ | หลักฐานและข้อจำกัด |
|---|---|---|
| Codex host | LLM, research, screenwriting, creative direction, localization | Agent ส่งแผนที่ตรวจได้; standalone ไม่มี LLM ที่เรียกอัตโนมัติ |
| ComfyUI | Image Generation, Text-to-Video, Image-to-Video | MOCK/CONFIG TESTED; ต้องมี trusted workflow ในเครื่อง; generation จริง UNVERIFIED |
| Gemini media | Image Generation/Editing, Text-/Image-/Reference-to-Video | มี adapter และ cost gate; การสร้างมีเดียจริง UNVERIFIED และไม่ได้เรียก paid endpoint |
| Edge / file / Gemini TTS / ElevenLabs | TTS และเสียงที่ผู้ใช้มีสิทธิ์ | Edge ไทยมีหลักฐานจากรุ่นก่อน; paid TTS ยัง UNVERIFIED |
| MFA JSON / PCM | phoneme-to-viseme จากไฟล์, amplitude lip sync | TESTED mapping; ไม่ได้รัน forced aligner ไทยจริง |
| SVG, pixel SVG, Three.js, FFmpeg | local scene render | baseline render มีหลักฐานเก่า; renderer paths ใหม่ทดสอบแบบไม่ผลิตสื่อ |
| Blender / Remotion / Manim / HTML Canvas | external authoring | native adapter BLOCKED; MP4 ที่ได้รับอนุญาตจากภายนอกรับผ่าน footage ได้ |
| OpenAI / fal.ai / Seedance / Kling / MiniMax / Wan | แนวทางผู้ให้บริการเพิ่มเติม | ไม่มี direct adapter เพิ่มในรุ่นนี้; ComfyUI workflow ของผู้ใช้เป็นเส้นทางแยกสำหรับโมเดลที่ติดตั้ง |
| 3D Asset Generation / Vision Evaluation / automatic Thai alignment | อัตโนมัติ | BLOCKED ใน standalone CLI |
