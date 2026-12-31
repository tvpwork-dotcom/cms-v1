# DataMindsets Control Center (CMS-v1)

ดูแลผู้ใช้ ระดับสิทธิ์ และการเปิด-ปิดเว็บ Dashboard สุขภาพจากที่เดียว: https://cms-v1.datamindsets.net

| โฟลเดอร์ | เนื้อหา |
| --- | --- |
| `design/` | แบบระบบ แผนย้ายข้อมูล ภาพหน้าจอ |
| `frontend/` | หน้าเว็บ (GitHub Pages) |
| `backend/cms/` | Apps Script ของ CMS ไฟล์สำหรับวางคือ `dist/Code.gs` |
| `backend/legacy/` | ไฟล์สำหรับวางในหลังบ้านเดิมตอนสลับ |
| `docs/` | ติดตั้ง ทดสอบ สลับ ย้อนกลับ ต่อเว็บใหม่ และย้ายเว็บเดิม |
| `migration/old-sites/` | ไฟล์แก้ของเว็บเดิม 4 เว็บ ใช้หลังสลับระบบ |
| `tests/` | ชุดทดสอบด้วยข้อมูลจำลอง |

```
npm ci
npm run demo      # ลองใช้ด้วยข้อมูลจำลองที่ http://localhost:8787
npm test          # หลังบ้าน
npm run test:ui   # หน้าเว็บ ต้องมี Chrome
npm run test:connect # โค้ดเชื่อมเว็บ connect.js
npm run build     # สร้าง dist/Code.gs และ frontend/connect.js
```

ห้ามใส่ PEPPER, token, อีเมลจริง หรือข้อมูลสมาชิกใน repo นี้

พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง
