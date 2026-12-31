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
  if (has_(SITES, site)) return !SITES[site].archived && granted_(u, site);
  return !u.sites; // ไม่ระบุเว็บ: เหมือนระบบเดิม
}
function newSession_(email, site) {
  var token = random_();
  var all = rows_('SESSIONS'), live = all.filter(function (s) { return Number(s.expires) > now_(); });
  if (all.length - live.length >= 50) write_('SESSIONS', live); // ล้างที่หมดอายุเป็นครั้งคราว
  append_('SESSIONS', { token_hash: sha_(token), email: email, expires: String(now_() + (site === CMS ? CMS_SESSION_MS : SESSION_MS)), site: site || '' });
  return token;
}
function dropSessions_(email, keepHash) {
  forgetWho_();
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

/* เลขรุ่นของคำตอบ whoami: เปลี่ยนเลข = คำตอบที่จำไว้ทั้งหมดใช้ไม่ได้ */
function whoEpoch_() {
  var c = CacheService.getScriptCache(), v = c.get('whoEpoch');
  if (!v) { v = random_().slice(0, 12); c.put('whoEpoch', v, 21600); }
  return v;
}
function forgetWho_() { clear_('whoEpoch'); }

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
      clearTemp_(u); u.reset_hash = ''; u.reset_expires = ''; // จำรหัสเดิมได้ = ยกเลิกรหัสชั่วคราวและลิงก์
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
    forgetWho_();
    return locked_(function () { write_('SESSIONS', rows_('SESSIONS').filter(function (s) { return s.token_hash !== h; })); return ok_(); });
  },
  /** เว็บถามทุกครั้งที่เปิดหน้า: จำคำตอบที่ผ่านไว้ 5 นาที และทิ้งทันทีเมื่อมีการแก้สิทธิ์ ปิดบัญชี หรือออกจากระบบ */
  whoami: function (q) {
    var cache = CacheService.getScriptCache(), key = 'who:' + whoEpoch_() + ':' + sha_(String(q.session || '') + '|' + String(q.site || ''));
    var saved = JSON.parse(cache.get(key) || 'null');
    if (saved && saved.until > now_()) return saved.reply;
    var u = sessionUser_(q.session);
    if (!u) return no_(MSG.session, { auth: false });
    var site = q.site ? siteKey_(q.site) : '';
    if (q.site && (!site || !allowed_(u, site))) return no_(MSG.denied);
    var reply = ok_({ admin: !!u.admin, totp: !!u.totp, name: fullName_(u), site: site });
    cache.put(key, JSON.stringify({ until: Number(session_(q.session).expires), reply: reply }), 300);
    return reply;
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
