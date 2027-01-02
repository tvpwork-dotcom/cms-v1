/* ---------- เนื้อหาของเว็บ: ไฟล์ดาวน์โหลด ลิงก์ ข่าว ข้อมูลหน่วยงาน และหมวดหมู่ ----------
 * เว็บอ่านด้วยคำสั่ง content และ content.file ผู้ดูแลแก้จากหน้า "เนื้อหาเว็บ" ลำดับ = ลำดับแถวในชีต
 * ไฟล์อยู่ใน Google Drive แบบส่วนตัว ส่งผ่านเซิร์ฟเวอร์หลังตรวจสิทธิ์ ไม่เปิดแชร์ลิงก์ */
COLS.CONTENT_CATS = ['id', 'site', 'kind', 'name', 'icon', 'color'];
COLS.CONTENT = ['id', 'site', 'kind', 'cat', 'title', 'text', 'date', 'url', 'file', 'name', 'mime', 'size', 'access', 'state', 'updated_at', 'updated_by'];
PERMS['content.manage'] = 'จัดการไฟล์ดาวน์โหลด ลิงก์ ข่าว และหมวดหมู่ของเว็บ';
['owner', 'admin', 'site_admin'].forEach(function (r) { if (ROLES[r].can.indexOf('content.manage') < 0) ROLES[r].can.push('content.manage'); });
MENU_PAGES.push('content');
var KINDS = { file: 'ไฟล์ดาวน์โหลด', link: 'ลิงก์เว็บ', news: 'ข่าวประกาศ', info: 'ข้อมูลหน่วยงาน' };
var CONTENT_MAX = { items: 1000, cats: 100, bytes: 10485760, perMinute: 120 };
var OFFICE = 'application/vnd.openxmlformats-officedocument.';
var FILE_TYPES = { pdf: ['application/pdf', /^255044462d/], docx: [OFFICE + 'wordprocessingml.document', /^504b0304/], xlsx: [OFFICE + 'spreadsheetml.sheet', /^504b0304/], pptx: [OFFICE + 'presentationml.presentation', /^504b0304/],
  jpg: ['image/jpeg', /^ffd8ff/], jpeg: ['image/jpeg', /^ffd8ff/], png: ['image/png', /^89504e470d0a1a0a/], webp: ['image/webp', /^52494646.{8}57454250/] };

/* ---------- Google Drive (scope drive.file: เห็นเฉพาะไฟล์ที่ระบบนี้สร้าง) ---------- */
function drive_(path, o) {
  o = o || {}; o.muteHttpExceptions = true;
  o.headers = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  var r = UrlFetchApp.fetch('https://www.googleapis.com/' + path, o);
  if (r.getResponseCode() >= 300) { console.error('drive ' + r.getResponseCode()); throw new UserError_('ติดต่อที่เก็บไฟล์ไม่ได้ กรุณาลองใหม่'); }
  return r;
}
function driveNew_(meta) { return JSON.parse(drive_('drive/v3/files?fields=id', { method: 'post', contentType: 'application/json', payload: JSON.stringify(meta) }).getContentText()).id; }
function driveFolder_() {
  var id = props_().getProperty('CONTENT_FOLDER');
  if (id) return id;
  return locked_(function () {
    var now = props_().getProperty('CONTENT_FOLDER');
    if (now) return now;
    now = driveNew_({ name: 'CMS ไฟล์ของเว็บ (ห้ามแชร์)', mimeType: 'application/vnd.google-apps.folder' });
    props_().setProperty('CONTENT_FOLDER', now);
    return now;
  });
}
function driveSend_(f) {
  var id = driveNew_({ name: f.name, mimeType: f.mime, parents: [driveFolder_()] });
  try { drive_('upload/drive/v3/files/' + id + '?uploadType=media', { method: 'patch', contentType: f.mime, payload: f.bytes }); } catch (e) { driveTrash_(id); throw e; }
  return id;
}
function driveTrash_(id) { try { drive_('drive/v3/files/' + id, { method: 'patch', contentType: 'application/json', payload: '{"trashed":true}' }); } catch (e) { console.error('ลบไฟล์ใน Drive ไม่ได้'); } }

/* ---------- ตรวจข้อมูล ---------- */
function longText_(v) { return String(v === undefined || v === null ? '' : v).replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').trim(); }
/** เลขบัตรประชาชนที่ถูกต้องตามหลักตรวจสอบ ห้ามอยู่ในเนื้อหาเว็บ */
function hasCid_(s) {
  return (String(s).match(/\d(?:[ -]?\d){12,}/g) || []).some(function (m) {
    m = m.replace(/\D/g, '');
    for (var at = 0; at + 13 <= m.length; at++) { for (var i = 0, n = 0; i < 12; i++) n += m[at + i] * (13 - i); if ((11 - n % 11) % 10 === Number(m[at + 12])) return true; }
    return false;
  });
}
function contentSite_(id) {
  id = String(id);
  if (!has_(SITES, id) || SITES[id].archived || SITES[id].locked) throw new UserError_('ไม่พบเว็บนี้ หรือเว็บระงับอยู่');
  return id;
}
function kind_(v) { if (!has_(KINDS, String(v))) throw new UserError_('ประเภทเนื้อหาไม่ถูกต้อง'); return String(v); }
function contentFile_(q) {
  if (q.checked !== true) throw new UserError_('ยืนยันก่อนว่าไฟล์ไม่มีเลขบัตรประชาชนหรือข้อมูลสุขภาพรายบุคคล');
  var name = text_(q.name).replace(/[\\\/:*?"<>|]/g, '-'), type = FILE_TYPES[(/\.([a-z0-9]+)$/i.exec(name) || ['', ''])[1].toLowerCase()];
  if (!type || name.length > 150) throw new UserError_('รับไฟล์ PDF, Word (.docx), Excel (.xlsx), PowerPoint (.pptx), JPG, PNG และ WebP ชื่อไฟล์ไม่เกิน 150 ตัว');
  if (hasCid_(name)) throw new UserError_('ชื่อไฟล์มีเลขบัตรประชาชน');
  if (!/^[A-Za-z0-9+\/]+={0,2}$/.test(q.data)) throw new UserError_('อ่านไฟล์ไม่ได้ กรุณาเลือกใหม่');
  var bytes = Utilities.base64Decode(q.data);
  if (bytes.length > CONTENT_MAX.bytes) throw new UserError_('ไฟล์ใหญ่เกิน 10 MB');
  if (!type[1].test(hex_(bytes.slice(0, 12)))) throw new UserError_('เนื้อไฟล์ไม่ตรงกับนามสกุล');
  return { name: name, mime: type[0], bytes: bytes };
}
function contentFields_(q) {
  var o = { title: webText_(q.title, 'ชื่อรายการ', 200), text: longText_(q.text), date: text_(q.date), url: text_(q.url), cat: text_(q.cat), access: q.access === 'login' ? 'login' : 'public' };
  if (o.text.length > 5000) throw new UserError_('รายละเอียดยาวเกิน 5,000 ตัว');
  if (o.date && (!/^\d{4}-\d\d-\d\d$/.test(o.date) || isNaN(Date.parse(o.date)))) throw new UserError_('วันที่ไม่ถูกต้อง');
  if (o.url && (o.url.length > 500 || !/^https:\/\/[^\s"'<>\\]+$/.test(o.url))) throw new UserError_('ลิงก์ต้องขึ้นต้นด้วย https://');
  if (hasCid_(o.title + '\n' + o.text)) throw new UserError_('พบเลขบัตรประชาชนในเนื้อหา กรุณาลบออก');
  return o;
}

/* ---------- ฝั่งผู้ดูแล ---------- */
function contentReply_(site, me) {
  var mine = function (r) { return r.site === site; };
  return ok_({ site: site, kinds: KINDS, cats: rows_('CONTENT_CATS').filter(mine), items: rows_('CONTENT').filter(mine).map(function (r) { var o = ok_(r); delete o.ok; delete o.updated_by; o.file = !!r.file; return o; }), audit: auditFor_(me) });
}
/** แก้ชีตภายใต้ล็อก ล้างแคช และคืนรายการล่าสุด; fn คืน [การกระทำ, รายละเอียด] */
function contentChange_(q, me, fn) {
  var site = contentSite_(q.site);
  return locked_(function () {
    var note = fn(site);
    SpreadsheetApp.flush(); clear_('content:' + site); // เขียนให้เสร็จก่อนล้างแคช คนอื่นจึงไม่จำค่าเก่า
    audit_(me.email, 'web_content', '', site, note);
    return contentReply_(site, me);
  });
}
function saveContent_(q, me) {
  contentSite_(q.site);
  var kind = kind_(q.kind), next = contentFields_(q), f = q.data ? contentFile_(q) : null, sent = '', old = '';
  if (kind === 'link' && !next.url) throw new UserError_('กรอกลิงก์');
  if (kind === 'link' && f) throw new UserError_('ลิงก์แนบไฟล์ไม่ได้');
  if (f) { sent = driveSend_(f); if (kind === 'file') next.url = ''; }
  try {
    var out = contentChange_(q, me, function (site) {
      var all = rows_('CONTENT'), r = q.id ? all.filter(function (x) { return x.id === String(q.id) && x.site === site && x.kind === kind; })[0] : null;
      if (q.id && !r) throw new UserError_('ไม่พบรายการนี้');
      if (r && r.updated_at !== String(q.was)) throw new UserError_('มีคนแก้รายการนี้หลังจากคุณเปิดหน้า กรุณาโหลดใหม่ก่อน');
      if (!rows_('CONTENT_CATS').some(function (c) { return c.id === next.cat && c.site === site && c.kind === kind; })) throw new UserError_('เลือกหมวด');
      if (!r) {
        if (all.filter(function (x) { return x.site === site; }).length >= CONTENT_MAX.items) throw new UserError_('มีได้ไม่เกิน ' + CONTENT_MAX.items + ' รายการต่อเว็บ');
        r = { id: 'c' + random_().slice(0, 16), site: site, kind: kind, state: 'on', file: '', name: '', mime: '', size: '' };
        all.push(r);
      }
      Object.keys(next).forEach(function (k) { r[k] = next[k]; });
      if (f || q.drop === true || (kind === 'file' && next.url)) { old = r.file; r.file = sent; r.name = f ? f.name : ''; r.mime = f ? f.mime : ''; r.size = f ? String(f.bytes.length) : ''; }
      if (kind === 'file' && !r.file && !r.url) throw new UserError_('เลือกไฟล์ หรือกรอกลิงก์ของไฟล์');
      r.updated_at = stamp_(); r.updated_by = me.email;
      write_('CONTENT', all);
      return (q.id ? 'แก้' : 'เพิ่ม') + KINDS[kind] + ': ' + r.title + (f ? ' (' + f.name + ')' : '');
    });
  } catch (e) { if (sent) driveTrash_(sent); throw e; }
  if (old) driveTrash_(old);
  return out;
}
/** เรียงแถวของรายการที่ส่งมาใหม่ โดยแถวอื่นอยู่ที่เดิม */
function reorder_(all, ids, ok) {
  ids = [].concat(ids || []).map(String);
  var by = {}; all.forEach(function (r) { if (ok(r)) by[r.id] = r; });
  if (!ids.length || ids.some(function (k, i) { return !has_(by, k) || ids.indexOf(k) !== i; })) throw new UserError_('รายการเปลี่ยนไปแล้ว กรุณาโหลดใหม่ก่อน');
  var i = 0;
  return all.map(function (r) { return ids.indexOf(r.id) >= 0 && ok(r) ? by[ids[i++]] : r; });
}
function itemContent_(q, me) {
  var trash = '', out = contentChange_(q, me, function (site) {
    var all = rows_('CONTENT'), mine = function (r) { return r.site === site; };
    if (q.do === 'order') { write_('CONTENT', reorder_(all, q.ids, mine)); return 'เรียงลำดับรายการ'; }
    var r = all.filter(function (x) { return mine(x) && x.id === String(q.id); })[0];
    if (!r) throw new UserError_('ไม่พบรายการนี้');
    if (q.do === 'on' || q.do === 'off') { r.state = q.do; r.updated_at = stamp_(); write_('CONTENT', all); return (q.do === 'on' ? 'เปิด: ' : 'ปิด: ') + r.title; }
    if (q.do !== 'delete') throw new UserError_('คำสั่งไม่ถูกต้อง');
    trash = r.file; write_('CONTENT', all.filter(function (x) { return x !== r; })); return 'ลบ: ' + r.title;
  });
  if (trash) driveTrash_(trash);
  return out;
}
function catContent_(q, me) {
  var kind = kind_(q.kind);
  return contentChange_(q, me, function (site) {
    var all = rows_('CONTENT_CATS'), mine = function (c) { return c.site === site && c.kind === kind; }, c = all.filter(function (x) { return mine(x) && x.id === String(q.id); })[0];
    if (q.do === 'order') { write_('CONTENT_CATS', reorder_(all, q.ids, mine)); return 'เรียงหมวด' + KINDS[kind]; }
    if (q.do !== 'add' && !c) throw new UserError_('ไม่พบหมวดนี้');
    if (q.do === 'delete') {
      var items = rows_('CONTENT'), used = items.filter(function (r) { return r.site === site && r.cat === c.id; });
      if (used.length) {
        if (q.to === c.id || !all.some(function (x) { return mine(x) && x.id === q.to; })) throw new UserError_('หมวดนี้มี ' + used.length + ' รายการ เลือกหมวดที่จะย้ายไปก่อน');
        used.forEach(function (r) { r.cat = q.to; }); write_('CONTENT', items);
      }
      write_('CONTENT_CATS', all.filter(function (x) { return x !== c; })); return 'ลบหมวด: ' + c.name;
    }
    if (q.do !== 'add' && q.do !== 'edit') throw new UserError_('คำสั่งไม่ถูกต้อง');
    var name = webText_(q.name, 'ชื่อหมวด', 60);
    if (all.some(function (x) { return mine(x) && x !== c && x.name === name; })) throw new UserError_('มีหมวดชื่อนี้แล้ว');
    if (!c) { if (all.filter(function (x) { return x.site === site; }).length >= CONTENT_MAX.cats) throw new UserError_('มีหมวดได้ไม่เกิน ' + CONTENT_MAX.cats + ' หมวดต่อเว็บ'); c = { id: 'g' + random_().slice(0, 12), site: site, kind: kind }; all.push(c); }
    c.name = name; c.icon = /^[a-zA-Z]{1,20}$/.test(q.icon || '') ? q.icon : 'folder'; c.color = SITE_COLORS.indexOf(q.color) >= 0 ? q.color : 'blue';
    write_('CONTENT_CATS', all); return (q.do === 'add' ? 'เพิ่มหมวด: ' : 'แก้หมวด: ') + name;
  });
}
/** เรียกจาก webState_ ตอนลบเว็บออกจากทะเบียน คืนไฟล์ที่ต้องทิ้งหลังปลดล็อก */
function dropContent_(ids) {
  var gone = function (r) { return ids.indexOf(r.site) >= 0; }, all = rows_('CONTENT'), files = all.filter(gone).map(function (r) { return r.file; }).filter(String);
  if (all.some(gone)) write_('CONTENT', all.filter(function (r) { return !gone(r); }));
  write_('CONTENT_CATS', rows_('CONTENT_CATS').filter(function (r) { return !gone(r); }));
  ids.forEach(function (k) { clear_('content:' + k); });
  files.forEach(driveTrash_);
}
ADMIN_ACTIONS['admin.content.get'] = { can: 'sites.view', run: function (q, me) { return contentReply_(contentSite_(q.site), me); } };
ADMIN_ACTIONS['admin.content.save'] = { can: 'content.manage', run: saveContent_ };
ADMIN_ACTIONS['admin.content.upload'] = { can: 'content.manage', run: saveContent_ }; // ชื่อแยกเพื่อให้ doPost รับคำขอขนาดใหญ่เฉพาะคำสั่งนี้
ADMIN_ACTIONS['admin.content.item'] = { can: 'content.manage', run: itemContent_ };
ADMIN_ACTIONS['admin.content.cat'] = { can: 'content.manage', run: catContent_ };

/* ---------- ฝั่งเว็บ ---------- */
/** รายการที่เปิดอยู่ของเว็บ (มีรายการที่ต้องล็อกอินด้วย ห้ามส่งออกตรงๆ) */
function liveContent_(site) {
  var cache = CacheService.getScriptCache(), key = 'content:' + site, saved = cache.get(key);
  if (saved) return JSON.parse(saved);
  var mine = function (r) { return r.site === site; }, out = { cats: rows_('CONTENT_CATS').filter(mine), items: rows_('CONTENT').filter(function (r) { return mine(r) && r.state === 'on'; }) };
  try { cache.put(key, JSON.stringify(out), 600); } catch (e) { /* เกินขนาดแคช: อ่านชีตทุกครั้ง */ }
  return out;
}
function contentMember_(token, site) { var u = token ? sessionUser_(token) : null; return !!u && (u.admin === true || allowed_(u, site)); }
ACTIONS.content = function (q) {
  var site = String(q.site);
  if (!has_(SITES, site) || SITES[site].archived) return no_('ไม่พบเว็บนี้');
  var c = liveContent_(site), member = contentMember_(q.session, site);
  return ok_({ member: member, cats: c.cats.map(function (x) { return { id: x.id, kind: x.kind, name: x.name, icon: x.icon, color: x.color }; }), items: c.items.map(function (r) {
    var o = { id: r.id, kind: r.kind, cat: r.cat, title: r.title, date: r.date || r.updated_at.slice(0, 10) };
    if (r.access === 'login' && !member) { o.locked = true; return o; }
    o.text = r.text; o.url = r.url; if (r.file) o.file = { name: r.name, mime: r.mime, size: Number(r.size) };
    return o;
  }) });
};
ACTIONS['content.file'] = function (q) {
  var site = String(q.site), r = has_(SITES, site) && !SITES[site].archived && liveContent_(site).items.filter(function (x) { return x.id === String(q.id) && x.file; })[0];
  if (!r) return no_('ไม่พบไฟล์นี้');
  if (r.access === 'login' && !contentMember_(q.session, site)) return no_('กรุณาเข้าสู่ระบบก่อนดาวน์โหลด', { auth: false });
  if (bump_('dl:' + Math.floor(now_() / 60000), 120) > CONTENT_MAX.perMinute) return no_('มีผู้ดาวน์โหลดจำนวนมาก กรุณาลองใหม่ในอีกสักครู่');
  return ok_({ name: r.name, mime: r.mime, data: Utilities.base64Encode(drive_('drive/v3/files/' + r.file + '?alt=media').getContent()) });
};
/** เจ้าของรันจากตัวแก้ไขหนึ่งครั้งก่อนเผยแพร่รุ่นใหม่: ขอสิทธิ์ Drive แล้วลองเขียน อ่าน และทิ้งไฟล์ทดสอบ */
function checkContentDrive() {
  requireOwnerRun_();
  var bytes = Utilities.base64Decode('JVBERi0xLjQK'), id = driveSend_({ name: 'ทดสอบ.pdf', mime: 'application/pdf', bytes: bytes });
  var back = Utilities.base64Encode(drive_('drive/v3/files/' + id + '?alt=media').getContent());
  driveTrash_(id);
  Logger.log(back === 'JVBERi0xLjQK' ? 'ใช้ที่เก็บไฟล์ได้' : 'อ่านไฟล์กลับมาไม่ตรง ห้ามเผยแพร่');
}
