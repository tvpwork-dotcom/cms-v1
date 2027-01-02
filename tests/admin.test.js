const test = require('node:test'), assert = require('node:assert');
const scenario = require('./scenario.js');
const M = 'malee@example.com', W = 'wichai@example.com', O = 'orathai@example.com', S = 'somchai@example.com';

test('ผู้ดูแลต้องใช้ 2 ชั้นเสมอ และสมาชิกเข้าหลังบ้านไม่ได้', () => {
  const s = scenario(), t = s.start();
  assert.ok(t);
  assert.equal(s.cms.call({ action: 'login', email: s.OWNER, password: s.PW, site: 'cms' }).need, 'totp');
  assert.match(s.login(s.cms, M, 'cms').message, /ไม่ได้รับสิทธิ์/);
  const member = s.login(s.cms, M, 'v2').session;
  assert.equal(s.admin(member, 'admin.boot').auth, false);
  const ownerOnSite = s.login(s.cms, s.OWNER, 'v2').session; // โทเคนจากเว็บอื่นใช้กับหลังบ้านไม่ได้
  assert.equal(s.admin(ownerOnSite, 'admin.boot').auth, false);
  assert.match(s.admin(t, 'admin.users.totp', { emails: s.OWNER, mode: 'off' }).message, /ต้องใช้ 2 ชั้น/);
  assert.match(s.admin(t, 'admin.users.role', { email: M, role: 'admin' }).message, /ตั้งแอป 2 ชั้น/);
  assert.equal(s.admin(t, 'admin.users.totp', { emails: W, mode: 'off' }).ok, true);
  assert.equal(s.admin(t, 'admin.users.role', { email: W, role: 'admin' }).ok, true);
  assert.equal(s.cms.call({ action: 'login', email: W, password: s.PW, site: 'v2' }).need, 'totp');
});
test('ระดับบทบาท: ผู้ตรวจสอบดูได้อย่างเดียว ผู้ดูแลแตะผู้ดูแลด้วยกันไม่ได้ ทำกับตัวเองไม่ได้', () => {
  const s = scenario(), t = s.start();
  s.admin(t, 'admin.users.role', { email: W, role: 'auditor' });
  let w = s.login(s.cms, W, 'cms').session;
  assert.equal(s.admin(w, 'admin.boot').ok, true);
  [['admin.users.action', { emails: M, do: 'disable' }], ['admin.users.sites', { emails: M, sites: ['v2'] }], ['admin.site.save', {}], ['admin.policy.save', {}], ['admin.enter', { site: 'v2' }], ['admin.backup', {}], ['admin.legacy.import', {}]]
    .forEach(([a, q]) => assert.match(s.admin(w, a, q).message, /ไม่มีสิทธิ์/, a));
  s.admin(t, 'admin.users.role', { email: W, role: 'admin' });
  assert.equal(s.admin(w, 'admin.boot').auth, false, 'เปลี่ยนบทบาทแล้วต้องเข้าใหม่');
  w = s.login(s.cms, W, 'cms').session;
  assert.equal(s.admin(w, 'admin.users.action', { emails: S, do: 'approve' }).ok, true);
  ['disable', 'delete', 'reset2fa', 'temppass'].forEach((d) => {
    assert.match(s.admin(w, 'admin.users.action', { emails: s.OWNER, do: d }).message, /เฉพาะเจ้าของระบบ/);
    assert.match(s.admin(w, 'admin.users.action', { emails: W, do: d }).message, /ของตัวเองไม่ได้/);
  });
  assert.match(s.admin(w, 'admin.users.role', { email: M, role: 'admin' }).message, /ไม่มีสิทธิ์/);
  assert.match(s.admin(t, 'admin.users.role', { email: s.OWNER, role: '' }).message, /ของตัวเองไม่ได้/);
  assert.equal(s.admin(t, 'admin.users.role', { email: W, role: '' }).ok, true);
  assert.equal(s.admin(w, 'admin.boot').auth, false);
});
test('จัดการหลายคนพร้อมกัน อนุมัติ ปิด ลบ ปลดล็อก รีเซ็ต 2 ชั้น และสิทธิ์เว็บ', () => {
  const s = scenario(), t = s.start();
  const m = s.login(s.cms, M, 'province').session;
  assert.equal(s.admin(t, 'admin.users.sites', { emails: [M, O], sites: ['province', 'v2'] }).ok, true);
  assert.equal(s.user(s.cms, O).sites, 'province,v2');
  assert.equal(s.admin(t, 'admin.users.sites', { emails: [M], sites: ['province', 'v2', 'statement', 'v1'] }).ok, true);
  assert.equal(s.user(s.cms, M).sites, '');
  assert.equal(s.admin(t, 'admin.users.sites', { emails: [M], sites: [] }).ok, false);
  assert.equal(s.admin(t, 'admin.users.sites', { emails: [M, 'x@example.com'], sites: ['v2'] }).message, 'ไม่พบผู้ใช้');
  s.admin(t, 'admin.users.action', { emails: [M, O], do: 'disable' });
  assert.equal(s.cms.call({ action: 'whoami', session: m }).auth, false);
  s.admin(t, 'admin.users.action', { emails: [M, O, S], do: 'approve' });
  assert.equal(s.login(s.cms, S, 'v2').ok, true);
  for (let i = 0; i < 5; i++) s.cms.call({ action: 'login', email: O, password: 'Wrong123456', site: 'v2' });
  assert.equal(s.admin(t, 'admin.boot').users.find((u) => u.email === O).blocked, true);
  assert.equal(s.admin(t, 'admin.users.action', { emails: O, do: 'unlock' }).users.find((u) => u.email === O).blocked, false);
  s.admin(t, 'admin.users.action', { emails: W, do: 'reset2fa' });
  assert.equal(s.cms.call({ action: 'login', email: W, password: s.PW, site: 'v2' }).need, 'setup');
  s.admin(t, 'admin.users.action', { emails: S, do: 'delete' });
  assert.equal(s.user(s.cms, S), undefined);
});
test('นโยบายรวมและการพักบัญชี', () => {
  const s = scenario(), t = s.start(), m = s.login(s.cms, M, 'v2').session;
  assert.equal(s.admin(t, 'admin.policy.save', { totp_required: true, lock_max: 2, lock_minutes: 15 }).ok, false);
  assert.equal(s.admin(t, 'admin.policy.save', { totp_required: true, lock_max: 3, lock_minutes: 30 }).ok, true);
  assert.equal(s.cms.call({ action: 'whoami', session: m }).auth, false);
  assert.equal(s.cms.call({ action: 'login', email: M, password: s.PW, site: 'v2' }).need, 'setup');
  assert.equal(s.user(s.cms, W).totp_mode, '');
  assert.equal(s.admin(t, 'admin.boot').ok, true, 'เจ้าของไม่หลุด');
});
test('อีเมล: คู่ขนานส่งถึงผู้ดูแลเท่านั้น ใช้จริงจึงส่งถึงสมาชิก และรหัสชั่วคราวของผู้ดูแลยังผ่าน 2 ชั้น', () => {
  const s = scenario(), t = s.start(); s.w.mails.length = 0;
  s.cms.call({ action: 'forgot', email: M, mode: 'temp', site: 'v2' });
  s.admin(t, 'admin.users.action', { emails: S, do: 'approve' });
  assert.equal(s.admin(t, 'admin.users.action', { emails: M, do: 'temppass' }).ok, false);
  assert.equal(s.w.mails.length, 0);
  s.cms.call({ action: 'forgot', email: s.OWNER, mode: 'temp', site: 'cms' });
  const temp = s.w.mails[0].body.match(/ชั่วคราว: (\w+)/)[1];
  assert.match(s.w.mails[0].body, /cms-v1\.datamindsets\.net/);
  const r = s.login(s.cms, s.OWNER, 'cms', temp);
  assert.equal(r.need, 'newpassword');
  const n = s.cms.call({ action: 'newpassword', ticket: r.ticket, password: 'Qw987654', site: 'cms' });
  assert.equal(s.admin(n.session, 'admin.boot').ok, true);
  s.cms.props.MODE = 'live';
  assert.equal(s.admin(n.session, 'admin.users.action', { emails: M, do: 'temppass' }).ok, true);
  const mail = s.w.mails.pop(), link = mail.body.match(/#reset=(\w+)/)[1], pass = mail.body.match(/ชั่วคราว: (\w+)/)[1];
  assert.equal(mail.to, M);
  assert.doesNotMatch(mail.body, /รหัสผ่านเดิมยังใช้ได้/);
  assert.equal(s.login(s.cms, M, 'v2').ok, false, 'รหัสเดิมถูกยกเลิก');
  assert.equal(s.cms.call({ action: 'reset', token: link, password: 'Zx876543' }).ok, true, 'ลิงก์จากผู้ดูแลใช้ได้');
  assert.equal(s.cms.call({ action: 'reset', token: link, password: 'Zx876543' }).ok, false, 'ใช้ได้ครั้งเดียว');
  assert.equal(s.login(s.cms, M, 'v2', pass).ok, false, 'ใช้ลิงก์แล้วรหัสชั่วคราวหมดผล');
  assert.equal(s.login(s.cms, M, 'v2', 'Zx876543').ok, true);
});
test('ลืมรหัสผ่าน: อีเมลเดียวมีลิงก์และรหัสชั่วคราว ใช้อย่างหนึ่งแล้วอีกอย่างหมดผล และหมดอายุ 30 นาที', () => {
  const s = scenario(); s.start(); s.cms.props.MODE = 'live';
  const ask = () => { s.cms.call({ action: 'forgot', email: M, mode: 'temp', site: 'v2' }); const b = s.w.mails.pop().body; return [b.match(/(https\S+)#reset=(\w+)/), b.match(/ชั่วคราว: (\w+)/)[1]]; };
  let [link, pass] = ask();
  assert.equal(link[1], 'https://health-checkup-mrh70-v2.datamindsets.net/');
  assert.equal(JSON.stringify(s.user(s.cms, M)).includes(link[2]), false, 'ชีตเก็บเฉพาะ hash');
  const r = s.login(s.cms, M, 'v2', pass);
  assert.equal(s.cms.call({ action: 'newpassword', ticket: r.ticket, password: 'Qw987654', site: 'v2' }).ok, true);
  assert.equal(s.cms.call({ action: 'reset', token: link[2], password: 'Zx876543' }).ok, false, 'ใช้รหัสชั่วคราวแล้วลิงก์หมดผล');
  [link] = ask(); assert.equal(s.login(s.cms, M, 'v2', 'Qw987654').ok, true);
  assert.equal(s.cms.call({ action: 'reset', token: link[2], password: 'Zx876543' }).ok, false, 'จำรหัสเดิมได้แล้วลิงก์หมดผล');
  [link, pass] = ask(); s.w.clock += 30 * 60000 + 1;
  assert.equal(s.cms.call({ action: 'reset', token: link[2], password: 'Zx876543' }).ok, false);
  assert.equal(s.login(s.cms, M, 'v2', pass).ok, false);
});
test('คำสั่งผิดรูปแบบและข้อผิดพลาดภายในไม่เผยรายละเอียด', () => {
  const s = scenario(), t = s.start();
  assert.equal(s.admin(t, 'admin.users.action', { emails: M, do: 'constructor' }).ok, false);
  assert.equal(JSON.parse(s.cms.post('{')).message, 'ระบบขัดข้อง กรุณาลองใหม่');
  assert.equal(JSON.parse(s.cms.post(JSON.stringify({ action: 'login', email: 'x'.repeat(5000) }))).message, 'ระบบขัดข้อง กรุณาลองใหม่');
  s.w.clock += 8 * 3600000 + 1;
  assert.equal(s.admin(t, 'admin.boot').auth, false, 'หมดอายุใน 8 ชั่วโมง');
});

test('ตารางสิทธิ์: ทุกระดับเรียกได้เฉพาะคำสั่งของตัวเอง ทดสอบทุกคู่ที่เซิร์ฟเวอร์', () => {
  const s = scenario(), t = s.start(), boot = s.admin(t, 'admin.boot');
  const NEED = { 'admin.content.get': 'sites.view', 'admin.content.save': 'content.manage', 'admin.content.upload': 'content.manage', 'admin.content.item': 'content.manage', 'admin.content.cat': 'content.manage', 'admin.users.action': 'users.manage', 'admin.users.create': 'users.manage', 'admin.users.edit': 'users.manage', 'admin.users.sites': 'users.manage', 'admin.users.totp': 'users.manage', 'admin.users.role': 'roles.manage', 'admin.policy.save': 'policy.manage',
    'admin.site.save': 'sites.manage', 'admin.sites.bulk': 'sites.manage', 'admin.menu.save': 'menu.manage', 'admin.webs.add': 'webs.manage', 'admin.webs.edit': 'webs.manage', 'admin.webs.state': 'webs.manage', 'admin.webs.init': 'webs.manage', 'admin.webs.cats': 'webs.manage', 'admin.webs.order': 'webs.manage', 'admin.enter': 'sites.enter', 'admin.backup': 'system.manage', 'admin.legacy.compare': 'system.manage', 'admin.legacy.import': 'system.manage' };
  assert.deepEqual(Object.keys(s.cms.ctx.ADMIN_ACTIONS).sort(), Object.keys(NEED).concat('admin.boot').sort(), 'คำสั่งใหม่ต้องระบุสิทธิ์');
  assert.deepEqual(Object.keys(boot.levels), ['owner', 'admin', 'user_admin', 'site_admin', 'auditor']);
  for (const role of ['admin', 'user_admin', 'site_admin', 'auditor']) {
    s.admin(t, 'admin.users.role', { email: W, role });
    const w = s.login(s.cms, W, 'cms').session, b = s.admin(w, 'admin.boot'), can = boot.levels[role].can;
    assert.equal(b.users.length > 0, can.includes('users.view'), role);
    assert.equal(Object.keys(b.statuses).length > 0, can.includes('sites.view'), role);
    if (!can.includes('audit.view')) assert.ok(b.audit.every((r) => /^(site|web_)/.test(r[2])), role);
    if (!can.includes('users.view')) assert.doesNotMatch(JSON.stringify(b), /malee@/, role);
    for (const [a, need] of Object.entries(NEED)) assert.equal(/ไม่มีสิทธิ์/.test(s.admin(w, a, {}).message || ''), !can.includes(need), role + ' ' + a);
  }
});
test('เพิ่ม แก้ไข และตัดการเข้าใช้: รหัสส่งเข้าอีเมลเจ้าของเท่านั้น คู่ขนานไม่ส่งอีเมล', () => {
  const s = scenario(), t = s.start(), N = 'new@example.com'; s.w.mails.length = 0;
  const who = { email: N, first: 'นที', last: 'ใหม่', position: 'นักวิชาการ', org: 'รพ.สต.ตัวอย่าง 3', sites: ['v2'] };
  assert.match(s.admin(t, 'admin.users.create', { ...who, org: '' }).message, /ให้ครบ/);
  assert.match(s.admin(t, 'admin.users.create', { ...who, email: M }).message, /มีบัญชีอยู่แล้ว/);
  assert.equal(s.admin(t, 'admin.users.create', who).sent, false); assert.equal(s.w.mails.length, 0);
  assert.equal(s.cms.call({ action: 'login', email: N, password: '', site: 'v2' }).ok, false, 'บัญชีที่ยังไม่มีรหัสเข้าไม่ได้');
  s.admin(t, 'admin.users.action', { emails: N, do: 'delete' }); s.cms.props.MODE = 'live';
  const r = s.admin(t, 'admin.users.create', who);
  assert.equal(r.sent, true); assert.equal(s.w.mails.length, 1); assert.equal(s.w.mails[0].to, N);
  const temp = s.w.mails[0].body.match(/ชั่วคราว: (\w+)/)[1];
  assert.doesNotMatch(JSON.stringify(r), new RegExp(temp));
  assert.equal(s.login(s.cms, N, 'v2', temp).need, 'newpassword');
  assert.equal(s.admin(t, 'admin.users.edit', { ...who, first: 'นที', org: 'สสอ.ตัวอย่าง' }).ok, true);
  assert.equal(s.user(s.cms, N).org, 'สสอ.ตัวอย่าง');
  const m = s.login(s.cms, M, 'v2').session;
  s.admin(t, 'admin.users.action', { emails: M, do: 'signout' });
  assert.equal(s.cms.call({ action: 'whoami', session: m }).auth, false); assert.equal(s.login(s.cms, M, 'v2').ok, true);
});
