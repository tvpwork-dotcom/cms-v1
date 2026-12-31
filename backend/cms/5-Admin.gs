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
