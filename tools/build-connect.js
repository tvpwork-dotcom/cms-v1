// สร้าง frontend/connect.js: ไฟล์เดียวที่เว็บใหม่เรียกบรรทัดเดียว รวม site-gate.js และ auth.js ชุดเดิมโดยไม่แก้ตรรกะ
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, 'connect-src'), out = path.join(__dirname, '../frontend');
const read = (f) => fs.readFileSync(path.join(dir, f), 'utf8');
const MARK = 'var me = document.currentScript;';
const swap = (f) => { const s = read(f); if (s.split(MARK).length !== 2) throw new Error(f + ' เปลี่ยนรูปแบบ'); return s.replace(MARK, 'var me = CMS_TAG;'); };
fs.writeFileSync(path.join(out, 'connect.js'), `/* CMS-v1 connect: เชื่อมเว็บกับหลังบ้านกลางด้วยบรรทัดเดียว วางใน <head> ห้ามใช้ defer หรือ async
 *   <script src="https://cms-v1.datamindsets.net/connect.js" data-site="รหัสเว็บ" data-title="ชื่อเว็บ"></script>
 * ไฟล์นี้สร้างจาก tools/build-connect.js ห้ามแก้ตรงนี้ */
(function () {
'use strict';
var real = document.currentScript, base = real.src.replace(/connect\\.js.*$/, ''), id = real.getAttribute('data-site') || '';
var API = '__API__';
if (!API) { console.error('CMS connect: หลังบ้านยังไม่ได้ตั้งค่า'); return; }
if (!/^[a-z][a-z0-9-]{1,30}$/.test(id)) { console.error('CMS connect: ต้องใส่ data-site'); return; }
var FILES = { v2: 'maesariang-v2', v1: 'maesariang' }, file = 'site-status-' + (FILES[id] || id) + '.json';
// เปิดการเชื่อมต่อไว้ล่วงหน้า หน้าล็อกอินจึงตอบเร็วขึ้น
['https://script.google.com', 'https://script.googleusercontent.com', 'https://health-checkup-mhs70.datamindsets.net'].forEach(function (u) { var l = document.createElement('link'); l.rel = 'preconnect'; l.href = u; l.crossOrigin = ''; document.head.appendChild(l); });
var DEF = { status: 'https://health-checkup-mhs70.datamindsets.net/data/' + file + '|https://raw.githubusercontent.com/tvpwork-dotcom/health-checkup-2570/main/docs/data/' + file,
  auth: API, members: base, admin: base, toolbar: '.toolbar', auto: '' };
// ปุ่มมีหน้าตาพื้นฐานแม้เว็บไม่มีคลาส .btn (:where ไม่ทับสไตล์ของเว็บ)
var look = document.createElement('style'); look.textContent = ':where(#au-in,#au-out,#au-change){display:inline-flex;align-items:center;gap:7px;padding:9px 14px;border:1px solid #E2E8F0;border-radius:9px;background:#fff;color:#1E40AF;font:700 .88rem "Noto Sans Thai",sans-serif;cursor:pointer}'; document.head.appendChild(look);
var CMS_TAG = {
  src: base + 'assets/js/auth.js',
  getAttribute: function (n) { var v = real.getAttribute(n), k = n.replace(/^data-/, ''); return v !== null ? v : Object.prototype.hasOwnProperty.call(DEF, k) ? DEF[k] : null; },
  hasAttribute: function (n) { return n === 'data-auto' ? !real.hasAttribute('data-manual') : real.hasAttribute(n); }
};
${swap('site-gate.js')}
${swap('auth.js').replace('var MSAuth = (function () {', 'window.MSAuth = (function () {')}
/** ช่วยเว็บใหม่: CMS.tabs({แท็บ: ลิงก์หรือปุ่มเมนู}) ซ่อนแท็บที่ปิด และคืนรายการที่ต้อง log in */
window.CMS = { ready: window.MSTabs, login: function () { return window.MSAuth && window.MSAuth.open(); },
  tabs: function (map) { return window.MSTabs.then(function (t) { var need = []; Object.keys(map).forEach(function (k) { if (t.has(k)) map[k].hidden = true; else if (t.needsLogin(k)) need.push(k); }); return need; }); } };
})();
`.replace('__API__', () => (fs.readFileSync(path.join(out, 'config.js'), 'utf8').match(/apiUrl: '([^']*)'/) || [])[1] || ''));
const api = (fs.readFileSync(path.join(out, 'config.js'), 'utf8').match(/apiUrl: '([^']*)'/) || [])[1] || '';
fs.writeFileSync(path.join(out, 'content.js'), read('content.js').replace('__API__', () => api));
console.log('frontend/connect.js frontend/content.js');
