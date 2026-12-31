/* ===== 1-Config.gs ===== */
/**
 * ระบบหลังบ้านกลาง CMS-v1 (Google Apps Script + Google Sheets ส่วนตัว)
 * ค่าลับอยู่ใน Script Properties เท่านั้น ห้ามใส่ในไฟล์นี้ ใน repo หรือในแชต
 *   PEPPER             ต้องเป็นค่าเดียวกับระบบสมาชิกเดิม (เจ้าของใส่เอง)
 *   GITHUB_TOKEN       เขียนไฟล์สถานะเว็บ (เจ้าของใส่เอง)
 *   LEGACY_SHEET_ID    ไอดีชีตสมาชิกเดิม (เจ้าของใส่เอง)
 *   SPREADSHEET_ID     setup() สร้างให้
 *   MODE               parallel (คู่ขนาน) | live (ใช้จริง) | frozen (หยุดรับการแก้ไขชั่วคราว)
 */
var APP_NAME = 'Dashboard HEALTH CHECKUP 2570 อำเภอแม่สะเรียง'; // ชื่อในอีเมล คงตามระบบเดิม
var CMS_VERSION = '1.0.0';
var DEFAULTS = {
  CMS_WEB_URL: 'https://cms-v1.datamindsets.net/',
  STATUS_REPO: 'tvpwork-dotcom/health-checkup-2570',
  STATUS_BRANCH: 'main',
  SANDBOX_REPO: 'tvpwork-dotcom/cms-v1',
  SANDBOX_BRANCH: 'main'
};
/* เว็บที่ใช้ระบบสมาชิกชุดนี้ (รหัสเดิม) และชื่อไฟล์สถานะเดิมของแต่ละเว็บ; locked = ระงับอยู่ ห้ามแก้จาก CMS */
var SITES = {
  province: { name: 'จังหวัดแม่ฮ่องสอน', url: 'https://health-checkup-mhs70.datamindsets.net/', file: 'site-status-province.json' },
  v2: { name: 'แม่สะเรียง Version2', url: 'https://health-checkup-mrh70-v2.datamindsets.net/', file: 'site-status-maesariang-v2.json' },
  statement: { name: 'ชดเชย-stm-uc-mhs-v1', url: 'https://mishosp-stm-uc-mrh.datamindsets.net/', file: 'site-status-statement.json' },
  v1: { name: 'แม่สะเรียง Version1', url: 'https://health-checkup-mrh70.datamindsets.net/', file: 'site-status-maesariang.json', locked: true }
};
/* คอลัมน์ของระบบสมาชิกเดิม ห้ามสลับลำดับ เพราะใช้นำเข้าและส่งกลับตอนย้อนระบบ */
var LEGACY_USER_COLS = ['email', 'first', 'last', 'position', 'org', 'status', 'salt', 'hash', 'created_at', 'approved_at', 'reset_hash', 'reset_expires', 'totp', 'totp_pending', 'totp_last', 'totp_mode', 'sites', 'temp_salt', 'temp_hash', 'temp_expires'];
var COLS = {
  USERS: LEGACY_USER_COLS.concat(['role', 'last_login', 'origin']),
  SESSIONS: ['token_hash', 'email', 'expires', 'site'],
  AUDIT: ['at', 'actor', 'action', 'target', 'site', 'detail']
};
/* ระดับผู้ใช้ (RBAC): ให้สิทธิ์เท่าที่จำเป็นต่อหน้าที่ บัญชีเดิมที่ไม่มีระดับ = สมาชิก */
var PERMS = {
  'users.view': 'ดูรายชื่อผู้ใช้', 'users.manage': 'เพิ่ม อนุมัติ แก้ไข ปิด และลบสมาชิก',
  'sites.view': 'ดูสถานะเว็บและแท็บ', 'sites.manage': 'เปิด-ปิดเว็บและตั้งสิทธิ์แท็บ', 'sites.enter': 'เข้าดูเว็บในฐานะผู้ดูแล',
  'audit.view': 'ดูประวัติทั้งหมด', 'roles.manage': 'กำหนดระดับผู้ใช้ และจัดการบัญชีผู้ดูแล', 'policy.manage': 'แก้นโยบายความปลอดภัย', 'system.manage': 'ย้าย นำเข้า และสำรองข้อมูล'
};
var ROLES = {
  owner: { name: 'เจ้าของระบบ', about: 'รับผิดชอบทั้งระบบ', can: Object.keys(PERMS) },
  admin: { name: 'ผู้ดูแลระบบ', about: 'ดูแลทั้งสมาชิกและเว็บไซต์', can: ['users.view', 'users.manage', 'sites.view', 'sites.manage', 'sites.enter', 'audit.view'] },
  user_admin: { name: 'ผู้ดูแลผู้ใช้', about: 'ดูแลสมาชิกอย่างเดียว', can: ['users.view', 'users.manage', 'audit.view'] },
  site_admin: { name: 'ผู้ดูแลเว็บ', about: 'ดูแลเว็บและแท็บอย่างเดียว ไม่เห็นรายชื่อสมาชิก', can: ['sites.view', 'sites.manage', 'sites.enter'] },
  auditor: { name: 'ผู้ตรวจสอบ', about: 'ดูได้ทุกส่วน แต่แก้ไม่ได้', can: ['users.view', 'sites.view', 'audit.view'] }
};
function can_(u, perm) { return !!u && has_(ROLES, u.role) && ROLES[u.role].can.indexOf(perm) >= 0; }
function roleName_(role) { return has_(ROLES, role) ? ROLES[role].name : 'สมาชิก'; }
var CMS = 'cms'; // รหัสเว็บของหน้าหลังบ้านนี้
var SESSION_MS = 12 * 3600000, CMS_SESSION_MS = 8 * 3600000, RESET_MS = 30 * 60000, TICKET_SECONDS = 600, ROUNDS = 1000;
var LOCK_MAX = { def: 5, min: 3, max: 10 }, LOCK_MINUTES = { def: 15, min: 3, max: 60 };
var MAX_PENDING = 200, REGISTER_PER_HOUR = 30, RESET_PER_HOUR = 3, MAIL_PER_DAY = 60;
var AUDIT_KEEP = 20000, AUDIT_SHOW = 300;
var MSG = {
  login: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง หรือบัญชียังไม่ได้รับอนุมัติ',
  registered: 'รับคำขอแล้ว เมื่อผู้ดูแลอนุมัติ ระบบจะแจ้งทางอีเมล',
  forgot: 'ถ้าอีเมลนี้มีบัญชีที่ใช้งานได้ ระบบส่งลิงก์ตั้งรหัสผ่านใหม่ให้แล้ว ลิงก์ใช้ได้ 30 นาที',
  forgotTemp: 'ถ้าอีเมลนี้มีบัญชีที่ใช้งานได้ ระบบส่งรหัสผ่านชั่วคราวให้แล้ว ใช้ได้ภายใน 30 นาที',
  newPassword: 'กรุณาตั้งรหัสผ่านใหม่ก่อนเข้าใช้ (ถ้าหน้านี้ไม่มีช่องตั้งรหัส ให้เข้าสู่ระบบที่เว็บแม่สะเรียง Version2)',
  badTicket: 'หมดเวลาตั้งรหัสใหม่ กรุณาเข้าสู่ระบบด้วยรหัสชั่วคราวอีกครั้ง',
  badReset: 'ลิงก์ตั้งรหัสผ่านใช้ไม่ได้หรือหมดอายุ กรุณาขอลิงก์ใหม่',
  policy: 'รหัสผ่านต้องยาว 8-64 ตัว ใช้ตัวอักษรอังกฤษและตัวเลขเท่านั้น มีตัวใหญ่อย่างน้อย 1 ตัวเล็กอย่างน้อย 1 และตัวเลขอย่างน้อย 6 ตัว',
  denied: 'บัญชีนี้ไม่ได้รับสิทธิ์ใช้เว็บไซต์นี้ กรุณาติดต่อผู้ดูแลระบบ',
  session: 'กรุณาเข้าสู่ระบบใหม่',
  needCode: 'กรอกรหัส 6 หลักจากแอป Google Authenticator',
  badCode: 'รหัส 6 หลักไม่ถูกต้องหรือหมดอายุ กรุณารอรหัสใหม่แล้วลองอีกครั้ง',
  needSetup: 'ผู้ดูแลกำหนดให้ใช้การยืนยันตัวตน 2 ชั้น เพิ่มบัญชีในแอป Google Authenticator แล้วกรอกรหัส 6 หลัก',
  error: 'ระบบขัดข้อง กรุณาลองใหม่',
  frozen: 'ระบบสมาชิกกำลังปรับปรุงชั่วคราว กรุณาลองใหม่ในอีกสักครู่'
};

function props_() { return PropertiesService.getScriptProperties(); }
function setting_(k) { return props_().getProperty(k) || DEFAULTS[k] || ''; }
function mode_() { var m = props_().getProperty('MODE'); return m === 'live' || m === 'frozen' ? m : 'parallel'; }
function has_(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function now_() { return Date.now(); }
function stamp_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss'); }
function siteKey_(v) { return String(v) === CMS || has_(SITES, String(v)) ? String(v) : ''; }
function siteUrl_(site) { return site === CMS ? setting_('CMS_WEB_URL') : has_(SITES, String(site)) ? SITES[site].url : SITES.v2.url; }

/** ฟังก์ชันที่รันได้เฉพาะเจ้าของสคริปต์จากตัวแก้ไข */
function requireOwnerRun_() {
  var me = '', owner = '';
  try {
    me = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
    owner = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
  } catch (e) { me = ''; }
  if (!me || me !== owner) throw new Error('รันได้เฉพาะเจ้าของสคริปต์จากตัวแก้ไข');
  return me;
}

/* ===== 2-Store.gs ===== */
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
function rows_(name) { return parse_(sheet_(name).getDataRange().getValues(), COLS[name]); }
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
function write_(name, list) { put_(sheet_(name), COLS[name], list); }
/** ต้องเรียกภายใต้ locked_ เท่านั้น */
function saveUser_(u) { write_('USERS', rows_('USERS').map(function (x) { return x.email === u.email ? u : x; })); }
function locked_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw new Error('busy');
  try { return fn(); } finally { lock.releaseLock(); }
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

/* ===== 3-Crypto.gs ===== */
/* พอร์ตจากระบบสมาชิกเดิมโดยไม่เปลี่ยนวิธีคำนวณ บัญชี รหัสผ่าน และ 2 ชั้นเดิมจึงใช้ต่อได้ */
/* ---------- รหัสผ่านและโทเคน ---------- */
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function random_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }
function sha_(text) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)); }
function hash_(password, salt) {
  var pepper = props_().getProperty('PEPPER');
  if (!pepper) throw new Error('ยังไม่ได้ใส่ PEPPER');
  var h = salt;
  for (var i = 0; i < ROUNDS; i++) h = hex_(Utilities.computeHmacSha256Signature(h + '|' + password, pepper, Utilities.Charset.UTF_8));
  return h;
}
function same_(a, b) {
  var d = a.length ^ b.length;
  for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return d === 0;
}
function goodPassword_(p) {
  return typeof p === 'string' && /^[A-Za-z0-9]{8,64}$/.test(p) && /[A-Z]/.test(p) && /[a-z]/.test(p) && (p.match(/[0-9]/g) || []).length >= 6;
}
function setPassword_(u, password) { u.salt = random_(); u.hash = hash_(password, u.salt); clearTemp_(u); }

function clearTemp_(u) { u.temp_salt = ''; u.temp_hash = ''; u.temp_expires = ''; }
/** 12 ตัว: ตัวใหญ่ 3 ตัวเล็ก 3 ตัวเลข 6 สลับตำแหน่ง ไม่ใช้ตัวที่สับสน (0 O 1 l I) */
function tempPassword_() {
  var r = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, random_() + random_(), Utilities.Charset.UTF_8)
    .concat(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, random_() + random_(), Utilities.Charset.UTF_8))
    .map(function (b) { return b & 255; });
  var n = 0, out = [];
  [['ABCDEFGHJKLMNPQRSTUVWXYZ', 3], ['abcdefghijkmnpqrstuvwxyz', 3], ['23456789', 6]].forEach(function (set) {
    for (var i = 0; i < set[1]; i++) out.push(set[0].charAt(r[n++] % set[0].length));
  });
  for (var i = out.length - 1; i > 0; i--) { var j = r[n++] % (i + 1), t = out[i]; out[i] = out[j]; out[j] = t; }
  return out.join('');
}
/** เก็บเฉพาะ hash แล้วส่งรหัสทางอีเมล รหัสเดิมยังใช้ได้จนกว่าจะตั้งรหัสใหม่ */
function sendTemp_(users, u, site) {
  var password = tempPassword_();
  u.temp_salt = random_(); u.temp_hash = hash_(password, u.temp_salt); u.temp_expires = String(now_() + RESET_MS);
  write_('USERS', users);
  return mail_(u.email, 'รหัสผ่านชั่วคราว', 'รหัสผ่านชั่วคราว: ' + password + '\n\nใช้ได้ภายใน 30 นาที เข้าสู่ระบบแล้วต้องตั้งรหัสผ่านใหม่ทันที\n' + siteUrl_(site) +
    '\n\nถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้ ห้ามส่งรหัสนี้ให้ผู้อื่น');
}
/* ---------- ยืนยันตัวตน 2 ชั้น (TOTP ตาม RFC 6238: SHA-1, 6 หลัก, 30 วินาที) ---------- */
var B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', TOTP_STEP = 30;
function signed_(b) { b &= 255; return b > 127 ? b - 256 : b; }
function totpRequired_() { return props_().getProperty('REQUIRE_TOTP') === 'TRUE'; }
/** บัญชีนี้ต้องใช้ 2 ชั้นหรือไม่ (ค่ารายคนมาก่อนค่ารวม) ผู้ดูแลทุกคนบังคับเสมอ */
function needsTotp_(u) { return !!u.role || u.totp_mode === 'on' || (u.totp_mode !== 'off' && totpRequired_()); }
function newSecret_() {
  var h = random_(), out = [];
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + random_(), Utilities.Charset.UTF_8);
  for (var i = 0; i < 20; i++) out.push(d[i] & 255);
  return out;
}
function base32_(bytes) {
  var bits = 0, value = 0, out = '';
  for (var i = 0; i < bytes.length; i++) {
    value = ((value << 8) | (bytes[i] & 255)) & 0xfff; bits += 8;
    while (bits >= 5) { out += B32.charAt((value >>> (bits - 5)) & 31); bits -= 5; }
  }
  return bits ? out + B32.charAt((value << (5 - bits)) & 31) : out;
}
/* เก็บรหัสลับในชีตแบบเข้ารหัสด้วยค่าลับใน Script Properties */
function mask_(nonce, bytes) {
  var key = Utilities.computeHmacSha256Signature('totp|' + nonce, props_().getProperty('PEPPER'), Utilities.Charset.UTF_8);
  return bytes.map(function (b, i) { return (b ^ key[i]) & 255; });
}
function seal_(bytes) { var nonce = random_(); return nonce + '.' + hex_(mask_(nonce, bytes)); }
function open_(sealed) {
  var p = String(sealed || '').split('.'), bytes = [];
  if (p.length !== 2) return null;
  for (var i = 0; i < p[1].length; i += 2) bytes.push(parseInt(p[1].substr(i, 2), 16));
  return mask_(p[0], bytes);
}
function totpAt_(secret, counter) {
  var msg = [], c = counter;
  for (var i = 7; i >= 0; i--) { msg[i] = signed_(c % 256); c = Math.floor(c / 256); }
  var h = Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_1, msg, secret.map(signed_));
  var o = h[h.length - 1] & 15;
  var n = ((h[o] & 127) * 16777216) + ((h[o + 1] & 255) * 65536) + ((h[o + 2] & 255) * 256) + (h[o + 3] & 255);
  return ('00000' + (n % 1000000)).slice(-6);
}
/** ตรวจรหัส (คลาดได้ 1 ช่วง) รหัสที่ใช้แล้วใช้ซ้ำไม่ได้; ผ่านจะบันทึกลง u.totp_last */
function checkCode_(u, sealed, code) {
  var secret = open_(sealed);
  code = String(code || '').replace(/\s/g, '');
  if (!secret || !/^[0-9]{6}$/.test(code)) return false;
  var t = Math.floor(now_() / 1000 / TOTP_STEP), used = Number(u.totp_last || 0);
  for (var d = -1; d <= 1; d++) {
    if (t + d > used && same_(totpAt_(secret, t + d), code)) { u.totp_last = String(t + d); return true; }
  }
  return false;
}
/** รหัสลับรอยืนยัน (คงเดิมจนกว่าจะยืนยันสำเร็จ) พร้อมลิงก์สำหรับ QR */
function pendingSetup_(u) {
  if (!open_(u.totp_pending)) u.totp_pending = seal_(newSecret_());
  var secret = base32_(open_(u.totp_pending)), issuer = 'HealthCheckup-MaeSariang';
  return { secret: secret, uri: 'otpauth://totp/' + issuer + ':' + encodeURIComponent(u.email) + '?secret=' + secret + '&issuer=' + issuer };
}
function enable_(u) { u.totp = u.totp_pending; u.totp_pending = ''; }
function clearTotp_(u) { u.totp = ''; u.totp_pending = ''; u.totp_last = ''; }

/** รันจากตัวแก้ไขเพื่อตรวจว่าการคำนวณรหัสบน Google ตรงกับค่าทดสอบของ RFC 6238 */
function totpSelfTest() {
  var key = '12345678901234567890'.split('').map(function (c) { return c.charCodeAt(0); });
  var ok = totpAt_(key, 1) === '287082' && totpAt_(key, 37037036) === '081804' && open_(seal_(key)).join() === key.join();
  Logger.log(ok ? 'TOTP ถูกต้อง' : 'TOTP ผิดพลาด');
  return ok;
}


/* ===== 4-Members.gs ===== */
/* ---------- คำสั่งสมาชิก: ชื่อคำสั่ง ฟิลด์ และคำตอบเหมือนระบบเดิม เว็บเดิมจึงไม่ต้องแก้ ---------- */
function text_(v) { return String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim(); }
function emailOf_(v) {
  var e = text_(v).toLowerCase();
  return e.length <= 254 && /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/.test(e) ? e : '';
}
function ok_(extra) { var o = { ok: true }; Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; }); return o; }
function no_(message, extra) { var o = ok_(extra); o.ok = false; o.message = message; return o; }
function fullName_(u) { return (u.first + ' ' + u.last).trim(); }

/* ---------- ช่วงเข้าใช้ ---------- */
/** เว็บที่สมาชิกใช้ได้ (sites ว่าง = ทุกเว็บ); หน้าหลังบ้านนี้เข้าได้เฉพาะผู้มีบทบาทผู้ดูแล */
function allowed_(u, site) {
  if (site === CMS) return has_(ROLES, u.role);
  return !u.sites || (!!site && u.sites.split(',').indexOf(site) >= 0);
}
function newSession_(email, site) {
  var token = random_();
  var list = rows_('SESSIONS').filter(function (s) { return Number(s.expires) > now_(); });
  list.push({ token_hash: sha_(token), email: email, expires: String(now_() + (site === CMS ? CMS_SESSION_MS : SESSION_MS)), site: site || '' });
  write_('SESSIONS', list);
  return token;
}
function dropSessions_(email, keepHash) {
  write_('SESSIONS', rows_('SESSIONS').filter(function (s) { return (s.email !== email && s.email !== 'admin:' + email) || s.token_hash === keepHash; }));
}
function session_(token) {
  if (typeof token !== 'string' || !token) return null;
  var h = sha_(token);
  return rows_('SESSIONS').filter(function (x) { return x.token_hash === h && Number(x.expires) > now_(); })[0] || null;
}
function active_(email) { return rows_('USERS').filter(function (u) { return u.email === email && u.status === 'ACTIVE'; })[0] || null; }
/** คืนผู้ใช้ของโทเคน หรือ null */
function sessionUser_(token) {
  var s = session_(token);
  if (!s) return null;
  if (s.email.indexOf('admin:') === 0) { // เข้าดูเว็บในฐานะผู้ดูแล: ตรวจบทบาทล่าสุดทุกครั้ง
    var a = active_(s.email.slice(6));
    return can_(a, 'sites.enter') ? { email: s.email, first: 'ผู้ดูแลระบบ', last: '', admin: true } : null;
  }
  var u = active_(s.email);
  return u && allowed_(u, s.site) ? u : null;
}
/** คำสั่งของสมาชิกที่ต้องยืนยันรหัสผ่านซ้ำ (skipPassword = ยืนยันด้วยรหัส 6 หลักแทน) แล้วบันทึกผู้ใช้ */
function secured_(q, fn, skipPassword) {
  var me = sessionUser_(q.session);
  if (!me) return no_(MSG.session, { auth: false });
  if (me.admin) return no_('บัญชีผู้ดูแลเข้าด้วย Gmail ไม่ต้องตั้งค่านี้');
  if (isLocked_(me.email)) return no_(lockedMessage_());
  return locked_(function () {
    var u = active_(me.email);
    if (!u) return no_(MSG.session, { auth: false });
    if (!skipPassword && !same_(hash_(String(q.password || '').slice(0, 64), u.salt), u.hash)) { fail_(u.email); return no_('รหัสผ่านไม่ถูกต้อง'); }
    var out = fn(u);
    saveUser_(u);
    return out;
  });
}

var ACTIONS = {
  ping: function () { return ok_({ mode: mode_(), version: CMS_VERSION }); },
  register: function (q) {
    var email = emailOf_(q.email), u = { first: text_(q.first), last: text_(q.last), position: text_(q.position), org: text_(q.org) };
    if (!email || Object.keys(u).some(function (k) { return !u[k] || u[k].length > 100; })) return no_('กรุณากรอกข้อมูลให้ครบและถูกต้อง');
    if (!goodPassword_(q.password)) return no_(MSG.policy);
    if (bump_('register', 3600) > REGISTER_PER_HOUR) return no_('มีคำขอจำนวนมาก กรุณาลองใหม่ภายหลัง');
    return locked_(function () {
      var users = rows_('USERS');
      u.email = email; u.status = 'PENDING'; u.created_at = stamp_(); u.origin = 'cms';
      setPassword_(u, q.password); // คำนวณเสมอ เพื่อไม่ให้เวลาตอบบอกว่าอีเมลมีบัญชีหรือไม่
      var exists = users.some(function (x) { return x.email === email; });
      if (!exists && users.filter(function (x) { return x.status === 'PENDING'; }).length < MAX_PENDING) {
        users.push(u);
        write_('USERS', users);
        audit_(email, 'register', email, siteKey_(q.site), '');
        if (bump_('notify', 3600) <= 5) users.forEach(function (a) {
          if (a.status === 'ACTIVE' && can_(a, 'users.manage')) mail_(a.email, 'มีคำขอลงทะเบียนใหม่', 'มีผู้ลงทะเบียนรออนุมัติ เปิดหลังบ้านเพื่อตรวจสอบ ' + setting_('CMS_WEB_URL'));
        });
      }
      return ok_({ message: MSG.registered });
    });
  },
  login: function (q) {
    var email = emailOf_(q.email);
    if (isLocked_(email)) return no_(lockedMessage_());
    return locked_(function () {
      var u = rows_('USERS').filter(function (x) { return x.email === email; })[0];
      var good = same_(hash_(String(q.password || '').slice(0, 64), u ? u.salt : 'none'), u ? u.hash : '-');
      // รหัสหลักผิดคำนวณรหัสชั่วคราวเสมอ เพื่อให้เวลาตอบไม่บอกว่าบัญชีไหนขอรีเซ็ตไว้
      var temp = false;
      if (!good) {
        var live = !!u && !!u.temp_hash && Number(u.temp_expires) > now_();
        temp = same_(hash_(String(q.password || '').slice(0, 64), live ? u.temp_salt : 'none'), live ? u.temp_hash : '-');
      }
      if (!(good || temp) || !u || u.status !== 'ACTIVE') { fail_(email); return no_(MSG.login); }
      if (u.totp && (u.role || u.totp_mode !== 'off')) { // ผู้ดูแลข้าม 2 ชั้นไม่ได้ แม้ตั้งรายคนเป็นไม่ต้องใช้
        if (!q.code) return no_(MSG.needCode, { need: 'totp' });
        if (!checkCode_(u, u.totp, q.code)) { fail_(email); return no_(MSG.badCode, { need: 'totp' }); }
        saveUser_(u); // จำช่วงรหัสที่ใช้แล้วทันที ใช้ซ้ำไม่ได้
      } else if (needsTotp_(u)) {
        var setup = pendingSetup_(u);
        if (!q.code || !checkCode_(u, u.totp_pending, q.code)) {
          if (q.code) fail_(email);
          saveUser_(u);
          return no_(q.code ? MSG.badCode : MSG.needSetup, { need: 'setup', secret: setup.secret, uri: setup.uri });
        }
        enable_(u);
        saveUser_(u);
        audit_(email, 'totp_on', email, '', '');
        mail_(email, 'เปิดการยืนยันตัวตน 2 ชั้นแล้ว', 'บัญชีของคุณใช้รหัสจาก Google Authenticator แล้ว ถ้าไม่ใช่คุณ กรุณาแจ้งผู้ดูแลระบบ');
      }
      clear_(failKey_(email));
      if (temp) { // ยังไม่ออกโทเคนเข้าใช้จนกว่าจะตั้งรหัสใหม่
        var ticket = random_();
        CacheService.getScriptCache().put('change:' + sha_(ticket), JSON.stringify([email, u.temp_hash]), TICKET_SECONDS);
        return no_(MSG.newPassword, { need: 'newpassword', ticket: ticket });
      }
      clearTemp_(u); // จำรหัสเดิมได้ = ยกเลิกรหัสชั่วคราว
      // บอกเรื่องสิทธิ์หลังยืนยันตัวตนครบแล้วเท่านั้น
      var site = siteKey_(q.site), can = allowed_(u, site);
      if (can) u.last_login = stamp_();
      saveUser_(u);
      if (!can) { audit_(email, 'denied', email, site, ''); return no_(MSG.denied); }
      audit_(email, 'login', email, site, '');
      return ok_({ session: newSession_(email, site), name: u.first + ' ' + u.last });
    });
  },
  newpassword: function (q) {
    if (!goodPassword_(q.password)) return no_(MSG.policy);
    var key = 'change:' + sha_(String(q.ticket || ''));
    return locked_(function () {
      var saved = JSON.parse(CacheService.getScriptCache().get(key) || 'null');
      var users = rows_('USERS');
      var u = saved && users.filter(function (x) { return x.email === saved[0] && x.status === 'ACTIVE' && x.temp_hash === saved[1] && Number(x.temp_expires) > now_(); })[0];
      if (!u) return no_(MSG.badTicket, { need: 'login' });
      clear_(key);
      setPassword_(u, q.password); u.reset_hash = ''; u.reset_expires = '';
      write_('USERS', users);
      dropSessions_(u.email);
      audit_(u.email, 'password', u.email, '', 'ตั้งรหัสใหม่จากรหัสชั่วคราว');
      mail_(u.email, 'เปลี่ยนรหัสผ่านแล้ว', 'รหัสผ่านของคุณถูกเปลี่ยน ถ้าไม่ใช่คุณ กรุณาแจ้งผู้ดูแลระบบ');
      var site = siteKey_(q.site);
      if (!allowed_(u, site)) return no_(MSG.denied, { need: 'login' });
      return ok_({ session: newSession_(u.email, site), name: u.first + ' ' + u.last });
    });
  },
  /** แลกรหัสใช้ครั้งเดียวจาก CMS เป็นโทเคนดูเว็บในฐานะผู้ดูแล */
  enter: function (q) {
    var key = 'enter:' + sha_(String(q.code || ''));
    return locked_(function () {
      var email = CacheService.getScriptCache().get(key);
      clear_(key);
      return email ? ok_({ session: newSession_('admin:' + email) }) : no_(MSG.session, { auth: false });
    });
  },
  logout: function (q) {
    var h = sha_(String(q.session || ''));
    return locked_(function () { write_('SESSIONS', rows_('SESSIONS').filter(function (s) { return s.token_hash !== h; })); return ok_(); });
  },
  whoami: function (q) {
    var u = sessionUser_(q.session);
    if (!u) return no_(MSG.session, { auth: false });
    var site = q.site ? siteKey_(q.site) : '';
    if (q.site && (!site || !allowed_(u, site))) return no_(MSG.denied);
    return ok_({ admin: !!u.admin, totp: !!u.totp, name: fullName_(u), site: site });
  },
  forgot: function (q) {
    var email = emailOf_(q.email);
    if (!email) return no_('กรุณากรอกอีเมลให้ถูกต้อง');
    var temp = q.mode === 'temp', done = temp ? { message: MSG.forgotTemp, temp: true } : { message: MSG.forgot };
    if (bump_('reset:' + sha_(email), 3600) > RESET_PER_HOUR) return ok_(done);
    return locked_(function () {
      var users = rows_('USERS');
      var u = users.filter(function (x) { return x.email === email && x.status === 'ACTIVE'; })[0];
      if (u) audit_(email, 'forgot', email, siteKey_(q.site), '');
      if (u && temp) sendTemp_(users, u, q.site);
      else if (u) {
        var token = random_();
        u.reset_hash = sha_(token); u.reset_expires = String(now_() + RESET_MS);
        write_('USERS', users);
        mail_(email, 'ตั้งรหัสผ่านใหม่', 'เปิดลิงก์นี้ภายใน 30 นาทีเพื่อตั้งรหัสผ่านใหม่ (ใช้ได้ครั้งเดียว)\n' + siteUrl_(q.site) + '#reset=' + token + '\n\nถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร');
      }
      return ok_(done);
    });
  },
  reset: function (q) {
    if (!goodPassword_(q.password)) return no_(MSG.policy);
    var h = sha_(String(q.token || ''));
    return locked_(function () {
      var users = rows_('USERS');
      var u = users.filter(function (x) { return x.reset_hash === h && Number(x.reset_expires) > now_() && x.status === 'ACTIVE'; })[0];
      if (!u) return no_(MSG.badReset);
      setPassword_(u, q.password); u.reset_hash = ''; u.reset_expires = '';
      write_('USERS', users);
      dropSessions_(u.email);
      clear_(failKey_(u.email));
      audit_(u.email, 'password', u.email, '', 'ตั้งรหัสใหม่จากลิงก์อีเมล');
      mail_(u.email, 'เปลี่ยนรหัสผ่านแล้ว', 'รหัสผ่านของคุณถูกเปลี่ยน ถ้าไม่ใช่คุณ กรุณาแจ้งผู้ดูแลระบบ');
      return ok_({ message: 'ตั้งรหัสผ่านใหม่แล้ว กรุณาเข้าสู่ระบบ' });
    });
  },
  totpStart: function (q) {
    return secured_(q, function (u) {
      if (u.totp) return no_('เปิดการยืนยันตัวตน 2 ชั้นอยู่แล้ว');
      u.totp_pending = '';
      return ok_(pendingSetup_(u));
    });
  },
  totpEnable: function (q) {
    return secured_(q, function (u) {
      if (u.totp || !u.totp_pending) return no_('กรุณาเริ่มตั้งค่าใหม่');
      if (!checkCode_(u, u.totp_pending, q.code)) { fail_(u.email); return no_(MSG.badCode); }
      enable_(u);
      dropSessions_(u.email, sha_(q.session));
      audit_(u.email, 'totp_on', u.email, '', '');
      mail_(u.email, 'เปิดการยืนยันตัวตน 2 ชั้นแล้ว', 'บัญชีของคุณใช้รหัสจาก Google Authenticator แล้ว ถ้าไม่ใช่คุณ กรุณาแจ้งผู้ดูแลระบบ');
      return ok_({ message: 'เปิดการยืนยันตัวตน 2 ชั้นแล้ว' });
    }, true);
  },
  totpDisable: function (q) {
    return secured_(q, function (u) {
      if (needsTotp_(u)) return no_('ผู้ดูแลกำหนดให้ใช้การยืนยันตัวตน 2 ชั้น ปิดเองไม่ได้');
      if (!u.totp || !checkCode_(u, u.totp, q.code)) { fail_(u.email); return no_(MSG.badCode); }
      clearTotp_(u);
      audit_(u.email, 'totp_off', u.email, '', '');
      mail_(u.email, 'ปิดการยืนยันตัวตน 2 ชั้นแล้ว', 'บัญชีของคุณไม่ใช้รหัส 6 หลักแล้ว ถ้าไม่ใช่คุณ กรุณาเปลี่ยนรหัสผ่านและแจ้งผู้ดูแลระบบ');
      return ok_({ message: 'ปิดการยืนยันตัวตน 2 ชั้นแล้ว' });
    });
  },
  change: function (q) {
    var me = sessionUser_(q.session);
    if (!me) return no_(MSG.session, { auth: false });
    if (me.admin) return no_('บัญชีผู้ดูแลเข้าด้วย Gmail ไม่มีรหัสผ่านให้เปลี่ยน');
    if (!goodPassword_(q.password)) return no_(MSG.policy);
    if (isLocked_(me.email)) return no_(lockedMessage_());
    return locked_(function () {
      var users = rows_('USERS');
      var u = users.filter(function (x) { return x.email === me.email; })[0];
      if (!u) return no_(MSG.session, { auth: false });
      if (!same_(hash_(String(q.oldPassword || '').slice(0, 64), u.salt), u.hash)) { fail_(u.email); return no_('รหัสผ่านเดิมไม่ถูกต้อง'); }
      setPassword_(u, q.password); u.reset_hash = ''; u.reset_expires = '';
      write_('USERS', users);
      dropSessions_(u.email, sha_(q.session));
      audit_(u.email, 'password', u.email, '', 'เปลี่ยนรหัสผ่านเอง');
      mail_(u.email, 'เปลี่ยนรหัสผ่านแล้ว', 'รหัสผ่านของคุณถูกเปลี่ยน ถ้าไม่ใช่คุณ กรุณาแจ้งผู้ดูแลระบบ');
      return ok_({ message: 'เปลี่ยนรหัสผ่านแล้ว' });
    });
  }
};

/* ===== 5-Admin.gs ===== */
/* ---------- คำสั่งผู้ดูแล: ตรวจโทเคนและบทบาทที่เซิร์ฟเวอร์ทุกคำสั่ง ---------- */
/** ผู้ใช้ของหน้าหลังบ้าน: โทเคนต้องออกให้หน้านี้ (ผ่าน 2 ชั้นแล้ว) และยังมีบทบาทอยู่ */
function staff_(token) {
  var s = session_(token);
  if (!s || s.site !== CMS) return null;
  var u = active_(s.email);
  return u && has_(ROLES, u.role) && u.totp ? u : null;
}
function publicUser_(u, blocked) {
  return { email: u.email, first: u.first, last: u.last, position: u.position, org: u.org, status: u.status, created_at: u.created_at, approved_at: u.approved_at,
    last_login: u.last_login, totp: !!u.totp, mode: u.totp_mode, sites: u.sites ? u.sites.split(',') : Object.keys(SITES), role: u.role, blocked: blocked };
}
function users_() {
  var list = rows_('USERS'), max = lockPolicy_().max, keys = list.map(function (u) { return failKey_(u.email); });
  var counts = keys.length ? CacheService.getScriptCache().getAll(keys) : {};
  return list.map(function (u, i) { return publicUser_(u, Number(counts[keys[i]] || 0) >= max); });
}
function policy_() { var p = lockPolicy_(); return { totp_required: totpRequired_(), lock_max: p.max, lock_minutes: p.minutes }; }
function siteList_() { return Object.keys(SITES).map(function (k) { return { id: k, name: SITES[k].name, url: SITES[k].url, locked: !!SITES[k].locked, tabs: SITE_TABS[k] }; }); }

/** เลือกผู้ใช้จากอีเมล พร้อมกติกา: จัดการตัวเองไม่ได้ และเฉพาะเจ้าของระบบจัดการผู้ดูแลด้วยกันได้ */
function pick_(users, emails, me, sensitive) {
  var wanted = [].concat(emails || []).map(String).filter(function (e, i, a) { return a.indexOf(e) === i; });
  var picked = users.filter(function (x) { return wanted.indexOf(x.email) >= 0; });
  if (!wanted.length || picked.length !== wanted.length) throw new UserError_('ไม่พบผู้ใช้');
  if (sensitive && picked.some(function (u) { return u.email === me.email; })) throw new UserError_('ทำกับบัญชีของตัวเองไม่ได้');
  if (picked.some(function (u) { return u.role && u.email !== me.email; }) && !can_(me, 'roles.manage')) throw new UserError_('เฉพาะเจ้าของระบบจัดการบัญชีผู้ดูแลได้');
  return picked;
}
/** ข้อผิดพลาดที่แสดงให้ผู้ใช้เห็นได้ */
function UserError_(message) { this.message = message; this.user = true; }
function profile_(q) {
  var u = { first: text_(q.first), last: text_(q.last), position: text_(q.position), org: text_(q.org) };
  if (Object.keys(u).some(function (k) { return !u[k] || u[k].length > 100; })) throw new UserError_('กรอกชื่อ สกุล ตำแหน่ง และหน่วยงานให้ครบ');
  return u;
}
function names_(list) { return list.map(function (u) { return u.email; }).join(', '); }

var ADMIN_ACTIONS = {
  'admin.boot': { run: function (q, me) {
    var statuses = {}, error = '';
    var seeUsers = can_(me, 'users.view'), seeSites = can_(me, 'sites.view'), audit = recentAudit_();
    if (!can_(me, 'audit.view')) audit = audit.filter(function (r) { return r[2] === 'site'; }); // ผู้ดูแลเว็บเห็นเฉพาะประวัติเว็บ ไม่เห็นข้อมูลสมาชิก
    if (seeSites) try { statuses = readStatuses_(); } catch (e) { error = 'อ่านสถานะเว็บจาก GitHub ไม่ได้'; console.error(e.message); }
    return ok_({ me: publicUser_(me, false), mode: mode_(), version: CMS_VERSION, users: seeUsers ? users_() : [], sites: siteList_(), statuses: statuses, status_error: error,
      policy: policy_(), audit: audit, perms: PERMS, levels: ROLES, ready: { github: !!setting_('GITHUB_TOKEN'), legacy: !!setting_('LEGACY_SHEET_ID') } });
  } },
  'admin.users.action': { can: 'users.manage', run: function (q, me) {
    var run = USER_ACTIONS[has_(USER_ACTIONS, String(q.do)) ? q.do : ''];
    if (!run) throw new UserError_('คำสั่งไม่ถูกต้อง');
    return locked_(function () {
      var users = rows_('USERS'), picked = pick_(users, q.emails, me, true);
      if (q.do === 'temppass' && picked.length > 1) throw new UserError_('ส่งรหัสชั่วคราวได้ทีละคน');
      run(picked, users);
      audit_(me.email, q.do, names_(picked), '', '');
      return ok_({ users: users_() });
    });
  } },
  /** เพิ่มผู้ใช้โดยผู้ดูแล: ใช้งานได้ทันที รหัสชั่วคราวส่งเข้าอีเมลของเจ้าของบัญชีเท่านั้น */
  'admin.users.create': { can: 'users.manage', run: function (q, me) {
    var u = profile_(q), all = Object.keys(SITES), wanted = [].concat(q.sites || []);
    u.email = emailOf_(q.email);
    if (!u.email) throw new UserError_('อีเมลไม่ถูกต้อง');
    var list = all.filter(function (k) { return wanted.indexOf(k) >= 0; });
    if (!list.length) throw new UserError_('เลือกเว็บไซต์อย่างน้อยหนึ่งเว็บ');
    return locked_(function () {
      var users = rows_('USERS');
      if (users.some(function (x) { return x.email === u.email; })) throw new UserError_('อีเมลนี้มีบัญชีอยู่แล้ว');
      u.status = 'ACTIVE'; u.created_at = u.approved_at = stamp_(); u.origin = 'cms';
      u.sites = list.length === all.length ? '' : list.join(',');
      users.push(u);
      write_('USERS', users);
      var site = list.filter(function (k) { return !SITES[k].locked; })[0] || 'v2', sent = mode_() === 'live' && sendTemp_(users, u, site);
      if (sent) write_('USERS', users);
      audit_(me.email, 'create', u.email, '', sent ? 'ส่งรหัสชั่วคราวแล้ว' : 'ยังไม่ได้ส่งรหัส');
      return ok_({ users: users_(), sent: !!sent });
    });
  } },
  'admin.users.edit': { can: 'users.manage', run: function (q, me) {
    var next = profile_(q);
    return locked_(function () {
      var users = rows_('USERS'), u = pick_(users, q.email, me)[0];
      var changed = Object.keys(next).filter(function (k) { return u[k] !== next[k]; });
      changed.forEach(function (k) { u[k] = next[k]; });
      if (changed.length) {
        write_('USERS', users);
        audit_(me.email, 'edit', u.email, '', changed.map(function (k) { return { first: 'ชื่อ', last: 'สกุล', position: 'ตำแหน่ง', org: 'หน่วยงาน' }[k]; }).join(', '));
      }
      return ok_({ users: users_() });
    });
  } },
  /** เว็บที่ใช้ได้: เลือกครบทุกเว็บ = ไม่จำกัด */
  'admin.users.sites': { can: 'users.manage', run: function (q, me) {
    var all = Object.keys(SITES), wanted = [].concat(q.sites || []);
    var list = all.filter(function (k) { return wanted.indexOf(k) >= 0; });
    if (!list.length || wanted.some(function (k) { return all.indexOf(k) < 0; })) throw new UserError_('เลือกเว็บไซต์อย่างน้อยหนึ่งเว็บ');
    return locked_(function () {
      var users = rows_('USERS'), picked = pick_(users, q.emails, me);
      picked.forEach(function (u) { u.sites = list.length === all.length ? '' : list.join(','); });
      write_('USERS', users);
      audit_(me.email, 'sites', names_(picked), '', list.length === all.length ? 'ทุกเว็บ' : list.map(function (k) { return SITES[k].name; }).join(', '));
      return ok_({ users: users_() });
    });
  } },
  /** 2 ชั้นรายคน: '' ตามค่ารวม, 'on' บังคับ, 'off' ไม่ต้องใช้ (ตั้งกับผู้ดูแลไม่ได้) */
  'admin.users.totp': { can: 'users.manage', run: function (q, me) {
    if (['', 'on', 'off'].indexOf(q.mode) < 0) throw new UserError_('คำสั่งไม่ถูกต้อง');
    return locked_(function () {
      var users = rows_('USERS'), picked = pick_(users, q.emails, me);
      if (q.mode === 'off' && picked.some(function (u) { return u.role; })) throw new UserError_('ผู้ดูแลทุกคนต้องใช้ 2 ชั้น ตั้งเป็นไม่ต้องใช้ไม่ได้');
      var changed = picked.filter(function (u) { return u.totp_mode !== q.mode; });
      changed.forEach(function (u) { u.totp_mode = q.mode; });
      write_('USERS', users);
      changed.forEach(function (u) {
        if (needsTotp_(u) && !u.totp) dropSessions_(u.email);
        if (q.mode === 'off') mail_(u.email, 'ผู้ดูแลปิดการยืนยันตัวตน 2 ชั้นของบัญชีคุณ', 'บัญชีของคุณเข้าสู่ระบบด้วยรหัสผ่านอย่างเดียว ถ้าไม่ได้ขอไว้ กรุณาแจ้งผู้ดูแลระบบ');
      });
      audit_(me.email, 'totp_mode', names_(picked), '', { '': 'ตามค่ารวม', on: 'บังคับ', off: 'ไม่ต้องใช้' }[q.mode]);
      return ok_({ users: users_() });
    });
  } },
  'admin.users.role': { can: 'roles.manage', run: function (q, me) {
    if (q.role !== '' && !has_(ROLES, String(q.role))) throw new UserError_('บทบาทไม่ถูกต้อง');
    return locked_(function () {
      var users = rows_('USERS'), u = pick_(users, q.email, me, true)[0];
      if (q.role && (u.status !== 'ACTIVE' || !u.totp)) throw new UserError_('ตั้งเป็นผู้ดูแลได้เฉพาะบัญชีที่ใช้งานได้และตั้งแอป 2 ชั้นแล้ว');
      var old = u.role;
      u.role = q.role;
      if (q.role && u.totp_mode === 'off') u.totp_mode = '';
      write_('USERS', users);
      dropSessions_(u.email); // สิทธิ์ใหม่มีผลเมื่อเข้าสู่ระบบใหม่
      audit_(me.email, 'role', u.email, '', roleName_(old) + ' เป็น ' + roleName_(q.role));
      mail_(u.email, 'บทบาทในหลังบ้านเปลี่ยนแล้ว', 'เจ้าของระบบเปลี่ยนบทบาทของคุณเป็น ' + roleName_(q.role) + '\n' + setting_('CMS_WEB_URL'));
      return ok_({ users: users_() });
    });
  } },
  'admin.policy.save': { can: 'policy.manage', run: function (q, me) {
    [[q.lock_max, LOCK_MAX], [q.lock_minutes, LOCK_MINUTES]].forEach(function (p) {
      if (typeof p[0] !== 'number' || p[0] % 1 !== 0 || p[0] < p[1].min || p[0] > p[1].max) throw new UserError_('ค่าต้องเป็นจำนวนเต็ม ' + p[1].min + ' ถึง ' + p[1].max);
    });
    if (typeof q.totp_required !== 'boolean') throw new UserError_('ค่า 2 ชั้นไม่ถูกต้อง');
    return locked_(function () {
      props_().setProperty('LOCK_MAX', String(q.lock_max));
      props_().setProperty('LOCK_MINUTES', String(q.lock_minutes));
      if (q.totp_required !== totpRequired_()) { // เปลี่ยนค่ารวม = ล้างค่ารายคน (เหมือนระบบเดิม)
        props_().setProperty('REQUIRE_TOTP', q.totp_required ? 'TRUE' : 'FALSE');
        var users = rows_('USERS');
        users.forEach(function (u) { u.totp_mode = ''; });
        write_('USERS', users);
        if (q.totp_required) {
          var without = users.filter(function (u) { return !u.totp; }).map(function (u) { return u.email; });
          write_('SESSIONS', rows_('SESSIONS').filter(function (s) { return without.indexOf(s.email) < 0; }));
        }
      }
      audit_(me.email, 'policy', '', '', '2 ชั้น: ' + (q.totp_required ? 'บังคับทุกคน' : 'เลือกเอง') + ' · ผิดได้ ' + q.lock_max + ' ครั้ง พัก ' + q.lock_minutes + ' นาที');
      return ok_({ policy: policy_(), users: users_() });
    });
  } },
  'admin.site.save': { can: 'sites.manage', run: function (q, me) { return saveSite_(q, me); } },
  /** เข้าดูเว็บในฐานะผู้ดูแล: รหัสใช้ครั้งเดียว อายุ 2 นาที */
  'admin.enter': { can: 'sites.enter', run: function (q, me) {
    if (!has_(SITES, String(q.site)) || SITES[q.site].locked) throw new UserError_('เว็บนี้ระงับอยู่ หรือไม่รู้จักเว็บนี้');
    if (mode_() !== 'live') throw new UserError_('ใช้ได้หลังสลับระบบแล้ว ระหว่างคู่ขนานให้ใช้หน้าสมาชิกเดิม');
    var code = random_();
    CacheService.getScriptCache().put('enter:' + sha_(code), me.email, 120);
    audit_(me.email, 'enter', '', q.site, '');
    return ok_({ url: SITES[q.site].url + '#admin=' + code });
  } },
  'admin.backup': { can: 'system.manage', run: function (q, me) {
    var url = backup_(ss_(), 'สำรอง CMS-v1');
    audit_(me.email, 'backup', '', '', '');
    return ok_({ url: url });
  } },
  'admin.legacy.compare': { can: 'system.manage', run: function () { return ok_({ report: compareLegacy_() }); } },
  'admin.legacy.import': { can: 'system.manage', run: function (q, me) {
    var report = locked_(function () { return importLegacy_(); });
    audit_(me.email, 'import', '', '', 'บัญชี ' + report.legacy);
    return ok_({ report: report, users: users_() });
  } }
};
function backup_(book, title) { return book.copy(title + ' ' + stamp_().replace(/:/g, '')).getUrl(); }

var USER_ACTIONS = {
  approve: function (picked, users) {
    var fresh = picked.filter(function (u) { return u.status !== 'ACTIVE'; });
    fresh.forEach(function (u) { u.status = 'ACTIVE'; u.approved_at = stamp_(); u.reset_hash = ''; u.reset_expires = ''; clearTemp_(u); });
    write_('USERS', users);
    fresh.forEach(function (u) {
      var site = Object.keys(SITES).filter(function (k) { return !SITES[k].locked && allowed_(u, k); })[0];
      mail_(u.email, 'บัญชีของคุณได้รับอนุมัติแล้ว', 'เข้าสู่ระบบได้ที่ ' + siteUrl_(site));
    });
  },
  disable: function (picked, users) {
    picked.forEach(function (u) { u.status = 'DISABLED'; u.reset_hash = ''; u.reset_expires = ''; clearTemp_(u); });
    write_('USERS', users);
    picked.forEach(function (u) { dropSessions_(u.email); });
  },
  delete: function (picked, users) {
    write_('USERS', users.filter(function (u) { return picked.indexOf(u) < 0; }));
    picked.forEach(function (u) { dropSessions_(u.email); });
  },
  reset2fa: function (picked, users) {
    picked.forEach(clearTotp_);
    write_('USERS', users);
    picked.forEach(function (u) {
      dropSessions_(u.email); clear_(failKey_(u.email));
      mail_(u.email, 'รีเซ็ตการยืนยันตัวตน 2 ชั้นแล้ว', 'ผู้ดูแลรีเซ็ตให้แล้ว เข้าสู่ระบบด้วยรหัสผ่าน แล้วตั้งค่าแอปใหม่ได้');
    });
  },
  /** ออกจากระบบทุกเครื่อง โดยบัญชียังใช้ได้ */
  signout: function (picked) { picked.forEach(function (u) { dropSessions_(u.email); }); },
  unlock: function (picked) { picked.forEach(function (u) { clear_(failKey_(u.email)); }); },
  /** ผู้ดูแลไม่เห็นรหัส ส่งเข้าอีเมลของบัญชีเท่านั้น */
  temppass: function (picked, users) {
    var u = picked[0];
    if (u.status !== 'ACTIVE') throw new UserError_('ส่งได้เฉพาะบัญชีที่ใช้งานได้');
    if (mode_() !== 'live' && !u.role) throw new UserError_('โหมดคู่ขนานไม่ส่งอีเมลถึงสมาชิกจริง ให้ใช้หน้าสมาชิกเดิม');
    if (bump_('reset:' + sha_(u.email), 3600) > RESET_PER_HOUR) throw new UserError_('ส่งให้บัญชีนี้ครบจำนวนต่อชั่วโมงแล้ว');
    var site = u.role ? CMS : Object.keys(SITES).filter(function (k) { return !SITES[k].locked && allowed_(u, k); })[0] || 'v2';
    if (!sendTemp_(users, u, site)) throw new UserError_('ส่งอีเมลไม่สำเร็จ (อาจครบเพดานรายวัน)');
    // ส่งอีเมลสำเร็จแล้วจึงยกเลิกรหัสเดิมและตัดการเข้าใช้ทุกเครื่อง
    u.hash = ''; u.reset_hash = ''; u.reset_expires = '';
    write_('USERS', users);
    dropSessions_(u.email);
    clear_(failKey_(u.email));
  }
};

/* ===== 6-Sites.gs ===== */
/* ---------- เปิด-ปิดเว็บและแท็บ: เขียนไฟล์สถานะชุดเดิม เว็บเดิมจึงไม่ต้องแก้ ----------
 * ตัวจริงคือไฟล์ใน GitHub (อ่านก่อนเขียนทุกครั้งพร้อม sha) จึงไม่ทับการแก้ที่มาก่อน
 * โหมดคู่ขนานเขียนเฉพาะไฟล์ทดลองใน repo cms-v1 โฟลเดอร์ sandbox/ เว็บจริงไม่เปลี่ยน */
var SITE_TABS = (function () {
  var periods = [['range', 'ตามช่วงเวลาที่เลือก'], ['week', 'รายสัปดาห์'], ['month', 'รายเดือน'], ['quarter', 'รายไตรมาส'], ['half', 'ราย 6 เดือน']];
  function group(id, name, subs) { return [[id, name]].concat(subs.map(function (s) { return [id + '/' + s[0], name + ' › ' + s[1]]; })); }
  return {
    province: [['monitor', 'Monitor ผลการดำเนินงาน'], ['exec', 'ภาพรวมจังหวัด'], ['rmonitor', 'Monitor ผลการดำเนินงานเขต1'], ['rexec', 'ภาพรวมเขต1'], ['age', 'ช่วงอายุ'], ['agex', 'ภาพรวมกลุ่มอายุจังหวัด'], ['agetype', 'ภาพรวมกลุ่มอายุแยกประเภทหน่วยบริการ'], ['trend', 'แนวโน้ม'],
      ['district', '7 อำเภอ'], ['facility', 'หน่วยบริการในอำเภอ'], ['ranking', 'จัดอันดับทั้งจังหวัด'], ['type', 'ประเภทหน่วยบริการ'], ['gender', 'เพศ'], ['status', 'สถานะลงทะเบียน'], ['cross', 'หลายมิติ'],
      ['onepage', 'รายงานผู้บริหาร'], ['data', 'ฐานข้อมูลและส่งออก'], ['quality', 'คุณภาพข้อมูลและประวัติ'], ['exec2', 'ภาพรวมแม่ฮ่องสอน_v2'], ['region', 'เปรียบเทียบระดับเขต'], ['population', 'ลิงก์ Dashboard ข้อมูลประชากร']],
    v1: [['perf', 'Monitor ผลการดำเนินงาน'], ['monitor', 'ภาพรวมกำกับติดตาม'], ['onepage', 'สรุปผู้บริหาร One Page'], ['compare', 'เทียบจังหวัดและเขต'], ['trend', 'แนวโน้ม'], ['demography', 'อายุและเพศ'], ['status', 'การยกเลิก'], ['facility', 'หน่วยบริการ'], ['data', 'ข้อมูลและคุณภาพ']],
    v2: [].concat(group('overview', 'ภาพรวม', [['summary', 'สรุปภาพรวม']]), group('perf', 'Monitor ผลการดำเนินงาน', [['calendar', 'ปฏิทิน']]),
      group('result', 'ผลการดำเนินงาน', [['district', 'เปรียบเทียบอำเภอ'], ['age', 'กลุ่มอายุ เปรียบเทียบอำเภอ']]), group('monitor', 'Monitor ตามช่วงเวลา', periods),
      group('coverage', 'Monitor ความครอบคลุม', [['unit', 'รายหน่วยบริการ'], ['age', 'รายกลุ่มอายุ']]), group('trend', 'แนวโน้มผลการดำเนินงาน', periods), group('covtrend', 'แนวโน้มความครอบคลุม', periods),
      [['population', 'ลิงก์ Dashboard ข้อมูลประชากร']]),
    statement: (function () {
      var subs = [['overview', 'ภาพรวม'], ['trend', 'แนวโน้ม'], ['compare', 'เปรียบเทียบ รพ.'], ['fund', 'กองทุนย่อย'], ['multi', 'วิเคราะห์หลายมิติ'], ['quality', 'ตรวจสอบและส่งออก']];
      return group('claim', 'สรุปชดเชยจากยอดคำนวณ (Claim)', subs).concat(group('statement', 'สรุปการชดเชยค่าบริการ Statement', subs));
    })()
  };
})();
/* ป้ายบอกว่าใครเป็นผู้เขียนไฟล์สถานะ (หลังบ้านข้อมูลเดิมเขียนตอนสลับ) */
var MARKER = 'site-admin.json';

function place_(file, sandbox) {
  return sandbox ? { repo: setting_('SANDBOX_REPO'), branch: setting_('SANDBOX_BRANCH'), path: 'sandbox/' + file }
    : { repo: setting_('STATUS_REPO'), branch: setting_('STATUS_BRANCH'), path: 'docs/data/' + file };
}
function apiUrl_(p) { return 'https://api.github.com/repos/' + p.repo + '/contents/' + p.path; }
function ghHeaders_() {
  var token = setting_('GITHUB_TOKEN');
  if (!token) throw new UserError_('ยังไม่ได้ใส่ GITHUB_TOKEN ใน Script Properties จึงอ่านหรือเปลี่ยนสถานะเว็บไม่ได้');
  return { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };
}
/** อ่านหลายไฟล์พร้อมกัน คืน {json, sha} หรือ null เมื่อไม่มีไฟล์ */
function ghRead_(places) {
  var headers = ghHeaders_();
  return UrlFetchApp.fetchAll(places.map(function (p) {
    return { url: apiUrl_(p) + '?ref=' + encodeURIComponent(p.branch), headers: headers, muteHttpExceptions: true };
  })).map(function (res) {
    if (res.getResponseCode() === 404) return null;
    if (res.getResponseCode() !== 200) throw new Error('GitHub HTTP ' + res.getResponseCode());
    var f = JSON.parse(res.getContentText());
    var bytes = Utilities.base64Decode(String(f.content).replace(/\s/g, ''));
    return { json: JSON.parse(Utilities.newBlob(bytes).getDataAsString('UTF-8')), sha: f.sha };
  });
}
function ghWrite_(p, json, sha, message) {
  var body = { message: message, branch: p.branch, content: Utilities.base64Encode(JSON.stringify(json), Utilities.Charset.UTF_8) };
  if (sha) body.sha = sha;
  var res = UrlFetchApp.fetch(apiUrl_(p), { method: 'put', headers: ghHeaders_(), contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
  var code = res.getResponseCode();
  if (code === 409 || code === 422) throw new UserError_('มีการแก้ไฟล์สถานะพร้อมกัน กรุณาโหลดใหม่แล้วลองอีกครั้ง');
  if (code !== 200 && code !== 201) throw new UserError_('เขียนสถานะขึ้น GitHub ไม่สำเร็จ (HTTP ' + code + ') สถานะเว็บไม่เปลี่ยน');
  return JSON.parse(res.getContentText()).content.sha;
}
function strings_(v) { return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }) : []; }
function statusView_(f, sandbox) {
  var s = f.json;
  return { open: s.open !== false, message: String(s.message || ''), updated_at: String(s.updated_at || ''), login_required: s.login_required === true,
    hidden_tabs: strings_(s.hidden_tabs), login_tabs: strings_(s.login_tabs), sha: f.sha, sandbox: sandbox };
}
/** สถานะทุกเว็บ; โหมดคู่ขนานใช้ไฟล์ทดลองถ้ามี ไม่มีก็แสดงค่าจริง (อ่านอย่างเดียว) */
function readStatuses_() {
  var keys = Object.keys(SITES), sandbox = mode_() !== 'live';
  var places = keys.map(function (k) { return place_(SITES[k].file, false); });
  if (sandbox) places = places.concat(keys.map(function (k) { return place_(SITES[k].file, true); }));
  var files = ghRead_(places), out = {};
  keys.forEach(function (k, i) {
    var test = sandbox && !SITES[k].locked ? files[keys.length + i] : null, f = test || files[i];
    if (f) out[k] = statusView_(f, !!test);
  });
  return out;
}
/** บันทึกทั้งสถานะเว็บและสิทธิ์แท็บในครั้งเดียว */
function saveSite_(q, me) {
  var site = String(q.site), s = q.state || {};
  if (!has_(SITES, site)) throw new UserError_('ชื่อเว็บไซต์ไม่ถูกต้อง');
  if (SITES[site].locked) throw new UserError_('เว็บนี้ระงับการใช้งานชั่วคราว แก้จาก CMS ไม่ได้');
  if (mode_() === 'frozen') throw new UserError_(MSG.frozen);
  if (typeof s.open !== 'boolean' || typeof s.login_required !== 'boolean' || !Array.isArray(s.hidden_tabs) || !Array.isArray(s.login_tabs)) throw new UserError_('ข้อมูลสถานะไม่ถูกต้อง');
  var ids = SITE_TABS[site].map(function (t) { return t[0]; });
  if (s.hidden_tabs.concat(s.login_tabs).some(function (t) { return ids.indexOf(t) < 0; })) throw new UserError_('ไม่รู้จักแท็บที่เลือก');
  return locked_(function () {
    var sandbox = mode_() !== 'live', real = place_(SITES[site].file, false), target = place_(SITES[site].file, sandbox);
    var got = ghRead_([real, target, place_(MARKER, false)]);
    if (!sandbox && !(got[2] && got[2].json.managed_by === 'cms')) throw new UserError_('หลังบ้านเดิมยังเป็นผู้เขียนไฟล์สถานะอยู่ จึงไม่บันทึกเพื่อกันค่าทับกัน');
    var base = got[1] || got[0];
    if (!base) throw new UserError_('ไม่พบไฟล์สถานะของเว็บนี้');
    if (q.sha !== base.sha) throw new UserError_('มีคนแก้สถานะเว็บนี้หลังจากคุณเปิดหน้านี้ กรุณากดโหลดใหม่ก่อน');
    var old = base.json, next = {};
    Object.keys(old).forEach(function (k) { next[k] = old[k]; });
    // แท็บที่ปิดไว้แต่ CMS ไม่รู้จัก คงไว้ ไม่เผยเอง; แท็บที่อยู่ทั้งสองรายการถือว่าปิด
    var other = strings_(old.hidden_tabs).filter(function (t) { return ids.indexOf(t) < 0; });
    next.open = s.open;
    next.message = String(s.message || '').trim().slice(0, 300);
    next.login_required = s.login_required;
    next.hidden_tabs = ids.filter(function (t) { return s.hidden_tabs.indexOf(t) >= 0; }).concat(other);
    next.login_tabs = ids.filter(function (t) { return s.login_tabs.indexOf(t) >= 0 && s.hidden_tabs.indexOf(t) < 0; })
      .concat(strings_(old.login_tabs).filter(function (t) { return ids.indexOf(t) < 0; }));
    next.updated_at = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss") + '+07:00';
    var note = siteNote_(old, next, SITE_TABS[site]);
    if (!note) return ok_({ site: site, status: statusView_(base, !!got[1] && sandbox), unchanged: true });
    // ไม่ใส่อีเมลผู้ดูแลในข้อความ commit เพราะ repo เป็นสาธารณะ (ดูว่าใครแก้ได้ในเมนูประวัติ)
    var sha = ghWrite_(target, next, got[1] ? got[1].sha : '', '[site] ' + (sandbox ? 'ทดลอง ' : '') + SITES[site].name + ': ' + note.slice(0, 200));
    audit_(me.email, 'site', '', site, (sandbox ? '(ไฟล์ทดลอง) ' : '') + note);
    return ok_({ site: site, status: statusView_({ json: next, sha: sha }, sandbox), audit: recentAudit_() });
  });
}
/** สรุปสิ่งที่เปลี่ยนเป็นข้อความ ว่าง = ไม่มีอะไรเปลี่ยน */
function siteNote_(a, b, tabs) {
  function level(s, id) { return strings_(s.hidden_tabs).indexOf(id) >= 0 ? 'ปิด' : strings_(s.login_tabs).indexOf(id) >= 0 ? 'ต้อง log in' : 'สาธารณะ'; }
  var out = [];
  if ((a.open !== false) !== b.open) out.push(b.open ? 'เปิดเว็บไซต์' : 'ปิดปรับปรุง');
  if (String(a.message || '') !== b.message) out.push('แก้ข้อความแจ้ง');
  if ((a.login_required === true) !== b.login_required) out.push(b.login_required ? 'บังคับล็อกอินทั้งเว็บ' : 'เลิกบังคับล็อกอิน');
  tabs.forEach(function (t) { if (level(a, t[0]) !== level(b, t[0])) out.push(t[1] + ': ' + level(b, t[0])); });
  return out.join(' · ');
}

/* ===== 7-Migrate.gs ===== */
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
    l.role = c.role || ''; l.last_login = c.last_login || ''; l.origin = 'legacy';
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
/** ครั้งแรก: สร้างชีตส่วนตัว (รันซ้ำได้ ไม่ลบข้อมูล) */
function setup() {
  requireOwnerRun_();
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

/* ===== 8-Main.gs ===== */
/* ---------- จุดรับคำขอ ---------- */
/* ระหว่างหยุดรับการแก้ไข ใช้ได้เฉพาะคำสั่งเหล่านี้ */
var FROZEN_OK = ['ping', 'whoami', 'logout', 'admin.boot'];

function doGet() {
  return HtmlService.createHtmlOutput('<meta charset="utf-8"><p style="font:16px sans-serif">หลังบ้านกลาง CMS-v1 เปิดที่ <a target="_top" href="' + setting_('CMS_WEB_URL') + '">' + setting_('CMS_WEB_URL') + '</a></p>').setTitle('CMS-v1');
}
function handle_(q, size) {
  var name = String(q.action), admin = has_(ADMIN_ACTIONS, name) ? ADMIN_ACTIONS[name] : null;
  if (!admin && (!has_(ACTIONS, name) || size > 4000)) throw new Error('bad action');
  if (mode_() === 'frozen' && FROZEN_OK.indexOf(name) < 0) return no_(MSG.frozen);
  if (!admin) return ACTIONS[name](q);
  var me = staff_(q.session);
  if (!me) return no_(MSG.session, { auth: false });
  if (admin.can && !can_(me, admin.can)) return no_('บทบาทของคุณไม่มีสิทธิ์ทำรายการนี้');
  return admin.run(q, me);
}
function doPost(e) {
  var out;
  try {
    var body = e && e.postData && e.postData.contents;
    if (!body || body.length > 60000) throw new Error('bad request');
    out = handle_(JSON.parse(body), body.length);
  } catch (err) {
    if (!(err && err.user)) console.error(err && err.message);
    out = no_(err && err.user ? err.message : MSG.error);
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
