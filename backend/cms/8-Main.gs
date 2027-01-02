/* ---------- จุดรับคำขอ ---------- */
/* ระหว่างหยุดรับการแก้ไข ใช้ได้เฉพาะคำสั่งเหล่านี้ */
var FROZEN_OK = ['ping', 'whoami', 'logout', 'admin.boot', 'content', 'content.file'];

function doGet() {
  return HtmlService.createHtmlOutput('<meta charset="utf-8"><p style="font:16px sans-serif">ระบบบริหารจัดการกลาง เปิดที่ <a target="_top" href="' + setting_('CMS_WEB_URL') + '">' + setting_('CMS_WEB_URL') + '</a></p>').setTitle('CMS-v1');
}
function handle_(q, size) {
  var name = String(q.action), admin = has_(ADMIN_ACTIONS, name) ? ADMIN_ACTIONS[name] : null;
  if (!admin && (!has_(ACTIONS, name) || size > 4000)) throw new Error('bad action');
  if (mode_() === 'frozen' && FROZEN_OK.indexOf(name) < 0) return no_(MSG.frozen);
  loadSites_(!!admin);
  if (!admin) return ACTIONS[name](q);
  var me = staff_(q.session);
  if (!me) return no_(MSG.session, { auth: false });
  if (admin.can && !can_(me, admin.can)) return no_('บทบาทของคุณไม่มีสิทธิ์ทำรายการนี้');
  if (name === 'admin.boot') return admin.run(q, me);
  try { return admin.run(q, me); } finally { forgetWho_(); } // สิทธิ์หรือเว็บอาจเปลี่ยน
}
function doPost(e) {
  var out;
  memo_ = {}; conf_ = null;
  try {
    var body = e && e.postData && e.postData.contents;
    var max = /^\{"action":"admin\.content\.upload"/.test(body || '') ? 14200000 : 60000; // ไฟล์ 10 MB เป็น base64
    if (!body || body.length > max) throw new Error('bad request');
    out = handle_(JSON.parse(body), body.length);
  } catch (err) {
    if (!(err && err.user)) console.error(err && err.message);
    out = no_(err && err.user ? err.message : MSG.error);
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
