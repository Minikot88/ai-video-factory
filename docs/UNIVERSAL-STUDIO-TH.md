# คู่มือ Universal AI Video Studio v2.0.1

เรียกใช้ Skill ใน Codex พร้อมโจทย์ภาษาไทยได้ เช่น
**ใช้ ai-video-factory วางแผนซีรีส์ฟุตบอลสไตล์อนิเมะสำหรับ Shorts**
หรือ **ทำสารคดีประวัติศาสตร์แบบ Pixel Art และใส่แหล่งอ้างอิงทุกฉากที่เป็นข้อเท็จจริง**
Codex ใช้ router ก่อนค้นคว้าและเขียน plan แล้วส่ง plan ให้ Harness
ผู้ใช้เลือกตรวจข้อเสนอก่อนเริ่มเรนเดอร์ได้

```text
node core/cli.mjs route "สารคดีประวัติศาสตร์แบบ Pixel Art สำหรับ YouTube 2 นาที"
node core/cli.mjs renderers
node core/cli.mjs provider-wizard text-to-video --offline
node core/cli.mjs import PLAN.json
node core/cli.mjs render PROJECT_DIR --dry-run
```

## วางแผนฉากและซีรีส์

ในแผน `studio.editorial` ใช้ `fiction` เมื่อแต่ละฉากเป็นเรื่องแต่ง
ส่วนฉาก `classification: "fact"` ต้องใส่ `sourceIndices` โดยนับจากศูนย์
และมี URL กับวันที่เข้าถึงใน `sources`. ใช้ `reconstruction` เพื่อแสดงป้าย
ภาพจำลองในทางเรนเดอร์ local. การตรวจตัวเลข หน่วย และความน่าเชื่อถือ
ของข้ออ้างเป็นหน้าที่ของขั้น research/editorial

เก็บ bible ที่ระบุรูปลักษณ์ เสื้อผ้า บุคลิกและเสียงของตัวละครใน
`templates/series-bible.json` ได้. แต่ละตอนจัดอยู่ใน season และกำหนด
`reads`, `writes`, `dependsOn` และ cast เพื่อวัดผลกระทบของการแก้เรื่อง

```text
node core/cli.mjs series save SERIES.json CANDIDATE.json --expected=new
node core/cli.mjs series status SERIES.json
node core/cli.mjs series impact SERIES.json REVISED.json
node core/cli.mjs series context SERIES.json pilot
```

สำหรับการแก้ ให้ใช้ revision ที่ `series status` รายงานแทน `new`.
นำสำเนา series snapshot ไปไว้ในโปรเจกต์ และตั้ง `studio.series` เป็น
`file`, `episode`, `contextSha256`. เมื่อบริบทของตอนเปลี่ยน Harness
ขอให้ตรวจและ pin SHA ใหม่ก่อนทำต่อ. `studio.speakers` จับคู่ speaker ID
กับเสียง Edge. `dialogue` ในแผนนำเข้าแยกบทพูดตามลำดับเป็นฉากย่อย
สำหรับเสียงที่บันทึกเองให้ใช้ไฟล์เสียงต่อฉาก

## ข้อมูลภาพและเสียง

- **Pixel Art** กำหนด `scene.pixel` โดยใช้สี hex ใน `palette`, ตัวอักษร
  `0–9a–z` เป็น index ของสี, `.` โปร่งใส, `tilemap` เป็นแถวสตริง,
  `sprites` เก็บ frame grids และ `actors` เลือก sprite กับตำแหน่ง
  `x/y/toX/toY/fps`. วาดบนกริด 180×320 แล้วขยายด้วย nearest-neighbor
  เป็นจำนวนเต็มก่อน H.264 encoding.
- **สารคดี การศึกษา กีฬา** ใช้ `studioVisual.kind` เป็น `timeline`,
  `map`, `evidence`, `chart`, `equation` หรือ `pitch`. Map ใช้พิกัด lon/lat
  และวาดแผนภาพแบบเรียบโดยไม่ดาวน์โหลดแผนที่. Chart ต้องมี `unit`
  พร้อม `entries` ที่มี `label/value` และ `from` ถ้าต้องการ animation.
  Pitch ใช้พิกัด 0–1 และทีม home/away. Equation รับข้อความ Unicode.
- **เพลง** ใช้ `studioVisual.kind` เป็น `lyrics` หรือ `visualizer` พร้อม
  local audio และ `audioCredit`. เนื้อเพลงต้องให้เวลาเริ่มแต่ละบรรทัดและ
  credit/license. Visualizer คำนวณ spectral bands และจุดเริ่มเสียงแบบประมาณ.
- **คำบรรยาย** รองรับ `wordTimings` ที่มี start/end/text และ
  `alternativeCaptions` แยกตามภาษา. เวลาที่ให้ต้องมาจากการจัดแนวจริง
  เมื่อไม่มีเวลาภายนอกใช้ซับประมาณการของ pipeline เดิม.
- **ภาพยนตร์** Three.js รับ `camera` แบบ static, pan, tilt, orbit หรือ push.
  ใช้ `scene.renderer` เพื่อให้ Harness เรียก Blender, Remotion หรือ Manim
  จากไฟล์ฉากในโปรเจกต์ตามคู่มือ `EXTERNAL-RENDERERS-TH.md`. สำหรับ MP4
  ที่ผลิตเสร็จแล้ว ให้ใช้ `scene.footage` พร้อม credit และ license.

## ตรวจวิดีโออ้างอิง

ส่ง JSON ที่มี `file` เป็น path ในโปรเจกต์, `analysisAuthorized: true`,
`credit` และ `license` ให้คำสั่ง `reference-check PROJECT_DIR INPUT.json`.
อ่านข้อมูลสูงสุด 120 วินาทีเพื่อให้ค่าประมาณ cut timing, สีตัวอย่าง และ
audio onsets โดยวิเคราะห์ buffer ในหน่วยความจำ. URL HTTPS ที่ยังไม่มีไฟล์
จะส่งต่อให้ Codex ตรวจสิทธิ์และสรุปหลักการ. ระบบไม่ดาวน์โหลดคลิปหรือทำสำเนา
เพลง ลายน้ำ ตัวละคร หรือแบรนด์จากวิดีโออ้างอิง

ดูรูปแบบ Provider ที่ `docs/AI-PROVIDERS-TH.md` และสถานะที่
`docs/V2.0.1-ACCEPTANCE.md`. รอบพัฒนาใช้ `--test-no-media`.

Preset สำหรับ YouTube Shorts ใช้แนวตั้งและแสดงข้อจำกัดความยาว
ตาม [คู่มือ YouTube Shorts](https://support.google.com/youtube/answer/15424877?hl=en).
