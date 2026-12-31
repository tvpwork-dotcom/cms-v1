/* ---------- ย้ายจากระบบสมาชิกเดิม และย้อนกลับ ----------
 * ชีตเดิมถูกอ่านอย่างเดียวจนกว่าเจ้าของจะรัน rollbackExport()
 * แท็บ CMS_LINK ในชีตเดิมใช้ส่งต่อค่านโยบายและบอกขั้นตอน (ไม่มีค่าลับ) */
var LINK_TAB = 'CMS_LINK';
function legacyBook_() {
  var id = setting_('LEGACY_SHEET_ID');
  if (!id) throw new UserError_('ยังไม่ได้ใส่ LEGACY_SHEET_ID ใน Script Properties');
  if (id === setting_('SPREADSHEET_ID')) throw new UserError_('LEGACY_SHEET_ID ต้องเป็นชีตของระบบเดิม ไม่ใช่ชีตของ CMS');
  return SpreadsheetApp.openById(id);
}
function legacyUsers_(book) {
  var sh = book.getSheetByName('USERS');
  if (!sh) throw new UserError_('ไม่พบแท็บ USERS ในชีตเดิม');
  var v = sh.getDataRange().getValues();
  if (LEGACY_USER_COLS.some(function (k, i) { return String(v[0][i]) !== k; })) throw new UserError_('หัวคอลัมน์ของชีตเดิมไม่ตรงกับที่ CMS รู้จัก จึงไม่นำเข้า');
  return parse_(v, LEGACY_USER_COLS);
}
/** นำเข้าบัญชีเดิม รันซ้ำได้: ค่าจากระบบเดิมเป็นหลัก คงบทบาทและเวลาเข้าใช้ของ CMS ไว้ */
function importLegacy_() {
  if (mode_() !== 'parallel') throw new UserError_('นำเข้าได้เฉพาะโหมดคู่ขนาน เพราะจะทับข้อมูลที่ใช้จริง');
  var legacy = legacyUsers_(legacyBook_()), mine = {}, seen = {};
  if (!legacy.length) throw new UserError_('ชีตเดิมไม่มีบัญชี จึงไม่นำเข้า');
  rows_('USERS').forEach(function (u) { mine[u.email] = u; });
  var list = legacy.map(function (l) {
    var c = mine[l.email] || {};
    seen[l.email] = true;
    l.role = c.role || ''; l.last_login = c.last_login || ''; l.webs = c.webs || ''; l.origin = 'legacy';
    if (c.totp && c.totp === l.totp && Number(c.totp_last || 0) > Number(l.totp_last || 0)) l.totp_last = c.totp_last; // รหัสที่ใช้แล้วใช้ซ้ำไม่ได้
    return l;
  });
  // บัญชีที่ถูกลบจากระบบเดิมต้องหายด้วย เหลือไว้เฉพาะบัญชีที่สมัครใน CMS เอง
  var own = Object.keys(mine).filter(function (e) { return !seen[e] && mine[e].origin !== 'legacy'; }).map(function (e) { return mine[e]; });
  write_('USERS', list.concat(own));
  return compareLegacy_();
}
/** เทียบทุกฟิลด์กับชีตเดิม รายงานเฉพาะชื่อฟิลด์ ไม่แสดงค่า */
function compareLegacy_() {
  var legacy = legacyUsers_(legacyBook_()), mine = {}, seen = {}, diff = [], missing = [];
  rows_('USERS').forEach(function (u) { mine[u.email] = u; });
  legacy.forEach(function (l) {
    var c = mine[l.email];
    seen[l.email] = true;
    if (!c) { missing.push(l.email); return; }
    var fields = LEGACY_USER_COLS.filter(function (k) { return k !== 'totp_last' && c[k] !== l[k]; });
    if (fields.length) diff.push({ email: l.email, fields: fields });
  });
  return { at: stamp_(), legacy: legacy.length, same: legacy.length - diff.length - missing.length, diff: diff, missing: missing,
    only_cms: Object.keys(mine).filter(function (e) { return !seen[e]; }) };
}
function readLink_(book) {
  var sh = book.getSheetByName(LINK_TAB), out = {};
  if (sh) sh.getDataRange().getValues().forEach(function (r) { out[String(r[0])] = String(r[1]); });
  return out;
}
function writeLink_(book, o) {
  var sh = book.getSheetByName(LINK_TAB) || book.insertSheet(LINK_TAB);
  sh.clearContents();
  sh.getRange('A:Z').setNumberFormat('@');
  sh.getRange(1, 1, Object.keys(o).length, 2).setValues(Object.keys(o).map(function (k) { return [k, String(o[k])]; }));
}
/** ลายนิ้วมือของ PEPPER ใช้เทียบว่าสองระบบใส่ค่าเดียวกัน (ย้อนกลับเป็นค่าจริงไม่ได้) */
function fingerprint_() { return hash_('cms-link', 'fingerprint').slice(0, 16); }

/* ---------- รันจากตัวแก้ไขเท่านั้น ---------- */
/** ใส่ไอดีชีตเดิมผิดช่อง (SPREADSHEET_ID): ย้ายไป LEGACY_SHEET_ID แล้วให้ setup() สร้างชีตใหม่ ไม่แก้ชีตเดิม */
function untangleSheets_() {
  var id = setting_('SPREADSHEET_ID'), old = setting_('LEGACY_SHEET_ID');
  if (!id) return;
  var sh = SpreadsheetApp.openById(id).getSheetByName('USERS');
  if (!sh) return;
  var head = sh.getDataRange().getValues()[0].map(String);
  if (head.indexOf('role') >= 0 || LEGACY_USER_COLS.some(function (k, i) { return head[i] !== k; })) return; // ชีตของ CMS มีคอลัมน์ role เสมอ
  if (old && old !== id) throw new Error('SPREADSHEET_ID เป็นชีตของระบบเดิม แต่ LEGACY_SHEET_ID เป็นอีกชีต กรุณาตรวจค่าใน Script Properties');
  props_().setProperty('LEGACY_SHEET_ID', id);
  props_().deleteProperty('SPREADSHEET_ID');
  book_ = null; memo_ = {};
  Logger.log('SPREADSHEET_ID เป็นชีตของระบบเดิม ย้ายไปเป็น LEGACY_SHEET_ID แล้ว');
}
/** ครั้งแรก: สร้างชีตส่วนตัว (รันซ้ำได้ ไม่ลบข้อมูล) */
function setup() {
  requireOwnerRun_();
  untangleSheets_();
  if (!setting_('SPREADSHEET_ID')) props_().setProperty('SPREADSHEET_ID', SpreadsheetApp.create('CMS-v1 ฐานข้อมูลสมาชิก (ห้ามแชร์)').getId());
  Object.keys(COLS).forEach(sheet_);
  if (!props_().getProperty('MODE')) props_().setProperty('MODE', 'parallel');
  checkSetup();
}
/** บอกว่ายังขาดค่าใด (ไม่แสดงค่าลับ) */
function checkSetup() {
  requireOwnerRun_();
  ['PEPPER', 'GITHUB_TOKEN', 'LEGACY_SHEET_ID', 'SPREADSHEET_ID'].forEach(function (k) { Logger.log(k + ': ' + (props_().getProperty(k) ? 'ใส่แล้ว' : 'ยังไม่ได้ใส่')); });
  Logger.log('โหมด: ' + mode_());
}
/** นำเข้าบัญชีเดิมครั้งแรก (หลังจากนี้กดในหน้าเว็บได้) */
function importNow() {
  requireOwnerRun_();
  var r = locked_(importLegacy_);
  Logger.log('ระบบเดิม ' + r.legacy + ' บัญชี ตรงกัน ' + r.same + ' ต่างกัน ' + r.diff.length + ' ขาด ' + r.missing.length + ' มีเฉพาะใน CMS ' + r.only_cms.length);
  return r;
}
/** ตั้งบัญชีที่ใช้อีเมลเดียวกับเจ้าของสคริปต์เป็นเจ้าของระบบ (ใช้ครั้งแรกหรือกู้สิทธิ์) */
function makeMeOwner() {
  var me = requireOwnerRun_();
  return locked_(function () {
    var users = rows_('USERS'), u = users.filter(function (x) { return x.email === me; })[0];
    if (!u) throw new Error('ไม่พบบัญชีของอีเมลนี้ ให้ลงทะเบียนที่เว็บแม่สะเรียง Version2 ก่อน แล้วรัน importNow()');
    u.role = 'owner'; u.status = 'ACTIVE';
    if (u.totp_mode === 'off') u.totp_mode = '';
    write_('USERS', users);
    dropSessions_(me);
    audit_(me, 'role', me, '', 'เจ้าของระบบ (จากตัวแก้ไข)');
    Logger.log('ตั้งเป็นเจ้าของระบบแล้ว เข้าสู่ระบบที่หน้า CMS ได้');
    return true;
  });
}
/** สลับมาใช้ CMS จริง: ตรวจทุกข้อก่อน ไม่ผ่านข้อใดจะหยุดโดยไม่เปลี่ยนอะไร */
function goLive() {
  var me = requireOwnerRun_();
  if (mode_() !== 'parallel') throw new Error('ต้องอยู่ในโหมดคู่ขนาน');
  var book = legacyBook_(), link = readLink_(book);
  if (link.state !== 'frozen') throw new Error('ยังไม่ได้รัน cmsFreeze() ในระบบสมาชิกเดิม');
  if (link.fingerprint !== fingerprint_()) throw new Error('PEPPER ไม่ตรงกับระบบเดิม รหัสผ่านเดิมจะใช้ไม่ได้ จึงหยุด');
  var marker = ghRead_([place_(MARKER, false)])[0];
  if (!marker || marker.json.managed_by !== 'cms') throw new Error('ยังไม่ได้รัน cmsSitesOff() ในหลังบ้านข้อมูลเดิม');
  return locked_(function () {
    Logger.log('สำรองชีตเดิม: ' + backup_(book, 'สำรองก่อนสลับ ระบบสมาชิกเดิม'));
    Logger.log('สำรองชีต CMS: ' + backup_(ss_(), 'สำรองก่อนสลับ CMS-v1'));
    var r = importLegacy_();
    if (r.diff.length || r.missing.length) throw new Error('ข้อมูลยังไม่ตรงกัน จึงหยุด');
    if (r.only_cms.length) throw new Error('มีบัญชีทดลองที่สร้างใน CMS ค้างอยู่ ' + r.only_cms.length + ' บัญชี ให้ลบในหน้าผู้ใช้ก่อนสลับ'); // กันบัญชีทดลองกลายเป็นบัญชีจริง
    if (!rows_('USERS').some(function (u) { return u.role === 'owner' && u.status === 'ACTIVE' && u.totp; })) throw new Error('ยังไม่มีเจ้าของระบบที่ตั้ง 2 ชั้นแล้ว');
    props_().setProperties({ REQUIRE_TOTP: link.REQUIRE_TOTP === 'TRUE' ? 'TRUE' : 'FALSE', LOCK_MAX: link.LOCK_MAX, LOCK_MINUTES: link.LOCK_MINUTES });
    // ผู้ที่เข้าสู่ระบบอยู่ใช้ต่อได้ ยกเว้นโหมดผู้ดูแลแบบเดิม
    var sh = book.getSheetByName('SESSIONS'), old = sh ? parse_(sh.getDataRange().getValues(), COLS.SESSIONS) : [];
    old = old.filter(function (s) { return Number(s.expires) > now_() && s.email.indexOf('admin:') !== 0; });
    var have = {}; old.forEach(function (s) { have[s.token_hash] = true; });
    write_('SESSIONS', old.concat(rows_('SESSIONS').filter(function (s) { return !have[s.token_hash]; })));
    writeLink_(book, { state: 'live', at: stamp_() });
    props_().setProperty('MODE', 'live');
    audit_(me, 'golive', '', '', 'บัญชี ' + r.legacy);
    Logger.log('CMS ใช้จริงแล้ว ขั้นต่อไป: รัน cmsForward() ในระบบสมาชิกเดิมทันที');
    return r;
  });
}
/** ย้อนกลับ ขั้นที่ 1: หยุดรับการแก้ไข แล้วส่งบัญชีล่าสุดกลับชีตเดิม */
function rollbackExport() {
  var me = requireOwnerRun_();
  if (mode_() === 'parallel') throw new Error('ยังไม่ได้สลับมาใช้ CMS จึงไม่ต้องย้อนกลับ');
  var book = legacyBook_();
  legacyUsers_(book); // หัวคอลัมน์ต้องตรงก่อนเขียน
  if (['live', 'exported'].indexOf(readLink_(book).state) < 0) throw new Error('ระบบเดิมกลับมาทำงานแล้ว จึงไม่ส่งกลับ เพื่อไม่ให้ทับข้อมูลที่ใหม่กว่า');
  props_().setProperty('MODE', 'frozen');
  return locked_(function () {
    Logger.log('สำรองชีตเดิม: ' + backup_(book, 'สำรองก่อนย้อนกลับ ระบบสมาชิกเดิม'));
    put_(book.getSheetByName('USERS'), LEGACY_USER_COLS, rows_('USERS'));
    put_(book.getSheetByName('SESSIONS'), COLS.SESSIONS, rows_('SESSIONS').filter(function (s) { return s.email.indexOf('admin:') !== 0 && s.site !== CMS; }));
    var r = compareLegacy_();
    if (r.diff.length || r.missing.length || r.only_cms.length) throw new Error('ส่งกลับแล้วแต่ข้อมูลไม่ตรงกัน กรุณาตรวจสำเนาก่อนทำต่อ');
    var p = lockPolicy_();
    writeLink_(book, { state: 'exported', at: stamp_(), fingerprint: fingerprint_(), REQUIRE_TOTP: totpRequired_() ? 'TRUE' : 'FALSE', LOCK_MAX: p.max, LOCK_MINUTES: p.minutes });
    audit_(me, 'rollback', '', '', 'บัญชี ' + r.legacy);
    Logger.log('ส่งกลับแล้ว ' + r.legacy + ' บัญชี ขั้นต่อไป: รัน cmsBack() ในระบบสมาชิกเดิม และ cmsSitesOn() ในหลังบ้านข้อมูลเดิม แล้วรัน backToParallel() ที่นี่');
    return r;
  });
}
/** ย้อนกลับ ขั้นสุดท้าย: CMS กลับเป็นโหมดคู่ขนาน */
function backToParallel() {
  var me = requireOwnerRun_();
  if (readLink_(legacyBook_()).state !== 'legacy') throw new Error('ระบบสมาชิกเดิมยังไม่ได้กลับมาทำงาน (รัน cmsBack() ที่นั่นก่อน)');
  props_().setProperty('MODE', 'parallel');
  audit_(me, 'parallel', '', '', '');
}
