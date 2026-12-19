# Harness v1.2.0

หนึ่ง CLI สร้าง DAG จากโปรเจกต์และรายการฉาก Interpret → Capabilities → Research
ก่อนแยก Creative และ Script แล้วสร้าง Storyboard และ Scene Plan. แต่ละฉากมี
Assets → Voice → Motion → Quality → Repair และผลจากฉากทั้งหมดไปที่ Audio Mix
→ Render → Final Quality → Export. Codex เป็นผู้ทำวิจัยและวางแผนเชิงเนื้อหา
ในขั้น host; ตัว CLI ตรวจ metadata และจัดคิวงานตามแผนที่ได้รับ

Project JSON เป็นบริบทถาวร ประกอบกับ project-manifest.json, Style Bible,
source claims, และ storyboard. Checkpoint เก็บสถานะ Input, Dependencies,
Output, Validation, Attempts และ Error Code แยกตาม task. events.ndjson
เก็บเหตุการณ์ตามเวลาโดยไม่บันทึก API key, prompt หรือผลลัพธ์ provider แบบดิบ

ใช้ `render PROJECT_DIR --stop-after=scene-1:repair` เพื่อหยุดที่ checkpoint
และ `resume PROJECT_DIR` พร้อม options เดิม. หลังโปรเซสถูกฆ่าคำสั่ง resume
ตรวจ PID ของ lock เดิมก่อนยึดคืน และอนุญาตให้ขั้นตอน local ที่ถูกตัดกลางงาน
เริ่มใหม่ได้หนึ่งครั้ง. งาน TTS ที่อาจมีค่าใช้จ่ายไม่เริ่มซ้ำเมื่อสถานะคำขอไม่แน่ชัด
เปลี่ยนแผนแล้วให้เริ่ม render ใหม่เพื่อสร้าง workflow fingerprint ใหม่
ฉากที่ผ่านตรวจ checksum ยังใช้ cache เดิม

`--jobs=1..4` จำกัดงานที่พร้อมกันใน pipeline เดียว; Three.js ใช้ browser
หนึ่งฉากต่อครั้ง. จำนวน thread สำหรับ encode แบ่งตาม logical CPU.
`--cache-mib=N` เป็นเพดานตรวจขนาดไฟล์สะสมก่อนเริ่มฉากถัดไป ไม่ใช่ disk quota
ระดับระบบปฏิบัติการ. FFmpeg มี timeout 5 นาทีต่อ invocation. ยังไม่มี hard
limits สำหรับ RAM และ VRAM. อะแดปเตอร์ WebGL ลอง SwiftShader เมื่อการเปิด
browser/WebGL ล้มเหลวตามเงื่อนไขที่ตรวจได้

TTS แบบฟรีจำกัดจำนวนคำขอด้วย `--free-calls=N` และจำนวน retries ด้วย
`--retries=0..2`. แบบคิดเงินต้องมี authorization, credentials,
`--allow-paid --paid-calls=N` และไม่มี fallback ไป paid provider.
ระบบจำกัดที่จำนวนคำขอและไม่ประเมินราคาเป็นสกุลเงิน.
สำหรับ offline render ที่ไม่มี cached voice ใช้ project provider `file`
หรือกำหนด `fallbackAudioFile` ให้เป็นไฟล์บทพากย์ทดแทนที่ผู้ใช้ตรวจแล้ว

การตรวจอัตโนมัติครอบคลุม checksum, decoder, ขนาด, frame count, FPS,
ช่วงภาพดำ, LUFS และ true peak. การตรวจ AI เช่น visual semantics,
logo distortion, ความถูกต้องของข้ออ้าง และการออกเสียง ต้องใช้ host
หรือผู้ตรวจที่เข้าถึงสื่อ. Photoreal generation และ video generation
ปรากฏใน registry เป็น unavailable ใน standalone CLI. Photo renderer
ใช้ภาพถ่ายติดสิทธิ์จากผู้ใช้พร้อม checksum, crop-safe motion และ provenance
