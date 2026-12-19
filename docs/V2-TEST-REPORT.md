# Test Report v2.0.0

**Scope** — development only. Baseline v1.2.1 commit b0bef78.
รอบนี้ไม่มีการสร้างสื่อใหม่, การ capture เฟรม, งาน AI generation
หรือการเรียก Paid API.

| รายการ | ผล |
|---|---|
| Unit / integration / mock / workflow dry run | Windows source run 27 ผ่าน, 2 ข้ามตามข้อห้ามที่ห้าม encode fixture |
| ZIP install บน Windows | แตก ZIP และทดสอบในโฟลเดอร์ Skill แยก 27 ผ่าน, 2 ข้ามตามขอบเขต no-media |
| ZIP install บน Linux | ติดตั้งจาก ZIP ที่แตกแล้วใน Docker Linux บนเครื่องนี้ 27 ผ่าน, 2 ข้ามตามขอบเขต no-media |
| Router / schema | หก mixed-brief cases, platform/aspect, visual schema, แบบแผนที่, สมการ, กราฟและสนามฟุตบอล |
| Series / cache / resume | revision conflict, cast identities, cross-episode invalidation, deterministic scene cache key, pause → resume |
| Reference / media providers | mock ตรวจ HTTP contract และ FFmpeg argv; reference URL ไม่มีการดาวน์โหลด; cloud guard บล็อก transport ที่ไม่ได้อนุมัติ |
| Windows WebGL | Chrome headless สร้าง Three.js context และรายงาน Radeon RX 9060 XT; ไม่มี frame capture |
| Existing renderer regression | ถอดรหัส Kurokami v1.2.0 ที่มีอยู่เดิมทั้ง 4 ไฟล์ไปยัง null sink; แต่ละไฟล์มี 1,800 เฟรม, −16.57 LUFS และ −2.04 dBTP |
| Dependency audit | npm audit รายงาน 0 known npm advisories. ไม่ใช่การ scan FFmpeg หรือ browser |
| macOS | UNVERIFIED runtime; ตรวจ lockfile และเส้นทาง installer เท่านั้น |

ใช้ `npm run test:no-media` ในโฟลเดอร์ source. สำหรับชุด ZIP ใช้
`node scripts/install.mjs install --test-no-media` และทดสอบในโฟลเดอร์
Skill แยกให้ manifest ตรวจครบ. ZIP ไม่ประกอบด้วย output หรือ fixture สื่อ.

ดู Capability Matrix สำหรับงานที่เป็น PARTIAL, BLOCKED หรือ UNVERIFIED
และดู Source Analysis สำหรับผลตรวจ revision และ license ทั้ง 48 แหล่ง.
