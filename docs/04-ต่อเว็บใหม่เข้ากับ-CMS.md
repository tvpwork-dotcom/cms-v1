# ต่อเว็บใหม่เข้ากับ CMS

ใช้ได้กับเว็บที่เขียนจากที่ใดก็ได้ รวมถึง ChatGPT เว็บใหม่ใช้ `site-gate.js`, `auth.js`, `qrcode.js` ชุดเดิม
**รุ่น 1.0 ยังเพิ่มเว็บจากหน้า CMS ไม่ได้** ต้องลงทะเบียนเว็บในโค้ดก่อน

## ฝั่ง CMS (ทำครั้งเดียวต่อเว็บ)
1. `backend/cms/1-Config.gs` เพิ่มหนึ่งบรรทัดใน `SITES`
   ```js
   newsite: { name: 'ชื่อเว็บ', url: 'https://ชื่อเว็บ.datamindsets.net/', file: 'site-status-newsite.json' },
   ```
2. `backend/cms/6-Sites.gs` เพิ่มแท็บใน `SITE_TABS` เช่น `newsite: [['home', 'หน้าแรก'], ['report', 'รายงาน']]`
3. `frontend/assets/js/pages.js` เพิ่มไอคอนใน `SITE_LOOK` เช่น `newsite: ['chart', 'pink']`
4. รัน `npm run build` และ `npm test` วาง `dist/Code.gs` แล้ว Deploy เป็น New version ที่ deployment เดิม
5. สร้างไฟล์ `docs/data/site-status-newsite.json` ใน repo health-checkup-2570
   ```json
   {"open": true, "message": "", "updated_at": "", "login_required": true, "hidden_tabs": [], "login_tabs": []}
   ```

ระวัง: สมาชิกที่ตั้งเป็น "ทุกเว็บ" จะเข้าเว็บใหม่ได้ทันที
ก่อนสลับระบบจริง ระบบสมาชิกเดิมยังไม่รู้จักรหัสเว็บใหม่ จึงควรต่อเว็บใหม่หลังสลับ

## ฝั่งเว็บใหม่
```html
<head>
  <script src="assets/js/site-gate.js"
    data-status="https://health-checkup-mhs70.datamindsets.net/data/site-status-newsite.json|https://raw.githubusercontent.com/tvpwork-dotcom/health-checkup-2570/main/docs/data/site-status-newsite.json"
    data-auth="URL /exec ของ CMS" data-title="ชื่อเว็บ" data-credit="ข้อความผู้พัฒนา"></script>
</head>
<body>
  <!-- ท้าย body -->
  <script src="assets/js/qrcode.js"></script>
  <script src="assets/js/auth.js" data-auto data-site="newsite" data-auth="URL /exec ของ CMS" data-title="ชื่อเว็บ" data-toolbar=".toolbar"></script>
</body>
```

## ข้อความสำหรับวางใน ChatGPT
แนบไฟล์ `site-gate.js`, `auth.js`, `qrcode.js` ไปด้วย
```
ปรับเว็บนี้ให้ใช้ระบบสมาชิกและเปิด-ปิดเว็บกลางของฉัน ตามกติกานี้
1. ใช้ไฟล์ที่แนบ site-gate.js, auth.js, qrcode.js วางใน assets/js/ ห้ามแก้เนื้อหาไฟล์
2. โหลด site-gate.js ใน <head> โดยไม่ใช้ defer หรือ async และโหลด qrcode.js กับ auth.js ท้าย <body> ตามตัวอย่างที่ให้
3. ห้ามสร้างระบบล็อกอิน ฐานข้อมูลผู้ใช้ หรือหน้าผู้ดูแลใหม่
4. ให้ทุกแท็บมีรหัสคงที่ตามรายการนี้: [ใส่รหัสและชื่อแท็บ]
5. ก่อนวาดเมนูให้ทำ const t = await window.MSTabs แล้วซ่อนแท็บที่ t.has(รหัส) เป็นจริง และให้แท็บที่ t.needsLogin(รหัส) เป็นจริงแสดงปุ่มเข้าสู่ระบบที่เรียก MSAuth.open("login") แทนเนื้อหา รหัสลูกเขียนแบบ แม่/ลูก
6. ห้ามใส่รหัสผ่าน token หรือข้อมูลรายบุคคลในไฟล์เว็บ
7. ทดสอบสี่กรณี: เปิดปกติ, ปิดเว็บ, บังคับล็อกอิน และปิดบางแท็บ
```

ข้อมูลที่ห้ามคนนอกเห็นต้องไม่อยู่ในไฟล์เว็บ เพราะการล็อกอินแบบนี้กั้นเฉพาะหน้าจอ
