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
var CMS_VERSION = '1.1.0';
var DEFAULTS = {
  CMS_WEB_URL: 'https://cms-v1.datamindsets.net/',
  STATUS_REPO: 'tvpwork-dotcom/health-checkup-2570',
  STATUS_BRANCH: 'main',
  SANDBOX_REPO: 'tvpwork-dotcom/cms-v1',
  SANDBOX_BRANCH: 'main',
  SITE_DOMAINS: 'datamindsets.net' // โดเมนที่ผู้ดูแลระบบเพิ่มเว็บได้ (คั่นด้วยจุลภาค) เจ้าของระบบใช้โดเมนอื่นได้
};
/* เว็บเดิม 4 เว็บ: ค่าเริ่มต้นของทะเบียนเว็บ (แท็บ WEBS) รหัสและชื่อไฟล์สถานะห้ามเปลี่ยน; locked = ระงับอยู่ ห้ามแก้จาก CMS
 * เว็บอื่นเพิ่มจากหน้า "ทะเบียนเว็บ" ไม่ต้องแก้โค้ด */
var BASE_SITES = {
  province: { name: 'จังหวัดแม่ฮ่องสอน', url: 'https://health-checkup-mhs70.datamindsets.net/', file: 'site-status-province.json', category: 'ตรวจสุขภาพ', icon: 'map', color: 'blue' },
  v2: { name: 'แม่สะเรียง Version2', url: 'https://health-checkup-mrh70-v2.datamindsets.net/', file: 'site-status-maesariang-v2.json', category: 'ตรวจสุขภาพ', icon: 'hospital', color: 'green' },
  statement: { name: 'ชดเชย-stm-uc-mhs-v1', url: 'https://mishosp-stm-uc-mrh.datamindsets.net/', file: 'site-status-statement.json', category: 'การเงินและชดเชย', icon: 'money', color: 'orange' },
  v1: { name: 'แม่สะเรียง Version1', url: 'https://health-checkup-mrh70.datamindsets.net/', file: 'site-status-maesariang.json', category: 'ตรวจสุขภาพ', icon: 'pause', color: 'gray', locked: true }
};
var SITES = BASE_SITES; // loadSites_() แทนด้วยทะเบียนจริงทุกคำขอ
var MAX_SITES = 300, MAX_TABS = 200, SITE_COLORS = ['blue', 'violet', 'pink', 'green', 'teal', 'orange', 'amber', 'red', 'indigo', 'gray'];
/* คอลัมน์ของระบบสมาชิกเดิม ห้ามสลับลำดับ เพราะใช้นำเข้าและส่งกลับตอนย้อนระบบ */
var LEGACY_USER_COLS = ['email', 'first', 'last', 'position', 'org', 'status', 'salt', 'hash', 'created_at', 'approved_at', 'reset_hash', 'reset_expires', 'totp', 'totp_pending', 'totp_last', 'totp_mode', 'sites', 'temp_salt', 'temp_hash', 'temp_expires'];
var COLS = {
  USERS: LEGACY_USER_COLS.concat(['role', 'last_login', 'origin', 'webs']), // webs = เว็บที่เพิ่มใหม่ซึ่งเข้าได้ (* = ทุกเว็บรวมที่จะเพิ่มภายหลัง) ส่วน sites เป็นของเว็บเดิม
  WEBS: ['id', 'name', 'url', 'category', 'icon', 'color', 'state', 'tabs', 'created_at', 'updated_at'],
  CONFIG: ['key', 'value'],
  SESSIONS: ['token_hash', 'email', 'expires', 'site'],
  AUDIT: ['at', 'actor', 'action', 'target', 'site', 'detail']
};
/* ระดับผู้ใช้ (RBAC): ให้สิทธิ์เท่าที่จำเป็นต่อหน้าที่ บัญชีเดิมที่ไม่มีระดับ = สมาชิก */
var PERMS = {
  'users.view': 'ดูรายชื่อผู้ใช้', 'users.manage': 'เพิ่ม อนุมัติ แก้ไข ปิด และลบสมาชิก',
  'sites.view': 'ดูสถานะเว็บและแท็บ', 'sites.manage': 'เปิด-ปิดเว็บและตั้งสิทธิ์แท็บ', 'sites.enter': 'เข้าดูเว็บในฐานะผู้ดูแล',
  'webs.manage': 'เพิ่ม แก้ไข และเก็บเว็บเข้าคลัง',
  'menu.manage': 'จัดการเมนูซ้าย',
  'audit.view': 'ดูประวัติทั้งหมด', 'roles.manage': 'กำหนดระดับผู้ใช้ และจัดการบัญชีผู้ดูแล', 'policy.manage': 'แก้นโยบายความปลอดภัย', 'system.manage': 'ย้าย นำเข้า และสำรองข้อมูล'
};
var ROLES = {
  owner: { name: 'เจ้าของระบบ', about: 'รับผิดชอบทั้งระบบ', can: Object.keys(PERMS) },
  admin: { name: 'ผู้ดูแลระบบ', about: 'ดูแลทั้งสมาชิกและเว็บไซต์', can: ['users.view', 'users.manage', 'sites.view', 'sites.manage', 'sites.enter', 'webs.manage', 'menu.manage', 'audit.view'] },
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

/* อ่านค่าตั้งทั้งหมดครั้งเดียวต่อคำขอ แทนการเรียกบริการทีละค่า เขียนหรือได้ล็อกใหม่แล้วอ่านใหม่ */
var conf_ = null;
function props_() {
  var p = PropertiesService.getScriptProperties();
  function all() { return conf_ || (conf_ = p.getProperties()); }
  return {
    getProperty: function (k) { return has_(all(), k) ? all()[k] : null; },
    getProperties: function () { return p.getProperties(); },
    setProperty: function (k, v) { conf_ = null; p.setProperty(k, v); },
    setProperties: function (o) { conf_ = null; p.setProperties(o); },
    deleteProperty: function (k) { conf_ = null; p.deleteProperty(k); }
  };
}
function setting_(k) { return props_().getProperty(k) || DEFAULTS[k] || ''; }
function mode_() { var m = props_().getProperty('MODE'); return m === 'live' || m === 'frozen' ? m : 'parallel'; }
function has_(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
function now_() { return Date.now(); }
function stamp_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', 'yyyy-MM-dd HH:mm:ss'); }
function siteKey_(v) { return String(v) === CMS || has_(SITES, String(v)) ? String(v) : ''; }
function siteUrl_(site) { return site === CMS ? setting_('CMS_WEB_URL') : has_(SITES, String(site)) ? SITES[site].url : SITES.v2.url; }

/** ฟังก์ชันที่รันได้เฉพาะเจ้าของสคริปต์จากตัวแก้ไข */
function requireOwnerRun_() {
  conf_ = null;
  var me = '', owner = '';
  try {
    me = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
    owner = String(Session.getEffectiveUser().getEmail() || '').trim().toLowerCase();
  } catch (e) { me = ''; }
  if (!me || me !== owner) throw new Error('รันได้เฉพาะเจ้าของสคริปต์จากตัวแก้ไข');
  return me;
}
