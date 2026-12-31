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
    data-auth="URL /exec ของ CMS" data-members="https://cms-v1.datamindsets.net/" data-title="ชื่อเว็บ"></script>
  <script src="assets/js/auth.js" data-auto data-site="newsite"
    data-auth="URL /exec ของ CMS" data-members="https://cms-v1.datamindsets.net/" data-title="ชื่อเว็บ" data-toolbar=".toolbar"></script>
</head>
```
`qrcode.js` วางไว้โฟลเดอร์เดียวกัน `auth.js` จะโหลดเองเมื่อผู้ใช้ตั้ง 2 ชั้น

## ข้อความสำหรับวางใน ChatGPT
ใช้ `docs/prompt-chatgpt-connect-cms.txt` และแนบ `site-gate.js`, `auth.js`, `qrcode.js` ไปด้วย

| ช่องที่ต้องกรอก | ค่า |
| --- | --- |
| URL ไฟล์สถานะ | สอง URL ใน `data-status` ด้านบน คั่นด้วยเครื่องหมาย \| |
| URL ระบบสมาชิก | URL `/exec` ของ CMS |
| URL หน้าผู้ดูแล | https://cms-v1.datamindsets.net/ |
| รหัสเว็บ | รหัสที่ลงทะเบียนใน `SITES` เช่น `newsite` |

ข้อมูลที่ห้ามคนนอกเห็นต้องไม่อยู่ในไฟล์เว็บ เพราะการล็อกอินแบบนี้กั้นเฉพาะหน้าจอ
