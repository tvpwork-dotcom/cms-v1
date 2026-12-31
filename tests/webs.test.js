const test = require('node:test'), assert = require('node:assert');
const scenario = require('./scenario.js');
const M = 'malee@example.com', W = 'wichai@example.com', O = 'orathai@example.com';
const web = (id, x) => ({ id, name: 'เว็บ ' + id, url: `https://${id}.datamindsets.net/`, category: 'ทดสอบ', icon: 'chart', color: 'pink', tabs: [['home', 'หน้าแรก'], ['report', 'รายงาน']], ...x });
const boot = (s, t) => s.admin(t, 'admin.boot');

test('เพิ่มเว็บจากหน้า CMS: ไฟล์สถานะเริ่มแบบบังคับล็อกอิน และไม่มีใครเข้าได้จนกว่าจะให้สิทธิ์', () => {
  const s = scenario(), t = s.start(), real = JSON.stringify(Object.entries(s.w.github).filter(([k]) => k.startsWith(s.LIVE)));
  const r = s.admin(t, 'admin.webs.add', { webs: [web('newweb')] });
  assert.equal(r.ok, true); assert.equal(r.warning, undefined);
  assert.equal(r.statuses.newweb.login_required, true); assert.equal(r.statuses.newweb.sandbox, true);
  assert.equal(JSON.stringify(Object.entries(s.w.github).filter(([k]) => k.startsWith(s.LIVE))), real, 'คู่ขนานไม่แตะไฟล์จริง');
  assert.match(s.login(s.cms, M, 'newweb').message, /ไม่ได้รับสิทธิ์/);
  assert.equal(s.admin(t, 'admin.users.sites', { emails: M, sites: ['newweb'] }).ok, true);
  assert.equal(s.user(s.cms, M).sites, 'none'); assert.equal(s.login(s.cms, M, 'newweb').ok, true);
  assert.match(s.login(s.cms, M, 'v2').message, /ไม่ได้รับสิทธิ์/);
  s.admin(t, 'admin.users.sites', { emails: M, sites: ['province', 'v2', 'statement', 'v1'], future: true });
  assert.equal(s.user(s.cms, M).sites, ''); assert.equal(s.user(s.cms, M).webs, '*');
  s.admin(t, 'admin.webs.add', { webs: [web('later')], grant: 'none' });
  assert.equal(s.login(s.cms, M, 'later').ok, true); assert.equal(s.login(s.cms, O, 'later').ok, false);
  s.admin(t, 'admin.webs.add', { webs: [web('forall')], grant: 'all' });
  assert.equal(s.login(s.cms, O, 'forall').ok, true); assert.equal(s.user(s.cms, O).sites, 'v2', 'สิทธิ์เว็บเดิมไม่เปลี่ยน');
});
test('ตรวจข้อมูลเว็บ: รหัสซ้ำ URL ผิด โดเมนนอก และผิดหนึ่งเว็บไม่เพิ่มทั้งชุด', () => {
  const s = scenario(), t = s.start(), add = (x, tk = t) => s.admin(tk, 'admin.webs.add', { webs: [].concat(x) }).message || '';
  assert.match(add(web('v2')), /ซ้ำ/); assert.match(add(web('maesariang')), /ซ้ำ/); assert.match(add(web('cms')), /รหัสเว็บ/); assert.match(add(web('A b')), /รหัสเว็บ/);
  for (const url of ['http://a.datamindsets.net/', 'javascript:alert(1)', 'https://a.datamindsets.net/?x=1', 'https://u@evil.example/']) assert.match(add(web('okid', { url })), /URL/, url);
  assert.match(add(web('okid', { url: 'https://health-checkup-mhs70.datamindsets.net/' })), /URL ซ้ำ/);
  assert.match(add(web('okid', { tabs: [['a', 'ก'], ['a', 'ข']] })), /แท็บซ้ำ/);
  assert.match(add([web('one'), web('two', { name: '' })]), /บรรทัดที่ 2/); assert.equal(boot(s, t).sites.length, 4);
  s.admin(t, 'admin.users.role', { email: W, role: 'admin' }); const w = s.login(s.cms, W, 'cms').session;
  const evil = { url: 'https://evildatamindsets.net/' };
  assert.match(add(web('okid', evil), w), /เฉพาะเจ้าของระบบ/); assert.equal(add(web('okid', { url: 'https://team.example.org/app/' })), '');
  assert.match(s.admin(w, 'admin.webs.edit', web('okid', evil)).message, /เฉพาะเจ้าของระบบ/);
  assert.equal(s.admin(w, 'admin.webs.edit', web('okid', { url: 'https://team.example.org/app/', name: 'ชื่อใหม่' })).ok, true);
  assert.match(s.admin(t, 'admin.webs.edit', web('v1', { url: 'https://health-checkup-mrh70.datamindsets.net/' })).message, /ระงับ/);
});
test('เก็บเข้าคลัง คืน และลบ: เข้าไม่ได้ระหว่างอยู่ในคลัง ลบแล้วสิทธิ์เก่าไม่ตามมา', () => {
  const s = scenario(), t = s.start(), st = (d, id) => s.admin(t, 'admin.webs.state', { ids: id, do: d });
  s.admin(t, 'admin.webs.add', { webs: [web('newweb')], grant: 'all' });
  const tok = s.login(s.cms, M, 'newweb').session;
  assert.match(st('delete', 'v2').message, /ลบถาวรไม่ได้/); assert.match(st('archive', 'v1').message, /ระงับ/);
  s.admin(t, 'admin.users.role', { email: W, role: 'admin' }); const w = s.login(s.cms, W, 'cms').session;
  assert.match(s.admin(w, 'admin.webs.state', { ids: 'v2', do: 'archive' }).message, /เฉพาะเจ้าของระบบ/);
  assert.equal(st('archive', 'v2').ok, true); assert.equal(s.login(s.cms, M, 'v2').ok, false); assert.equal(st('restore', 'v2').ok, true); assert.equal(s.login(s.cms, M, 'v2').ok, true);
  assert.equal(st('archive', 'newweb').ok, true); assert.equal(s.cms.call({ action: 'whoami', session: tok, site: 'newweb' }).ok, false);
  s.admin(t, 'admin.users.sites', { emails: M, sites: ['v2'] });
  st('restore', 'newweb'); assert.equal(s.login(s.cms, M, 'newweb').ok, true, 'แก้สิทธิ์ระหว่างอยู่ในคลัง ไม่ทำให้สิทธิ์เดิมหาย');
  st('archive', 'newweb'); assert.equal(st('delete', 'newweb').ok, true);
  s.admin(t, 'admin.webs.add', { webs: [web('newweb')] }); assert.equal(s.login(s.cms, M, 'newweb').ok, false);
  assert.equal(st('delete', 'newweb').ok, true, 'ลบได้เลยโดยไม่ต้องเก็บเข้าคลังก่อน');
  const n = s.w.commits.length, r = s.admin(t, 'admin.webs.add', { webs: [web('onlylink')], start: 'link' });
  assert.equal(r.ok, true); assert.equal(s.w.commits.length, n, 'ลิงก์อย่างเดียวไม่สร้างไฟล์สถานะ'); assert.equal(boot(s, t).statuses.onlylink, undefined);
});
test('100 เว็บ: อ่านสถานะใช้คำขอ GitHub น้อย สั่งพร้อมกันเป็น commit เดียว', () => {
  const s = scenario(), t = s.start(), webs = Array.from({ length: 100 }, (_, i) => web('web-' + i));
  assert.equal(s.admin(t, 'admin.webs.add', { webs }).ok, true);
  boot(s, t); s.w.calls = 0; const b = boot(s, t);
  assert.equal(Object.keys(b.statuses).length, 104); assert.ok(s.w.calls <= 2, 'คำขอ ' + s.w.calls);
  const items = webs.map((x) => ({ site: x.id, sha: b.statuses[x.id].sha })), n = s.w.commits.length;
  const r = s.admin(t, 'admin.sites.bulk', { do: 'close', message: 'ปรับปรุง', items });
  assert.equal(r.changed, 100); assert.equal(s.w.commits.length, n + 1); assert.equal(r.statuses['web-7'].open, false);
  assert.match(s.admin(t, 'admin.sites.bulk', { do: 'open', items }).message, /มีคนแก้/);
  assert.match(s.admin(t, 'admin.sites.bulk', { do: 'open', items: [{ site: 'v1', sha: 'x' }] }).message, /ระงับ/);
});
test('สั่งหลายเว็บตอนใช้จริง: มีคน push แทรกระหว่างเขียน ต้องไม่ทับ', () => {
  const s = scenario(), t = s.start(); s.live(); const b = boot(s, t);
  const items = ['v2', 'province'].map((site) => ({ site, sha: b.statuses[site].sha })), before = s.status('site-status-province.json');
  s.w.beforePatch = () => { s.w.github[s.LIVE + 'other.json'] = '{}'; };
  assert.match(s.admin(t, 'admin.sites.bulk', { do: 'close', items }).message, /พร้อมกัน/);
  assert.deepEqual(s.status('site-status-province.json'), before);
  assert.equal(s.admin(t, 'admin.sites.bulk', { do: 'close', items }).changed, 2);
  const now = s.status('site-status-province.json'); assert.equal(now.open, false); assert.deepEqual(now.hidden_tabs, before.hidden_tabs);
  assert.equal(s.admin(t, 'admin.webs.add', { webs: [web('newweb')] }).statuses.newweb.sandbox, false); assert.ok(s.status('site-status-newweb.json'));
});
test('GitHub ล่มตอนเพิ่มเว็บ: ทะเบียนบันทึกแล้ว สร้างไฟล์ทีหลังได้', () => {
  const s = scenario(), t = s.start(); s.w.githubDown = true;
  assert.ok(s.admin(t, 'admin.webs.add', { webs: [web('newweb')] }).warning); s.w.githubDown = false;
  assert.equal(boot(s, t).statuses.newweb, undefined);
  assert.equal(s.admin(t, 'admin.webs.init', { ids: ['newweb'] }).statuses.newweb.open, true);
});
test('สิทธิ์เว็บใหม่คงอยู่หลังนำเข้าและย้อนกลับ และชีตเดิมยังเป็นรูปแบบเดิม', () => {
  const s = scenario(), t = s.start(); s.admin(t, 'admin.webs.add', { webs: [web('newweb')], grant: 'all' });
  s.live(); assert.equal(s.login(s.cms, M, 'newweb').ok, true);
  s.cms.ctx.rollbackExport(); assert.equal(s.user(s.legacy, M).sites, ''); assert.equal('webs' in s.user(s.legacy, M), false);
});
test('เมนู: เปลี่ยนชื่อ ซ่อน เมนูย่อย กันแก้ทับ กันซ่อนหน้าจัดการเมนู', () => {
  const s = scenario(), t = s.start(), page = (p, x) => ({ type: 'page', page: p, name: p, icon: 'list', color: 'blue', ...x });
  const menu = [{ name: 'งานหลัก', items: [page('users', { name: 'สมาชิก', hidden: true }), { type: 'folder', name: 'เว็บ', items: [page('sites'), { type: 'link', name: 'คู่มือ', url: 'https://example.com/a' }] }, page('menu')] }];
  const save = (m, was = null) => s.admin(t, 'admin.menu.save', { menu: m, was });
  const r = save(menu); assert.equal(r.ok, true); assert.equal(r.menu[0].items[1].items[1].name, 'คู่มือ'); assert.deepEqual(boot(s, t).menu, r.menu);
  assert.match(save(menu).message, /มีคนแก้/);
  for (const [bad, re] of [[[], /อย่างน้อยหนึ่งหมวด/], [[{ name: 'ก', items: [page('users')] }], /จัดการเมนู/], [[{ name: 'ก', items: [page('menu', { hidden: true })] }], /แก้กลับไม่ได้/], [[{ name: 'ก', hidden: true, items: [page('menu')] }], /แก้กลับไม่ได้/],
    [[{ name: 'ก', items: [page('menu'), page('menu')] }], /ซ้ำ/], [[{ name: 'ก', items: [page('menu'), { type: 'link', name: 'x', url: 'javascript:alert(1)' }] }], /https/], [[{ name: 'ก', items: [page('menu'), { type: 'folder', name: 'x', items: [{ type: 'folder', name: 'y', items: [] }] }] }], /ชั้นเดียว/]]) assert.match(save(bad, r.menu).message, re);
  assert.equal(save(null, r.menu).menu, null);
});
test('เรียงลำดับเว็บ: เก็บลำดับใหม่ และไม่รับรายการที่ไม่ครบ', () => {
  const s = scenario(), t = s.start(), ids = ['statement', 'v1', 'province', 'v2'];
  assert.deepEqual(s.admin(t, 'admin.webs.order', { ids }).sites.map((x) => x.id), ids); assert.deepEqual(boot(s, t).sites.map((x) => x.id), ids);
  assert.match(s.admin(t, 'admin.webs.order', { ids: ids.slice(1) }).message, /โหลดใหม่/); assert.equal(s.admin(t, 'admin.webs.order', { ids: ['v2', 'v2', 'v1', 'province'] }).ok, false);
});
test('เว็บเดิมที่เปิดสาธารณะ: เพิ่มแบบไม่บังคับล็อกอิน และค่าที่ตั้งช่วงคู่ขนานตามไปตอนสลับจริง', () => {
  const s = scenario(), t = s.start();
  assert.equal(s.admin(t, 'admin.webs.add', { webs: [web('waittime')], start: 'open' }).statuses.waittime.login_required, false);
  s.admin(t, 'admin.webs.add', { webs: [web('private')] });
  s.live(); const o = s.login(s.cms, s.OWNER, 'cms').session, r = s.admin(o, 'admin.webs.init', { ids: ['waittime', 'private'] });
  assert.equal(r.ok, true, r.message); assert.equal(s.status('site-status-waittime.json').login_required, false); assert.equal(s.status('site-status-private.json').login_required, true);
});
test('ใส่บรรทัดเชื่อมในเว็บเดิม: หลัง CSP ก่อนสคริปต์อื่น เพิ่มเฉพาะที่จำเป็น และรันซ้ำไม่ใส่ซ้ำ', () => {
  const connect = require('../tools/connect-site.js'), html = '<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="default-src \'self\'; script-src \'self\'">\n<script src="a.js"></script></head>';
  const out = connect(html, 'x-1', 'ชื่อ "ก"'); assert.match(out, /script-src 'self' https:\/\/cms-v1/); assert.match(out, /connect-src 'self' https:\/\/health-checkup-mhs70/);
  assert.ok(out.indexOf('Content-Security') < out.indexOf('connect.js') && out.indexOf('connect.js') < out.indexOf('a.js')); assert.match(out, /&quot;ก&quot;/); assert.equal(connect(out, 'x-1', 'ก'), out);
  assert.match(connect('<head><script src="a.js"></script>', 'x', 'ก'), /^<head>\n<script src="https:\/\/cms-v1/);
});
test('หมวดเว็บ: เพิ่ม เปลี่ยนชื่อ ย้ายเว็บแล้วลบ และเรียงลำดับ', () => {
  const s = scenario(), t = s.start(), cat = (q) => s.admin(t, 'admin.webs.cats', q), names = (r) => r.cats.map((c) => c.name);
  s.admin(t, 'admin.webs.add', { webs: [web('one'), web('two')], start: 'link' });
  assert.deepEqual(boot(s, t).cats, []);
  let r = cat({ do: 'add', name: 'หมวดว่าง', icon: 'star', color: 'red' });
  assert.deepEqual(names(r), ['ตรวจสุขภาพ', 'การเงินและชดเชย', 'ทดสอบ', 'หมวดว่าง'], 'เก็บหมวดเดิมครบ และหมวดที่ยังไม่มีเว็บ');
  assert.match(cat({ do: 'add', name: ' หมวดว่าง ' }).message, /อยู่แล้ว/); assert.match(cat({ do: 'add', name: '' }).message, /ชื่อหมวด/); assert.match(cat({ do: 'edit', was: 'ไม่มี', name: 'x' }).message, /ไม่พบหมวด/);
  assert.match(cat({ do: 'edit', was: 'ทดสอบ', name: 'หมวดว่าง' }).message, /อยู่แล้ว/);
  r = cat({ do: 'edit', was: 'ทดสอบ', name: 'ใหม่', icon: 'flag', color: 'teal' });
  assert.deepEqual(r.sites.filter((x) => x.category === 'ใหม่').map((x) => x.id), ['one', 'two']); assert.deepEqual(r.cats[2], { name: 'ใหม่', icon: 'flag', color: 'teal' });
  assert.match(cat({ do: 'delete', name: 'ใหม่' }).message, /ยังมีเว็บ/); assert.match(cat({ do: 'delete', name: 'ใหม่', to: 'ไม่มี' }).message, /ไม่พบหมวด/);
  r = cat({ do: 'delete', name: 'ใหม่', to: 'หมวดว่าง' });
  assert.equal(r.sites.filter((x) => x.category === 'หมวดว่าง').length, 2); assert.equal(names(r).includes('ใหม่'), false); assert.equal(r.sites.length, 6, 'เว็บไม่หาย');
  assert.match(cat({ do: 'order', names: ['หมวดว่าง'] }).message, /โหลดใหม่/);
  assert.deepEqual(names(cat({ do: 'order', names: ['หมวดว่าง', 'ตรวจสุขภาพ', 'การเงินและชดเชย'] })), ['หมวดว่าง', 'ตรวจสุขภาพ', 'การเงินและชดเชย']);
  cat({ do: 'add', name: 'ชั่วคราว' }); assert.equal(names(cat({ do: 'delete', name: 'ชั่วคราว' })).length, 3);
});
