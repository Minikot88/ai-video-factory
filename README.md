<h1 align="center">🎬 AI Video Factory</h1>

<p align="center"><strong>จากโจทย์ภาษาไทยสู่ไฟล์วิดีโอพร้อมซับ เครดิต และรายงานตรวจคุณภาพ</strong></p>

<p align="center">v2.0.1 · Codex Skill · Node.js 22+ · <a href="LICENSE">MIT</a></p>

<p align="center">
  <a href="#quick-start">เริ่มใช้งาน</a> ·
  <a href="#workflow">ขั้นตอนทำวิดีโอ</a> ·
  <a href="#providers">ตั้งค่า AI และเสียง</a> ·
  <a href="#results">ไฟล์ผลลัพธ์</a> ·
  <a href="#guides">คู่มือเพิ่มเติม</a>
</p>

Codex ช่วยค้นคว้า เขียนบท และวางแผนฉาก ส่วน AI Video Factory จัดคิวผลิตตามแผน ตั้งแต่เสียงพากย์และภาพเคลื่อนไหวไปจนถึง MP4 งานแบ่งเป็นรายฉาก จึงแก้บทหรือเปลี่ยนภาพเฉพาะฉากแล้วนำผลเดิมของฉากอื่นกลับมาใช้ได้

| งานที่ต้องการ | เครื่องมือในโปรเจกต์ |
| --- | --- |
| สารคดี คลิปสอน และวิดีโออธิบาย | ฉาก 2D, Motion Graphics, Infographic, Whiteboard และแหล่งอ้างอิงรายฉาก |
| คลิปสินค้า | แพนหรือซูมจากภาพต้นฉบับที่ได้รับสิทธิ์ พร้อมบันทึกเครดิตภาพ |
| การ์ตูน ฉาก 2.5D/3D และซีรีส์ | Three.js, โมเดล GLB/glTF, Pixel Art และข้อมูลความต่อเนื่องข้ามตอน |
| ฉากจากเครื่องมือทำแอนิเมชัน | เรียก Blender, Remotion หรือ Manim รายฉากจากไฟล์ต้นฉบับที่เตรียมไว้ |
| งานที่ต้องสร้างภาพหรือคลิปด้วย AI | ComfyUI ในเครื่อง หรือ Gemini ตามการตั้งค่าและสิทธิ์ที่ผู้ใช้กำหนด |

<a name="quick-start"></a>

## 🚀 เริ่มใช้งาน

ติดตั้ง **Node.js 22 ขึ้นไปพร้อม npm** และเปิด Terminal ที่โฟลเดอร์ซึ่งมี `SKILL.md` กับ `package.json`

### ติดตั้ง Skill จาก ZIP

แตกไฟล์ `ai-video-factory.zip` แล้วเลือกคำสั่งตามเครื่องของคุณ

```sh
# ติดตั้งครั้งแรก
node scripts/install.mjs install --test-no-media

# อัปเกรดเมื่อมี Skill รุ่นเดิม
node scripts/install.mjs upgrade --test-no-media
```

ตัวติดตั้งตรวจ `SHA256SUMS` ก่อนคัดลอก Skill ไปที่ `~/.agents/skills/ai-video-factory` การอัปเกรดเก็บสำเนารุ่นเดิมและย้าย `projects/` เดิมไปใช้ต่อ ตัวเลือก `--test-no-media` ตรวจการติดตั้งโดยไม่สร้างภาพ เสียง หรือวิดีโอ

### ใช้ CLI จากซอร์สโค้ด

```sh
npm ci --ignore-scripts
node core/cli.mjs capabilities
node core/cli.mjs route "ทำคลิปสอนวิทยาศาสตร์แบบ Motion Graphics สำหรับ YouTube Shorts"
```

- การเรนเดอร์จริงใช้ FFmpeg รุ่นที่ dependency จัดให้หรือ FFmpeg ใน `PATH` ใช้ `VIDEO_FACTORY_FFMPEG` เพื่อระบุไฟล์ที่ต้องการ
- ฉาก Three.js ต้องมี Chrome หรือ Chromium ที่รองรับ WebGL 2 ตั้ง `VIDEO_FACTORY_CHROMIUM` เมื่อ browser อยู่ในตำแหน่งเฉพาะ
- ติดตั้งฟอนต์ไทย เช่น Noto Sans Thai หรือ Tahoma ให้ตรงกับงาน ดูการตั้งค่า Apple Silicon ใน [เอกสารทางเทคนิค](docs/TECHNICAL.md)

<a name="workflow"></a>

## 🎞️ ขั้นตอนทำวิดีโอ

### 1. เขียนโจทย์ใน Codex หรือเตรียมแผนเอง

ใน Codex ระบุเป้าหมาย ผู้ชม ความยาว สัดส่วน สไตล์ และไฟล์อ้างอิงที่มีสิทธิ์ใช้งาน เช่น

> ใช้ `ai-video-factory` วางแผนคลิปภาษาไทยแนวตั้ง 45 วินาที อธิบายการทำงานของกล้องโทรทรรศน์ ใช้ Motion Graphics และแนบแหล่งอ้างอิงสำหรับข้อเท็จจริงแต่ละฉาก ขออนุมัติแผนก่อนเรนเดอร์

ถ้าต้องการเริ่มจาก CLI บันทึกตัวอย่างเรื่องแต่งเป็น `plan.json` แบบ UTF-8 แล้วปรับ `topic`, `text` และ `visualIntent` ตามงาน สำหรับเรื่องข้อเท็จจริง ให้ใส่แหล่งที่อ่านแล้วใน `sources` และอ้างถึงด้วย `sourceIndices` ที่เริ่มนับจากศูนย์

<details>
<summary><strong>ดูตัวอย่าง plan.json</strong></summary>

```json
{
  "topic": "เรื่องแต่งเกี่ยวกับจรวดสำรวจดาว",
  "style": "motion-graphics",
  "studio": { "editorial": "fiction" },
  "sources": [],
  "scenes": [
    {
      "label": "ออกเดินทาง",
      "text": "คืนนี้จรวดสำรวจลำเล็กจะออกเดินทางไปตามหาดาวสีฟ้า",
      "visual": "motion",
      "seconds": 8,
      "visualIntent": "เปิดฉากด้วยการแนะนำจรวดและปลายทาง",
      "classification": "fiction"
    }
  ]
}
```

</details>

### 2. นำเข้าและตรวจการตั้งค่า

```sh
node core/cli.mjs import plan.json
node core/cli.mjs render "PROJECT_DIR" --dry-run
```

แทน `PROJECT_DIR` ด้วยพาธที่คำสั่ง `import` แสดง คำสั่ง dry run ตรวจการตั้งค่าของฉากและเก็บหลักฐานไว้ที่ `harness/provider-dry-run/checkpoint.json` จึงใช้ตรวจแผนได้ก่อนเรียกใช้เสียงหรือเครื่องมือสร้างสื่อ

### 3. เรนเดอร์ฉบับร่างและฉบับส่งออก

สองคำสั่งนี้สร้างสื่อจริง โดยฉบับร่างอยู่ใน `preview/` สำหรับสไตล์ใหม่ ส่วนฉบับส่งออกอยู่ใน `output/`

```sh
node core/cli.mjs render "PROJECT_DIR" --draft
node core/cli.mjs render "PROJECT_DIR"
```

สำหรับคลิปสินค้า ใช้ `node core/cli.mjs product "คลิปแนะนำสินค้า" "PHOTO.jpg" --credit=OWNER --license=LICENSE` เพื่อสร้างแผนจากภาพที่มีสิทธิ์ใช้ แล้วนำพาธที่แสดงไปตรวจหรือเรนเดอร์ด้วยคำสั่งเดียวกัน

### แก้ฉากเดียวหรือทำงานต่อ

```sh
# แก้บทฉากแรก แล้วเรนเดอร์ใหม่โดยใช้แคชของฉากอื่นที่ยังตรงกับแผน
node core/cli.mjs edit "PROJECT_DIR" scene-1 "บทพากย์ใหม่"
node core/cli.mjs render "PROJECT_DIR"

# ใช้เมื่อต้องการหยุดหลังตรวจฉากแรก แล้วทำต่อด้วยตัวเลือกเดิม
node core/cli.mjs render "PROJECT_DIR" --jobs=2 --stop-after=scene-1:repair
node core/cli.mjs status "PROJECT_DIR"
node core/cli.mjs resume "PROJECT_DIR" --jobs=2
```

แก้ข้อมูลภาพหรือ renderer ด้วย `edit-scene PROJECT_DIR SCENE_ID PATCH.json` ดูรายละเอียดการกู้คืน จำนวนงานพร้อมกัน และคุณภาพรายฉากใน [คู่มือ Harness](docs/HARNESS.md)

<a name="providers"></a>

## 🎙️ ตั้งค่า AI, เสียง และ Renderer

| ตัวเลือก | ใช้เมื่อ | การตั้งค่าที่ต้องรู้ |
| --- | --- | --- |
| Edge TTS | ต้องการเสียงพากย์ไทยจากบริการออนไลน์ | ส่งข้อความบทพากย์ไปยัง Microsoft ค่าเริ่มต้นใช้ `th-TH-NiwatNeural` |
| ไฟล์เสียงของคุณ | มีเสียงพากย์ที่ได้รับสิทธิ์แล้ว | ตั้ง `config.provider` เป็น `file` และใส่ `audioFile` ในแต่ละฉาก ใช้ `--offline` เมื่อทำงานด้วยไฟล์ในเครื่อง |
| Thai MFA | ต้องการเวลาเปิด–ปิดปากจากช่วงหน่วยเสียง | ใช้ `mfa-thai-local` กับโมเดลและพจนานุกรมในเครื่อง หรือส่ง timing JSON ที่ผูกกับ SHA-256 ของเสียง หากใช้ waveform ค่า lip sync เป็นการประมาณ |
| ComfyUI | ต้องการ Image Generation, Text-to-Video หรือ Image-to-Video ในเครื่อง | ตั้ง `AVF_COMFY_WORKFLOWS` และใช้ workflow ที่ตรวจแล้ว `--probe-local` ตรวจ metadata ของ ComfyUI โดยไม่ส่งงานสร้างสื่อ |
| Gemini media | ต้องการสร้างภาพหรือคลิปผ่าน Cloud API | ตั้ง `GEMINI_API_KEY` ใน environment การสร้างจริงต้องได้รับอนุญาตและใช้ `--allow-paid --allow-cloud-media --paid-calls=N` |
| Blender, Remotion, Manim | มีไฟล์ฉากที่ทำในโปรแกรมนั้นอยู่แล้ว | ติดตั้ง runtime แยก ตั้ง `scene.renderer` และใช้ `--allow-external-renderers` กับโปรเจกต์ที่เชื่อถือได้ |

```sh
node core/cli.mjs renderers
node core/cli.mjs provider-check "PROJECT_DIR"
node core/cli.mjs provider-check "PROJECT_DIR" --probe-local
```

ดูตัวแปรและตัวอย่างการตั้งค่าใน [คู่มือ AI Provider ภาษาไทย](docs/AI-PROVIDERS-TH.md) และ [คู่มือ Blender, Remotion และ Manim](docs/EXTERNAL-RENDERERS-TH.md)

<a name="results"></a>

## 📦 ไฟล์ผลลัพธ์และการตรวจคุณภาพ

| ไฟล์จากการเรนเดอร์ | ใช้ตรวจอะไร |
| --- | --- |
| `output/final.mp4` | วิดีโอพร้อมเสียงพากย์และเสียงประกอบ |
| `output/subtitles.srt` และ `output/subtitles.vtt` | ข้อความ เวลา และความตรงกับบทพากย์ |
| `output/contact-sheet.png` และ `output/thumbnail.png` | ภาพรวมทุกฉากและภาพปก |
| `output/qa-report.json` | ขนาดภาพ เฟรมเรต ช่วงภาพดำ ความดังและ true peak |
| `output/references.md`, `output/credits.md`, `output/publishing.json` | แหล่งอ้างอิง เครดิต ชื่อวิดีโอ คำอธิบายและแฮชแท็ก |
| `harness/checkpoint.json` และ `harness/events.ndjson` | สถานะงาน จุดที่หยุด และเหตุการณ์รายขั้นตอน |

ก่อนเผยแพร่ ให้ตรวจความตรงกันของภาพ บทพากย์ ซับ และข้อเท็จจริงประกอบกับรายงานอัตโนมัติ ตรวจเครดิตและสิทธิ์ของสื่อทุกชิ้นด้วย

### สถานะการทดสอบ v2.0.1

ติดตั้งจาก ZIP ผ่านบน Windows และ Linux ใน Docker ระบบละ 31 เทสต์ โดยข้าม 2 เทสต์ที่ต้องสร้างสื่อ macOS ยังไม่มีผลทดสอบบนเครื่องจริง การเรนเดอร์จากสาม adapter ใหม่ การสร้างสื่อผ่าน Provider และการจัดแนวด้วยโมเดล MFA จริงยังรอการยืนยัน ดูหลักฐานใน [Acceptance Report](docs/V2.0.1-ACCEPTANCE.md)

```sh
npm run test:no-media
```

<a name="guides"></a>

## 📚 คู่มือเพิ่มเติม

- [Universal Studio ภาษาไทย](docs/UNIVERSAL-STUDIO-TH.md) — สไตล์ ซีรีส์ Pixel Art แหล่งอ้างอิง และวิดีโอต้นแบบ
- [การออกแบบทางเทคนิค](docs/TECHNICAL.md) — โครงสร้าง pipeline, FFmpeg, Three.js และเสียง
- [โครงสร้างข้อมูลโปรเจกต์](schemas/project.schema.json) — ฟิลด์ที่กำหนดได้ในแต่ละฉาก
- [ประวัติรุ่น](CHANGELOG.md) · [สัญญาอนุญาต](LICENSE) · [ซอฟต์แวร์และทรัพยากรจากภายนอก](THIRD_PARTY_NOTICES.md)
