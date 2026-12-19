# การศึกษาต้นทาง

ตรวจ 17 ธันวาคม 2026 ใช้แนวคิดระดับสถาปัตยกรรมและเขียน implementation ใหม่
ไม่มีการคัดลอก source หรือ assets และไม่มี runtime dependency ไปยังทั้งห้าโครงการ

| โครงการและ revision | จุดแข็ง | ข้อจำกัดและแนวทางที่เลือก |
|---|---|---|
| [animated-documentary-toolkit](https://github.com/Thanwisut/animated-documentary-toolkit/tree/054b78854c137a22a092415ccbc14f6ccf54b91c) MIT | ลำดับงานสารคดี Three.js และ Remotion | พึ่ง browser automation สำหรับเสียง จึงใช้ provider API โดยตรง |
| [ai-video-studio](https://github.com/tuila1freelancer/ai-video-studio/tree/000647de7ffc145bc022fcedc52d3b31396f671d) MIT | API และ MCP มีการติดตามต้นทุนและงาน | บริการภายนอกและการเผยแพร่ต้องควบคุมสิทธิ์ จึงใช้คิวในเครื่อง |
| [motion-muse](https://github.com/peichh/motion-muse/tree/cc09f7378e4eda8208d6ceef70996d7cd4d1e57b) MIT | motion graphics และการสร้างเสียงด้วยโค้ด | เครื่องมือหลายตัวและ shell เพิ่มภาระติดตั้ง เลือก SVG และ FFmpeg |
| [HearYourVOICE](https://github.com/killernay/HearYourVOICE/tree/1f39b86d27381836bfa274cd463c2bbf14144a94) MIT | research, script, timeline และชุดส่งออก | ผูกกับ ElevenLabs และทีม agent หลายตัว จึงใช้ orchestrator เดียว |
| [Dashboard-](https://github.com/saksithonsaiyat-png/Dashboard-/tree/58908e9dbdc5c0d1215f914bcf87cb6ffb6c0819) ไม่พบ license | engine แยก motion, audio, VFX และ asset loader | ไม่ใช้โค้ดหรือ GLB เพราะไม่พบสิทธิ์ใช้งาน |

ส่วนที่ซ้ำคือการแบ่งฉาก การสร้างเสียง การตัดต่อ และการส่งออก
ระบบนี้ใช้ project JSON, scene renderer และ cache ชุดเดียว
ข้อจำกัดสำคัญคือ renderer ปัจจุบันใช้ภาพเวกเตอร์ 2D และยังไม่มีระบบ 3D
