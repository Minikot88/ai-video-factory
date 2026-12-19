# Changelog

## 2.0.1

- เพิ่ม Blender, Remotion และ Manim adapters สำหรับไฟล์ฉากที่ผู้ใช้อนุญาต พร้อม cache fingerprint และหลักฐานรายฉาก
- เพิ่มการตรวจ runtime renderer และ Provider Diagnostics แบบไม่ส่งงานสร้างสื่อ
- จำกัด ComfyUI ให้ส่งกราฟที่เกี่ยวข้องกับ output ที่ระบุ และระบุชนิดผลลัพธ์ Gemini ให้ชัดเจน
- เพิ่ม MFA ภาษาไทยแบบ local พร้อมปรับค่าน้ำหนักและการเปลี่ยนรูปปากตามช่วงหน่วยเสียง

## 2.0.0

- เพิ่ม Universal Studio router, renderer/provider diagnostics และสถานะความสามารถรายหมวด
- เพิ่ม series bible, continuity digest, cross-episode impact และ dialogue turns
- เพิ่ม pixel grids/sprites, editorial visuals, licensed footage, audio analysis และ reference inspection
- คงโมดูลสร้างเสียงและเรนเดอร์เดิม พร้อมทดสอบรุ่นนี้แบบไม่สร้างสื่อ

## 1.2.1

- เชื่อม ComfyUI และ Gemini สำหรับ image generation, text-to-video และ image-to-video เข้ากับ Harness
- เพิ่ม provider-check และ dry run พร้อม capability probe สำหรับ ComfyUI
- นำเข้า phoneme timings ภาษาไทยจาก MFA พร้อมตรวจ SHA-256 ของเสียงต้นฉบับ
- เพิ่มชุด regression และตัวเลือกทดสอบการติดตั้งโดยไม่สร้างสื่อ

## 1.2.0

- เพิ่ม workflow DAG, checkpoint, structured events, pause/resume, budget และ integrity gate รายฉาก
- เพิ่มโหมด product-photo จากภาพจริงพร้อม style bible และหลักฐานที่มาของภาพ
- เพิ่มตัวติดตั้งข้ามแพลตฟอร์มและการตรวจ SHA-256 ใน ZIP
- รักษา renderer, CLI เดิม, format ส่งออก และ cache ของ 1.1.0
