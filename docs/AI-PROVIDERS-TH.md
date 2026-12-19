# คู่มือตั้งค่า AI Provider v2.0.1

## ตรวจการตั้งค่าโดยไม่สร้างสื่อ

เริ่มจาก Node.js 22 ขึ้นไปและโฟลเดอร์โปรเจกต์เดิม ใช้คำสั่งต่อไปนี้จากตำแหน่งที่ติดตั้ง Skill

```text
node core/cli.mjs capabilities
node core/cli.mjs provider-check PROJECT_DIR
node core/cli.mjs provider-check PROJECT_DIR --probe-local
node core/cli.mjs render PROJECT_DIR --dry-run
```

`provider-check` ตรวจ schema, path, ไฟล์ workflow และการตั้งค่า แล้วบันทึกผล
ที่ `PROJECT_DIR/harness/provider-dry-run/checkpoint.json`. ใช้ `--probe-local`
เพื่อส่ง GET /system_stats และ GET /object_info ไปยัง ComfyUI เท่านั้น
ตรวจ node, output และรายการโมเดลที่ server ประกาศเมื่อมี metadata
คำสั่งนี้ทำเฉพาะ diagnostics โดย `PROBE_FAILED` หรือ `RUNTIME_MISSING`
ทำให้ CLI จบด้วย exit code 2. `CONFIG_VALID` หมายถึงผ่านการตรวจการตั้งค่า
`REACHABLE` หมายถึงตอบคำขออ่าน metadata. ดูการยืนยันการสร้างสื่อใน `generationVerified`.
ผลตรวจประกอบด้วย workflow SHA-256, โหมด, output node และสถานะสิทธิ์ของ cloud

## Local AI ผ่าน ComfyUI

1. ติดตั้ง ComfyUI แยกจาก Skill และจัดเตรียมโมเดลที่ตรงงานด้วยตนเอง
2. เปิด server บน loopback. ค่าเริ่มต้นคือ `http://127.0.0.1:8188`
   กำหนด `AVF_COMFY_URL` ใน shell ได้เมื่อใช้พอร์ตอื่น
3. Export Workflow (API) จาก ComfyUI และวาง JSON สำหรับ Harness ในไดเรกทอรี
   ที่ผู้ดูแลเครื่องควบคุม ตั้ง `AVF_COMFY_WORKFLOWS` เป็น path ของไดเรกทอรีนั้น
   ไฟล์หนึ่งประกอบด้วย `mode`, `graph` จาก API export, `promptNode`,
   `promptInput` (เริ่มต้น `text`), `outputNode` และ `imageNode` สำหรับ image-to-video
   ใช้ `revision` เมื่อเปลี่ยนไฟล์โมเดลหรือ custom node โดยยังใช้ชื่อเดิม
4. Output node ต้องบันทึกรูปหรือวิดีโอ MP4 ลง output ของ ComfyUI และเชื่อมกับ prompt node
   สำหรับ image-to-video ให้ต่อ `LoadImage` ไปยัง output. ระบบส่งเฉพาะ node
   ที่เป็น dependency ของ output ที่ตั้งค่าไว้ ใช้ graph และ custom nodes
   ที่ตรวจแล้วว่าอยู่ในเครื่อง ตรวจ `--probe-local` ก่อนทำงานจริงและยืนยันว่าพบ node ที่ต้องใช้
5. เพิ่ม `generation` ในฉากด้วย `edit-scene` หรือแก้ `project.json`. ตัวอย่าง patch สำหรับฉาก

```json
{
  "generation": {
    "provider": "comfyui",
    "mode": "image-to-video",
    "workflow": "my-approved-i2v.json",
    "prompt": "Use the supplied image as the starting shot",
    "reference": {"file": "assets/reference.jpg", "credit": "เจ้าของภาพ", "license": "สิทธิ์ที่ได้รับ"}
  }
}
```

ใช้ `image-generation` หรือ `text-to-video` พร้อม workflow คนละไฟล์ตามงาน
สองโหมดนี้ไม่รับ `reference`. ตัว runtime ไม่ติดตั้งโมเดลหรือ custom nodes ให้
ComfyUI photo-to-video สามารถเปลี่ยนรายละเอียดได้ ให้ใช้ `product-photo` เดิมหากต้องรักษาภาพสินค้า
สกิลใช้เสียงพากย์ของโปรเจกต์กับคลิปวิดีโอที่สร้าง และซับของคลิปนั้นอยู่ใน SRT/VTT

บน Windows ตัวแปร shell ใช้ `$env:AVF_COMFY_WORKFLOWS = 'C:/path/to/workflows'`
บน Linux และ macOS ใช้ `export AVF_COMFY_WORKFLOWS='/path/to/workflows'`.
ติดตั้ง ffmpeg และ Chromium ตามเอกสาร renderer เดิมเมื่อโปรเจกต์ต้องใช้

## Cloud API

เลือก `provider: "gemini-media"` ใน `generation` โดยละ `workflow`. อะแดปเตอร์ใช้
Gemini Nano Banana 3 สำหรับภาพ และ Gemini Omni 1.2 Flash สำหรับวิดีโอ
เก็บ `GEMINI_API_KEY` เป็น environment variable โดยไม่ใส่ใน plan, config หรือ Git
การ render จริงต้องได้รับอนุญาตค่าใช้จ่ายและส่ง `--allow-paid --allow-cloud-media --paid-calls=N`
งบนี้นับคำขอสร้างใหม่ร่วมกับ TTS แบบคิดเงิน การ polling อยู่ในคำขอเดิม
ภาพอ้างอิงจะออกจากเครื่องเมื่อใช้ cloud. คลาวด์ไม่ทำงานใน `--offline`
และไม่มี automatic retry หรือ fallback ของงานสร้างภาพ/คลิปเมื่อผลการ submit ไม่ทราบ
ตรวจสถานะผู้ให้บริการก่อนเริ่มงานใหม่ในกรณีนี้

## Thai phoneme alignment ด้วย MFA ในเครื่อง

ใช้ MFA 3.x ที่รองรับคำสั่ง `align_one` แบบ legacy พร้อม acoustic model
ภาษาไทยและพจนานุกรมที่เข้ากัน ตั้ง `AVF_MFA_THAI_MODEL` และ
`AVF_MFA_THAI_DICTIONARY` เป็น absolute path ของไฟล์ในเครื่อง ตั้ง
`AVF_MFA_BIN` หาก executable ไม่อยู่ใน PATH. ตัวอย่างการตั้งค่าในฉาก

```json
{
  "alignment": {
    "provider": "mfa-thai-local",
    "transcript": "สวัสดี ครับ",
    "tier": "phones"
  }
}
```

ใส่บทพูดที่ตรงกับเสียงจริงและเว้นวรรคตามคำที่พจนานุกรมรู้จัก ให้เขียนตัวเลข
และคำย่อด้วยคำอ่านจริง ระบบใช้ decoded PCM ของเสียงพากย์สำหรับการจัดแนว
และบันทึกผลเป็น viseme timeline รายฉาก ค่า `FILES_FOUND` จาก dry run
ยืนยันตำแหน่งของ runtime และโมเดล การวัดความแม่นยำต้องตรวจด้วยเสียงจริง

## นำเข้า MFA JSON ที่จัดแนวไว้แล้ว

ใช้ Montreal Forced Aligner (MFA) ภายนอกกับไฟล์เสียงต้นฉบับและ transcript ภาษาไทย
เลือก Thai acoustic model กับ dictionary รุ่นที่เข้ากันตามคู่มือ MFA และ export แบบ JSON.
สกิลยังใช้เสียงเดิมและไม่ต้องแปลงหรือสังเคราะห์เสียงเพื่อทดสอบ adapter

```json
{
  "alignment": {
    "provider": "mfa-thai-json",
    "file": "assets/scene-1.mfa.json",
    "tier": "phones",
    "audioSha256": "REPLACE_WITH_64_HEX_CHARACTERS_FROM_THE_SOURCE_AUDIO"
  }
}
```

คำนวณ SHA-256 จากไฟล์เดียวกับ `audioFile` ที่จะใช้จริง เช่น `Get-FileHash` ใน PowerShell
หรือ `shasum -a 256` บน macOS. การตั้งชื่อ tier อื่นให้ระบุชื่อใน `tier`.
Harness ตรวจอายุช่วงเวลา ความเรียงต่อเนื่อง และ SHA-256 ของเสียงก่อนนำไปใช้
แล้ว map หน่วยเสียงไทยแบบ IPA ไปเป็นปากปิด กลม กว้าง หรืออ้า คงช่วงปิดปาก
และช่วงเงียบตามเวลาใน tier พร้อมไล่ระดับการเปิดปากช่วงเปลี่ยนเสียง
หากไม่ตั้ง `alignment` ระบบใช้ inline visemes หรือการประมาณจาก waveform

เอกสารอ้างอิง [ComfyUI API](https://docs.comfy.org/development/comfyui-server/comms_routes),
[Gemini Image API](https://aistudio.google.com/docs/image-generation),
[Gemini Omni API](https://aistudio.google.com/docs/omni) และ
[MFA JSON output](https://montreal-forced-aligner.readthedocs.io/en/stable/user_guide/workflows/alignment.html)
