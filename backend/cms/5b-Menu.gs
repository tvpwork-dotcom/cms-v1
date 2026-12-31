/* ---------- เมนูซ้ายของหลังบ้าน: หมวด > เมนู > เมนูย่อย ----------
 * เก็บเป็น JSON ในแท็บ CONFIG ใช้ร่วมกันทุกคน ว่าง = เมนูมาตรฐานของหน้าเว็บ
 * เมนูเป็นการจัดหน้าจอเท่านั้น สิทธิ์ยังตรวจตามระดับผู้ใช้ทุกคำสั่ง */
var MENU_PAGES = ['overview', 'users', 'pending', 'staff', 'hub', 'sites', 'tabs', 'webs', 'audit', 'security', 'migrate', 'menu', 'account'];
var MENU_MAX = { groups: 20, items: 200 };
function readConfig_(key) { var r = rows_('CONFIG').filter(function (x) { return x.key === key; })[0]; return r ? r.value : ''; }
function writeConfig_(key, value) {
  var rows = rows_('CONFIG').filter(function (x) { return x.key !== key; });
  if (value) rows.push({ key: key, value: value });
  write_('CONFIG', rows);
}
function readMenu_() { var v = readConfig_('menu'); return v ? JSON.parse(v) : null; }
/** ตรวจและคืนเฉพาะช่องที่รู้จัก */
function cleanMenu_(menu) {
  var pages = {}, count = 0;
  function name(v) {
    var t = text_(v);
    if (!t || t.length > 60) throw new UserError_('ชื่อเมนูต้องมี และยาวไม่เกิน 60 ตัว');
    return t;
  }
  function item(m, deep) {
    if (!m || ++count > MENU_MAX.items) throw new UserError_('เมนูไม่ถูกต้อง หรือมีมากเกิน ' + MENU_MAX.items + ' รายการ');
    var o = { type: String(m.type), name: name(m.name), icon: /^[a-zA-Z]{1,20}$/.test(m.icon || '') ? m.icon : 'list', color: SITE_COLORS.indexOf(m.color) >= 0 ? m.color : 'blue' };
    if (m.hidden === true) o.hidden = true;
    if (o.type === 'page') {
      if (MENU_PAGES.indexOf(m.page) < 0 || pages[m.page]) throw new UserError_('หน้าในเมนูไม่ถูกต้องหรือซ้ำ');
      if (o.hidden && m.page === 'menu') throw new UserError_('ซ่อนหน้าจัดการเมนูไม่ได้ เพราะจะแก้กลับไม่ได้');
      o.page = m.page; pages[m.page] = true;
    } else if (o.type === 'link') {
      o.url = text_(m.url);
      if (o.url.length > 500 || !/^https:\/\/[^\s"'<>\\]+$/.test(o.url)) throw new UserError_('ลิงก์ของ "' + o.name + '" ต้องขึ้นต้นด้วย https://');
    } else if (o.type === 'folder' && !deep) {
      o.items = (Array.isArray(m.items) ? m.items : []).map(function (x) { return item(x, true); });
    } else throw new UserError_('เมนูย่อยซ้อนได้ชั้นเดียว');
    return o;
  }
  if (!Array.isArray(menu) || !menu.length || menu.length > MENU_MAX.groups) throw new UserError_('ต้องมีอย่างน้อยหนึ่งหมวด และไม่เกิน ' + MENU_MAX.groups + ' หมวด');
  var out = menu.map(function (g) {
    var o = { name: name(g && g.name), items: (Array.isArray(g.items) ? g.items : []).map(function (x) { return item(x, false); }) };
    if (g.hidden === true) o.hidden = true;
    return o;
  });
  if (!out.some(function (g) { return !g.hidden && g.items.some(function (m) { return m.page === 'menu' || (!m.hidden && m.items && m.items.some(function (x) { return x.page === 'menu'; })); }); })) throw new UserError_('ต้องมีหน้าจัดการเมนูอยู่ในเมนูที่ไม่ถูกซ่อน เพราะจะแก้กลับไม่ได้');
  return out;
}
/** q.was = เมนูที่ผู้แก้เห็นตอนเริ่ม กันสองคนแก้ทับกัน; q.menu = null คือกลับเป็นเมนูมาตรฐาน */
function saveMenu_(q, me) {
  var next = q.menu === null ? '' : JSON.stringify(cleanMenu_(q.menu));
  if (next.length > 45000) throw new UserError_('เมนูใหญ่เกินไป');
  return locked_(function () {
    if (JSON.stringify(q.was || null) !== JSON.stringify(readMenu_())) throw new UserError_('มีคนแก้เมนูหลังจากคุณเปิดหน้านี้ กรุณากดโหลดใหม่ก่อน');
    writeConfig_('menu', next);
    audit_(me.email, 'menu', '', '', next ? 'บันทึกเมนูใหม่' : 'กลับเป็นเมนูมาตรฐาน');
    return ok_({ menu: readMenu_(), audit: auditFor_(me) });
  });
}
