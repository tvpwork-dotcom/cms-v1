/* ---------- ชีตส่วนตัว ---------- */
var book_ = null;
function ss_() {
  if (!book_) {
    var id = props_().getProperty('SPREADSHEET_ID');
    if (!id) throw new Error('ยังไม่ได้รัน setup()');
    book_ = SpreadsheetApp.openById(id);
  }
  return book_;
}
function sheet_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) {
    sh = ss_().insertSheet(name);
    sh.getRange('A:Z').setNumberFormat('@'); // ทุกค่าเป็นข้อความ
    sh.getRange(1, 1, 1, COLS[name].length).setValues([COLS[name]]);
    sh.setFrozenRows(1);
  }
  return sh;
}
function parse_(values, cols) {
  return values.slice(1).filter(function (r) { return r[0] !== ''; }).map(function (r) {
    var o = {};
    cols.forEach(function (k, i) { o[k] = String(r[i] === undefined ? '' : r[i]); });
    return o;
  });
}
/* ค่าดิบของแท็บที่อ่านแล้วในคำขอนี้ ใช้ซ้ำได้จนกว่าจะเขียนหรือได้ล็อกใหม่ (ลดการอ่านชีตซ้ำ) */
var memo_ = {};
function raw_(name) { return memo_[name] || (memo_[name] = sheet_(name).getDataRange().getValues()); }
function rows_(name) { return parse_(raw_(name), COLS[name]); }
/** กันสูตรแทรกในชีต */
function safe_(v) { v = String(v === undefined || v === null ? '' : v); return /^[=+\-@]/.test(v) ? "'" + v : v; }
function line_(o, cols) { return cols.map(function (k) { return safe_(o[k]); }); }
/** เขียนทับทั้งแท็บโดยไม่ล้างก่อน คำขออื่นที่อ่านพร้อมกันจึงไม่เห็นแท็บว่าง */
function put_(sh, cols, list) {
  var before = sh.getLastRow(), more = list.length + 1 - sh.getMaxRows();
  if (more > 0) sh.insertRowsAfter(sh.getMaxRows(), more);
  sh.getRange('A:Z').setNumberFormat('@');
  sh.getRange(1, 1, list.length + 1, cols.length).setValues([cols].concat(list.map(function (o) { return line_(o, cols); })));
  if (before > list.length + 1) sh.getRange(list.length + 2, 1, before - list.length - 1, cols.length).clearContent();
}
function write_(name, list) { delete memo_[name]; put_(sheet_(name), COLS[name], list); }
/** ต้องเรียกภายใต้ locked_ เท่านั้น */
function saveUser_(u) { // เขียนเฉพาะแถวของคนนั้น เวลาจึงไม่เพิ่มตามจำนวนสมาชิก
  var raw = raw_('USERS'), i = 1;
  while (i < raw.length && String(raw[i][0]) !== u.email) i++;
  if (i === raw.length) return;
  delete memo_.USERS;
  sheet_('USERS').getRange(i + 1, 1, 1, COLS.USERS.length).setValues([line_(u, COLS.USERS)]);
}
/** ต่อท้ายหนึ่งแถว ไม่ต้องเขียนทั้งแท็บ */
function append_(name, o) { delete memo_[name]; sheet_(name).appendRow(line_(o, COLS[name])); }
function locked_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('busy');
  memo_ = {}; conf_ = null; // คำขออื่นอาจเขียนไปแล้วระหว่างรอล็อก
  try { return fn(); } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}
/** ประวัติ: เพิ่มอย่างเดียว ห้ามใส่รหัสผ่าน โทเคน หรือค่าลับ */
function audit_(actor, action, target, site, detail) {
  try {
    var sh = sheet_('AUDIT');
    sh.appendRow(line_({ at: stamp_(), actor: actor, action: action, target: target, site: site, detail: String(detail || '').slice(0, 1000) }, COLS.AUDIT));
    if (sh.getLastRow() > AUDIT_KEEP) sh.deleteRows(2, AUDIT_KEEP / 4);
  } catch (e) { console.error('audit ' + e.message); }
}
function recentAudit_() {
  var sh = sheet_('AUDIT'), last = sh.getLastRow(), n = Math.min(last - 1, AUDIT_SHOW);
  if (n < 1) return [];
  return sh.getRange(last - n + 1, 1, n, COLS.AUDIT.length).getValues().reverse().map(function (r) {
    return r.map(function (v) { return Object.prototype.toString.call(v) === '[object Date]' ? Utilities.formatDate(v, 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss') : String(v); });
  });
}

/* ---------- จำกัดจำนวนครั้ง ---------- */
function count_(key) { return Number(CacheService.getScriptCache().get(key) || 0); }
function bump_(key, seconds) { var n = count_(key) + 1; CacheService.getScriptCache().put(key, String(n), seconds); return n; }
function clear_(key) { CacheService.getScriptCache().remove(key); }
function lockValue_(name, range) {
  var n = Number(props_().getProperty(name));
  return n % 1 === 0 && n >= range.min && n <= range.max ? n : range.def;
}
function lockPolicy_() { return { max: lockValue_('LOCK_MAX', LOCK_MAX), minutes: lockValue_('LOCK_MINUTES', LOCK_MINUTES) }; }
function failKey_(email) { return 'fail:' + sha_(email); }
function fail_(email) {
  var p = lockPolicy_();
  if (bump_(failKey_(email), p.minutes * 60) === p.max) audit_('ระบบ', 'lock', email, '', 'ใส่ผิดครบ ' + p.max + ' ครั้ง พัก ' + p.minutes + ' นาที');
}
function isLocked_(email) { return count_(failKey_(email)) >= lockPolicy_().max; }
function lockedMessage_() { return 'ลองผิดหลายครั้ง กรุณารอ ' + lockPolicy_().minutes + ' นาทีแล้วลองใหม่'; }

/* ---------- อีเมล ---------- */
/** โหมดคู่ขนานส่งได้เฉพาะผู้ดูแล เพื่อไม่ให้สมาชิกจริงได้อีเมลจากการทดสอบ */
function mail_(to, subject, body) {
  if (mode_() !== 'live' && !rows_('USERS').some(function (u) { return u.email === to && u.role; })) return false;
  var day = 'MAIL_' + stamp_().slice(0, 10), sent = Number(props_().getProperty(day) || 0);
  if (sent >= MAIL_PER_DAY) return false;
  try { MailApp.sendEmail(to, '[' + APP_NAME + '] ' + subject, body); } catch (e) { return false; }
  props_().setProperty(day, String(sent + 1));
  if (!sent) Object.keys(props_().getProperties()).forEach(function (k) { if (/^MAIL_\d/.test(k) && k !== day) props_().deleteProperty(k); });
  return true;
}
