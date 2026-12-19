# ตั้งค่า Blender, Remotion และ Manim ใน v2.0.1

เลือก renderer ต่อฉากผ่าน `scene.renderer` ใน `project.json` หรือใช้
`node core/cli.mjs edit-scene PROJECT_DIR SCENE_ID PATCH.json` จากโฟลเดอร์ Skill

| ค่า `id` | ไฟล์และ `entry` | Runtime ที่ติดตั้งไว้แล้ว |
|---|---|---|
| `blender` | `.blend` ที่มี active camera ใช้ scene ปัจจุบัน | `blender` ใน PATH หรือ `AVF_BLENDER_BIN` ชี้ไปยัง executable |
| `remotion` | entry `.tsx` หรือ `.js` และ `entry` เป็น composition ID | Remotion CLI รุ่น 4.0.424 ขึ้นไปในโปรเจกต์ ตั้ง `AVF_REMOTION_CLI` เป็น absolute path ของไฟล์ JavaScript CLI ตาม `bin.remotion` ใน `@remotion/cli/package.json` และ `AVF_REMOTION_BROWSER` เป็น browser executable ที่ติดตั้งแล้ว |
| `manim` | `.py` และ `entry` เป็นชื่อคลาส Scene | Manim Community CLI ที่รองรับ Cairo และ flags ในคู่มือ ตั้ง `AVF_MANIM_BIN` หรือเปิด environment ที่มี `manim` ใน PATH ติดตั้ง LaTeX ใน environment เองหากฉากใช้ `Tex` หรือ `MathTex` |

บน Windows ให้ใช้ absolute path ของ executable `.exe` หรือ PATH โดยใช้
`$env:AVF_BLENDER_BIN = 'C:/path/to/blender.exe'` ถ้าติดตั้งแอปบน macOS
ให้ระบุ executable ภายใน `.app/Contents/MacOS/` และใช้คำสั่ง `export`
เพื่อกำหนดค่า environment บน macOS และ Linux

ตัวอย่าง patch สำหรับอ้างถึงไฟล์ฉากที่มีอยู่แล้ว

```json
{
  "renderer": {
    "id": "manim",
    "file": "assets/lessons/diagram.py",
    "entry": "DiagramScene",
    "assets": ["assets/lessons/diagram-data.json"],
    "credit": "ผู้สร้างฉาก",
    "license": "สิทธิ์ที่ได้รับ",
    "revision": "scene-runtime-1"
  }
}
```

ให้ `file` และ `assets` เป็นไฟล์ภายในโปรเจกต์ สำหรับ Remotion ให้ประกาศ
ไฟล์ import และ public asset ที่ฉากใช้ผ่าน `assets`. สำหรับ Blender ให้แพ็ก
texture ใน `.blend` หรือระบุไฟล์ที่เชื่อมไว้ เพิ่ม `revision` เมื่อเปลี่ยน dependency,
font หรือ config ที่อยู่นอก `assets` เพื่อให้คีย์แคชเปลี่ยนตามฉากนั้น

```text
node core/cli.mjs renderers
node core/cli.mjs provider-check PROJECT_DIR
node core/cli.mjs render PROJECT_DIR --dry-run
```

`FILES_FOUND` ยืนยันว่าพบไฟล์ runtime ตาม path ที่กำหนด `RUNTIME_MISSING`
แสดงส่วนที่ยังต้องตั้งค่า การตรวจนี้ไม่เปิด renderer หรือรันไฟล์ฉาก

เมื่อต้องการเรนเดอร์งานจริงจากชุดไฟล์ที่เชื่อถือได้ ให้ใช้
`node core/cli.mjs render PROJECT_DIR --allow-external-renderers`.
Manim และ Remotion รันโค้ดที่อยู่ในโปรเจกต์ ตรวจโค้ดและสิทธิ์ใช้งานของไฟล์
รวมถึงเงื่อนไขของ Remotion สำหรับลักษณะงานก่อนเรียกใช้ Blender เปิดฉาก
พร้อมปิด auto-execution ของ Python ที่ฝังในไฟล์

Harness เก็บงาน renderer ในโฟลเดอร์ชั่วคราวประจำฉาก ส่งภาพเข้า encoder เดิม
และใช้เสียงพากย์ของโปรเจกต์ คลิปที่สั้นกว่าฉากจะค้างเฟรมสุดท้าย ส่วนคลิปที่ยาวกว่า
จะถูกตัดตามความยาวฉาก ใช้ SRT/VTT เป็นคำบรรยายสำหรับฉากจากโปรแกรมภายนอก
จัดการ rig และการแสดงของตัวละครในไฟล์ authoring ของแต่ละโปรแกรม

เอกสารอ้างอิง [Blender CLI](https://docs.blender.org/manual/en/dev/advanced/command_line/arguments.html),
[Remotion render CLI](https://www.remotion.dev/docs/cli/render),
[Remotion license](https://www.remotion.dev/docs/license),
[Manim CLI](https://docs.manim.community/en/stable/guides/configuration.html).
