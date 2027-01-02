/* ---------- ทะเบียนเว็บ: เพิ่มเว็บได้จากหน้า CMS ไม่ต้องแก้โค้ด ----------
 * เก็บในแท็บ WEBS ถ้าแท็บว่างใช้เว็บเดิม 4 เว็บ (BASE_SITES) */
function baseRow_(k) {
  var b = BASE_SITES[k];
  return { id: k, name: b.name, url: b.url, category: b.category, icon: b.icon, color: b.color, state: 'active', tabs: JSON.stringify(BASE_TABS[k]), created_at: '', updated_at: '' };
}
function webRows_() {
  var rows = rows_('WEBS'), have = {};
  rows.forEach(function (r) { have[r.id] = true; });
  return Object.keys(BASE_SITES).filter(function (k) { return !have[k]; }).map(baseRow_).concat(rows);
}
/** เตรียม SITES ของคำขอนี้ คำสั่งสมาชิกใช้ฉบับย่อจากแคช จึงไม่ช้าลงเมื่อมีหลายเว็บ */
function loadSites_(full) {
  var cache = CacheService.getScriptCache(), saved = full ? null : cache.get('sites');
  if (saved) { SITES = JSON.parse(saved); return; }
  var sites = {}, tabs = {};
  webRows_().forEach(function (r) {
    var b = has_(BASE_SITES, r.id) ? BASE_SITES[r.id] : null;
    sites[r.id] = { name: r.name, url: r.url, file: b ? b.file : 'site-status-' + r.id + '.json', category: r.category, icon: r.icon, color: r.color, base: !!b, locked: !!(b && b.locked), archived: r.state === 'archived' };
    tabs[r.id] = JSON.parse(r.tabs || '[]');
  });
  SITES = sites; SITE_TABS = tabs;
  try { cache.put('sites', JSON.stringify(sites), 600); } catch (e) { cache.remove('sites'); } // เกินขนาดแคช: อ่านชีตแทน
}
function saveWebs_(rows) { write_('WEBS', rows); clear_('sites'); loadSites_(true); }
function siteList_() {
  return Object.keys(SITES).map(function (k) {
    var s = SITES[k];
    return { id: k, name: s.name, url: s.url, category: s.category, icon: s.icon, color: s.color, base: s.base, locked: s.locked, archived: s.archived, file: s.file, tabs: SITE_TABS[k] };
  });
}

/* ---------- สิทธิ์รายเว็บ ----------
 * เว็บเดิมใช้คอลัมน์ sites แบบเดิม (ว่าง = ทุกเว็บเดิม) จึงย้อนกลับได้ เว็บใหม่ใช้คอลัมน์ webs และไม่มีใครเข้าได้จนกว่าจะให้สิทธิ์ */
function granted_(u, site) {
  if (has_(BASE_SITES, site)) return !u.sites || u.sites.split(',').indexOf(site) >= 0;
  return u.webs === '*' || String(u.webs || '').split(',').indexOf(site) >= 0;
}
function openSites_(u) { return Object.keys(SITES).filter(function (k) { return !SITES[k].archived && granted_(u, k); }); }
/** เว็บแรกที่ใช้ได้ สำหรับใส่ลิงก์ในอีเมล */
function homeSite_(u) { return openSites_(u).filter(function (k) { return !SITES[k].locked; })[0] || 'v2'; }
function wantedSites_(q) {
  var all = Object.keys(SITES).filter(function (k) { return !SITES[k].archived; }), wanted = [].concat(q.sites || []).map(String);
  if (!wanted.length || wanted.some(function (k) { return all.indexOf(k) < 0; })) throw new UserError_('เลือกเว็บไซต์อย่างน้อยหนึ่งเว็บ');
  return all.filter(function (k) { return wanted.indexOf(k) >= 0; });
}
/** ตั้งสิทธิ์ตามรายการ โดยคงสิทธิ์ของเว็บที่อยู่ในคลังไว้ */
function setSites_(u, list, future) {
  var keep = function (k) { return list.indexOf(k) >= 0 || (SITES[k].archived && granted_(u, k)); };
  var base = Object.keys(BASE_SITES), mine = base.filter(keep), extra = Object.keys(SITES).filter(function (k) { return !SITES[k].base && keep(k); });
  u.sites = mine.length === base.length ? '' : mine.join(',') || 'none'; // ว่างแปลว่าทุกเว็บเดิม จึงต้องเขียน none เมื่อไม่ให้เลย
  u.webs = future ? '*' : extra.join(',');
}

/* ---------- เพิ่ม แก้ไข เก็บเข้าคลัง ---------- */
function webText_(v, label, max) {
  var t = text_(v);
  if (!t || t.length > max) throw new UserError_(label + 'ต้องมี และยาวไม่เกิน ' + max + ' ตัว');
  return t;
}
/** ลิงก์ตั้งรหัสผ่านและรหัสเข้าดูเว็บถูกส่งไปที่ URL นี้ จึงจำกัดโดเมนสำหรับผู้ที่ไม่ใช่เจ้าของระบบ */
function webUrl_(v, me, old) {
  var url = text_(v), m = /^https:\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)(\/[A-Za-z0-9._~\/-]*)?$/i.exec(url);
  if (!m || url.length > 200) throw new UserError_('URL ต้องขึ้นต้นด้วย https:// และไม่มีเครื่องหมาย ? หรือ #');
  if (!m[2]) url += '/';
  var host = m[1].toLowerCase(), ok = setting_('SITE_DOMAINS').split(',').some(function (d) { d = d.trim().toLowerCase(); return d && (host === d || host.slice(-d.length - 1) === '.' + d); });
  if (!ok && url !== old && me.role !== 'owner') throw new UserError_('เฉพาะเจ้าของระบบใช้โดเมนอื่นนอกจาก ' + setting_('SITE_DOMAINS') + ' ได้');
  return url;
}
function webTabs_(v) {
  var list = Array.isArray(v) ? v : [], seen = {};
  if (list.length > MAX_TABS) throw new UserError_('แท็บมากเกิน ' + MAX_TABS);
  return list.map(function (t) {
    var id = text_(t && t[0]), name = text_(t && t[1]);
    if (!/^[A-Za-z0-9_-]{1,40}(\/[A-Za-z0-9_-]{1,40})?$/.test(id) || !name || name.length > 150) throw new UserError_('แท็บ "' + (id || name).slice(0, 40) + '" ไม่ถูกต้อง รหัสใช้ a-z 0-9 _ - และต้องมีชื่อ');
    if (seen[id]) throw new UserError_('รหัสแท็บซ้ำ: ' + id);
    seen[id] = true;
    return [id, name];
  });
}
function webFields_(q, me, old) {
  return { name: webText_(q.name, 'ชื่อเว็บ', 100), url: webUrl_(q.url, me, old), category: text_(q.category).slice(0, 60) || 'ทั่วไป',
    icon: /^[a-zA-Z]{1,20}$/.test(q.icon || '') ? q.icon : 'globe', color: SITE_COLORS.indexOf(q.color) >= 0 ? q.color : 'blue', tabs: JSON.stringify(webTabs_(q.tabs)) };
}
function webReply_(me, extra) {
  var o = { sites: siteList_(), users: can_(me, 'users.view') ? users_() : [], audit: auditFor_(me) };
  Object.keys(extra || {}).forEach(function (k) { o[k] = extra[k]; });
  return ok_(o);
}
/** เพิ่มเว็บหนึ่งหรือหลายเว็บ ผิดเว็บเดียวก็ไม่เพิ่มเลย; grant = all ให้บัญชีที่ใช้งานได้ทุกคนเข้าได้; start = open ไม่บังคับล็อกอิน (เว็บเดิมที่เปิดสาธารณะอยู่), link เก็บเป็นลิงก์อย่างเดียว ไม่สร้างไฟล์สถานะ */
function addWebs_(q, me) {
  var list = Array.isArray(q.webs) ? q.webs : [];
  if (!list.length || list.length > 100) throw new UserError_('เพิ่มได้ครั้งละ 1 ถึง 100 เว็บ');
  return locked_(function () {
    loadSites_(true);
    if (Object.keys(SITES).length + list.length > MAX_SITES) throw new UserError_('มีเว็บได้ไม่เกิน ' + MAX_SITES + ' เว็บ');
    var files = {}, urls = {}, rows = webRows_();
    Object.keys(SITES).forEach(function (k) { files[SITES[k].file] = true; urls[SITES[k].url.toLowerCase()] = true; });
    var fresh = list.map(function (w, i) {
      try {
        var id = text_(w && w.id), r;
        if (!/^[a-z][a-z0-9-]{1,30}$/.test(id) || ['cms', 'none', 'admin'].indexOf(id) >= 0) throw new UserError_('รหัสเว็บใช้ a-z 0-9 และ - ยาว 2 ถึง 31 ตัว ขึ้นต้นด้วยตัวอักษร');
        r = webFields_(w, me);
        if (has_(SITES, id) || files['site-status-' + id + '.json']) throw new UserError_('รหัสเว็บซ้ำ: ' + id);
        if (urls[r.url.toLowerCase()]) throw new UserError_('URL ซ้ำ: ' + r.url);
        files['site-status-' + id + '.json'] = urls[r.url.toLowerCase()] = true;
        r.id = id; r.state = 'active'; r.created_at = r.updated_at = stamp_();
        return r;
      } catch (e) { if (e.user && list.length > 1) e.message = 'บรรทัดที่ ' + (i + 1) + ': ' + e.message; throw e; }
    });
    var ids = fresh.map(function (r) { return r.id; });
    saveWebs_(rows.concat(fresh));
    if (q.grant === 'all') {
      var users = rows_('USERS');
      users.forEach(function (u) { if (u.status === 'ACTIVE' && u.webs !== '*') u.webs = (u.webs ? u.webs.split(',') : []).concat(ids).join(','); });
      write_('USERS', users);
    }
    audit_(me.email, 'web_add', '', ids.length === 1 ? ids[0] : '', fresh.map(function (r) { return r.name; }).join(', ') + (q.grant === 'all' ? ' (ให้ทุกบัญชีเข้าได้)' : ''));
    return webReply_(me, q.start === 'link' ? {} : statusAfter_(ids, q.start === 'open'));
  });
}
/** เว็บถูกเพิ่มแล้วแม้ GitHub ล่ม สร้างไฟล์สถานะทีหลังได้จากหน้าเว็บ */
function statusAfter_(ids, open) {
  try { initStatuses_(ids, open); return { statuses: readStatuses_() }; }
  catch (e) { if (!e.user) console.error(e.message); return { warning: 'บันทึกทะเบียนแล้ว แต่สร้างไฟล์สถานะไม่สำเร็จ: ' + (e.user ? e.message : 'ติดต่อ GitHub ไม่ได้') }; }
}
function editWeb_(q, me) {
  return locked_(function () {
    loadSites_(true);
    var id = String(q.id), rows = webRows_(), r = rows.filter(function (x) { return x.id === id; })[0];
    if (!r) throw new UserError_('ไม่พบเว็บนี้');
    if (SITES[id].locked) throw new UserError_('เว็บนี้ระงับการใช้งานชั่วคราว แก้จาก CMS ไม่ได้');
    var next = webFields_(q, me, r.url), label = { name: 'ชื่อ', url: 'URL', category: 'หมวด', icon: 'ไอคอน', color: 'สี', tabs: 'รายการแท็บ' };
    if (Object.keys(SITES).some(function (k) { return k !== id && SITES[k].url.toLowerCase() === next.url.toLowerCase(); })) throw new UserError_('URL ซ้ำ: ' + next.url);
    var changed = Object.keys(next).filter(function (k) { return r[k] !== next[k]; });
    if (changed.length) {
      changed.forEach(function (k) { r[k] = next[k]; });
      r.updated_at = stamp_();
      saveWebs_(rows);
      audit_(me.email, 'web_edit', '', id, changed.map(function (k) { return label[k]; }).join(', '));
    }
    return webReply_(me);
  });
}
/** ลำดับการแสดง: ต้องส่งรหัสครบทุกเว็บ */
function orderWebs_(q, me) {
  var ids = [].concat(q.ids || []).map(String);
  return locked_(function () {
    loadSites_(true);
    var rows = webRows_(), by = {};
    rows.forEach(function (r) { by[r.id] = r; });
    if (ids.length !== rows.length || ids.some(function (k, i) { return !has_(by, k) || ids.indexOf(k) !== i; })) throw new UserError_('รายการเว็บเปลี่ยนไปแล้ว กรุณากดโหลดใหม่ก่อน');
    saveWebs_(ids.map(function (k) { return by[k]; }));
    audit_(me.email, 'web_order', '', '', '');
    return ok_({ sites: siteList_(), audit: auditFor_(me) });
  });
}
/** archive: ซ่อนจากหน้าจัดการและล็อกอินไม่ได้ ค่าทั้งหมดยังอยู่; delete: ลบออกจากทะเบียนพร้อมสิทธิ์ ไฟล์สถานะใน GitHub ไม่ถูกลบ
 * เว็บเดิม 4 เว็บผูกกับระบบสมาชิก: เจ้าของระบบเก็บเข้าคลังได้ แต่ลบถาวรไม่ได้ */
function webState_(q, me) {
  var what = String(q.do), ids = [].concat(q.ids || []).map(String);
  if (['archive', 'restore', 'delete'].indexOf(what) < 0 || !ids.length) throw new UserError_('คำสั่งไม่ถูกต้อง');
  return locked_(function () {
    loadSites_(true);
    if (ids.some(function (k) { return !has_(SITES, k); })) throw new UserError_('ไม่พบเว็บนี้');
    if (ids.some(function (k) { return SITES[k].locked; })) throw new UserError_('เว็บนี้ระงับการใช้งานชั่วคราว แก้จาก CMS ไม่ได้');
    if (what === 'delete' && ids.some(function (k) { return SITES[k].base; })) throw new UserError_('เว็บเดิมของระบบลบถาวรไม่ได้ ให้เก็บเข้าคลังแทน');
    if (me.role !== 'owner' && ids.some(function (k) { return SITES[k].base; })) throw new UserError_('เฉพาะเจ้าของระบบเก็บเว็บเดิมของระบบเข้าคลังหรือนำกลับได้');
    var names = ids.map(function (k) { return SITES[k].name + (what === 'delete' ? ' (' + k + ' ' + SITES[k].url + ')' : ''); }).join(', '), rows = webRows_();
    if (what === 'delete') {
      rows = rows.filter(function (r) { return ids.indexOf(r.id) < 0; });
      var users = rows_('USERS'); // เพิ่มรหัสเดิมกลับมาภายหลัง สิทธิ์เก่าต้องไม่ตามมา
      users.forEach(function (u) { if (u.webs && u.webs !== '*') u.webs = u.webs.split(',').filter(function (k) { return ids.indexOf(k) < 0; }).join(','); });
      write_('USERS', users);
      dropContent_(ids);
    } else rows.forEach(function (r) { if (ids.indexOf(r.id) >= 0) { r.state = what === 'archive' ? 'archived' : 'active'; r.updated_at = stamp_(); } });
    saveWebs_(rows);
    audit_(me.email, 'web_' + what, '', ids.length === 1 && what !== 'delete' ? ids[0] : '', names);
    var extra = {};
    try { extra.statuses = readStatuses_(); } catch (e) { console.error(e.message); }
    return webReply_(me, extra);
  });
}

/* ---------- หมวดเว็บ ----------
 * ชื่อหมวดอยู่ในช่อง category ของแต่ละเว็บ ส่วนลำดับ ไอคอน สี และหมวดที่ยังไม่มีเว็บ เก็บเป็น JSON ใน CONFIG */
function readCats_() { var v = readConfig_('web_cats'); return v ? JSON.parse(v) : []; }
/** หมวดทั้งหมด = ที่บันทึกไว้ ตามด้วยหมวดที่มาจากเว็บแต่ยังไม่เคยจัด */
function allCats_(rows) {
  var list = readCats_(), have = {};
  list.forEach(function (c) { have['c:' + c.name] = true; });
  rows.forEach(function (r) { if (r.category && !have['c:' + r.category]) { have['c:' + r.category] = true; list.push({ name: r.category }); } });
  return list;
}
/** do: add | edit (was = ชื่อเดิม) | delete (to = หมวดที่ย้ายเว็บไป) | order (names ครบทุกหมวด) */
function webCats_(q, me) {
  var what = String(q.do), key = function (v) { return text_(v).toLowerCase(); };
  if (['add', 'edit', 'delete', 'order'].indexOf(what) < 0) throw new UserError_('คำสั่งไม่ถูกต้อง');
  return locked_(function () {
    loadSites_(true);
    var rows = webRows_(), cats = allCats_(rows), moved = 0, detail = '';
    var find = function (v) { var c = cats.filter(function (x) { return x.name === String(v); })[0]; if (!c) throw new UserError_('ไม่พบหมวดนี้ กรุณากดโหลดใหม่ก่อน'); return c; };
    var move = function (from, to) { rows.forEach(function (r) { if (r.category === from) { r.category = to; r.updated_at = stamp_(); moved++; } }); };
    if (what === 'add' || what === 'edit') {
      var old = what === 'edit' ? find(q.was) : null, name = webText_(q.name, 'ชื่อหมวด', 60);
      if (cats.some(function (c) { return c !== old && key(c.name) === key(name); })) throw new UserError_('มีหมวดชื่อนี้อยู่แล้ว');
      if (!old && cats.length >= 100) throw new UserError_('มีหมวดได้ไม่เกิน 100 หมวด');
      var c = old || {}, was = c.name;
      c.name = name; c.icon = /^[a-zA-Z]{1,20}$/.test(q.icon || '') ? q.icon : 'folder'; c.color = SITE_COLORS.indexOf(q.color) >= 0 ? q.color : 'blue';
      if (!old) cats.push(c); else if (was !== name) move(was, name);
      detail = old ? (was === name ? 'แก้ไอคอนหรือสี: ' + name : 'เปลี่ยนชื่อ ' + was + ' เป็น ' + name) : 'เพิ่ม ' + name;
    } else if (what === 'delete') {
      var gone = find(q.name);
      if (rows.some(function (r) { return r.category === gone.name; })) {
        if (!q.to || q.to === gone.name) throw new UserError_('หมวดนี้ยังมีเว็บอยู่ เลือกหมวดที่จะย้ายเว็บไปก่อน');
        move(gone.name, find(q.to).name);
      }
      cats = cats.filter(function (x) { return x !== gone; });
      detail = 'ลบ ' + gone.name + (moved ? ' ย้าย ' + moved + ' เว็บไป ' + q.to : '');
    } else {
      var names = [].concat(q.names || []).map(String);
      if (names.length !== cats.length || names.some(function (n, i) { return names.indexOf(n) !== i; })) throw new UserError_('รายการหมวดเปลี่ยนไปแล้ว กรุณากดโหลดใหม่ก่อน');
      cats = names.map(find);
      detail = 'เรียงลำดับหมวด';
    }
    if (moved) saveWebs_(rows);
    writeConfig_('web_cats', JSON.stringify(cats));
    audit_(me.email, 'web_cat', '', '', detail);
    return ok_({ cats: readCats_(), sites: siteList_(), audit: auditFor_(me) });
  });
}
