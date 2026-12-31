# กติกาของ repo นี้
- ห้ามใส่ค่าลับ อีเมลจริง หรือข้อมูลสมาชิกในไฟล์ ทดสอบด้วย @example.com เท่านั้น
- ห้ามแก้หรือทดสอบแม่สะเรียง Version1 (health-checkup-mrh70)
- ห้ามสลับลำดับ `LEGACY_USER_COLS` และห้ามเปลี่ยนข้อความตอบของคำสั่งสมาชิก เว็บเดิมใช้อยู่
- คำสั่งผู้ดูแลใหม่ต้องระบุ `can` และเพิ่มในตารางของ `tests/admin.test.js`
- แก้ `backend/cms/*.gs` แล้วรัน `npm run build` และ `npm test`; แก้หน้าเว็บแล้วรัน `npm run test:ui`
- `frontend/connect.js` และ `dist/Code.gs` สร้างจาก `npm run build` ห้ามแก้ตรง แก้แล้วรัน `npm run test:connect`
- หน้าเว็บห้ามใช้ innerHTML
- การสลับระบบจริงต้องได้รับอนุมัติจากเจ้าของระบบ
