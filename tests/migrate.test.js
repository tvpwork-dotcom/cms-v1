const test = require('node:test'), assert = require('node:assert');
const scenario = require('./scenario.js'), { totp } = require('./gas-env.js');
const M = 'malee@example.com', W = 'wichai@example.com', S = 'somchai@example.com';

test('นำเข้าซ้ำได้: ตามการแก้ของระบบเดิม คงบทบาท และบัญชีที่ลบแล้วหายไป', () => {
  const s = scenario(), t = s.start();
  s.legacy.ctx.apiUserAction(S, 'delete'); s.legacy.ctx.apiUserAction(M, 'disable');
  s.reg(['cmsonly@example.com', 'ก', 'ข', 'ค', 'ง'], s.cms.call);
  let r = s.admin(t, 'admin.legacy.compare').report;
  assert.deepEqual(r.diff.map((d) => d.email), [M]);
  assert.deepEqual(r.only_cms.sort(), ['cmsonly@example.com', S].sort());
  r = s.admin(t, 'admin.legacy.import').report;
  assert.equal(r.diff.length + r.missing.length, 0);
  assert.equal(s.user(s.cms, S), undefined);
  assert.equal(s.user(s.cms, M).status, 'DISABLED');
  assert.ok(s.user(s.cms, 'cmsonly@example.com'));
  assert.equal(s.user(s.cms, s.OWNER).role, 'owner');
});
test('หลังบ้านเดิมที่เพิ่มโค้ดส่งต่อ แต่ยังไม่สลับ ตอบเหมือนเดิมทุกอย่าง', () => {
  const s = scenario(), p = s.patched();
  const t = p.call({ action: 'login', email: M, password: s.PW, site: 'v2' });
  assert.equal(t.ok, true);
  assert.equal(s.legacy.call({ action: 'whoami', session: t.session }).ok, true);
  assert.equal(p.ctx.apiUsers().length, 5);
  assert.equal(p.ctx.doGet().file, 'Admin');
});
test('goLive หยุดเองเมื่อขั้นก่อนหน้าไม่ครบหรือ PEPPER ไม่ตรง', () => {
  const s = scenario(); s.start(); const p = s.patched();
  assert.throws(() => s.cms.ctx.goLive(), /cmsFreeze/);
  assert.throws(() => p.ctx.cmsForward(), /cmsFreeze/);
  p.ctx.cmsFreeze();
  assert.match(p.call({ action: 'login', email: M, password: s.PW, site: 'v2' }).message, /ปรับปรุงชั่วคราว/);
  assert.throws(() => s.cms.ctx.goLive(), /cmsSitesOff/);
  s.data.ctx.cmsSitesOff();
  const pepper = s.cms.props.PEPPER; s.cms.props.PEPPER = 'other';
  assert.throws(() => s.cms.ctx.goLive(), /PEPPER ไม่ตรง/);
  s.cms.props.PEPPER = pepper;
  assert.equal(s.cms.props.MODE, 'parallel');
  p.ctx.cmsCancel();
  assert.equal(p.call({ action: 'login', email: M, password: s.PW, site: 'v2' }).ok, true);
  s.w.user = 'other@example.com';
  ['goLive', 'rollbackExport', 'backToParallel', 'makeMeOwner', 'importNow', 'setup'].forEach((f) => assert.throws(() => s.cms.ctx[f](), /เจ้าของสคริปต์/, f));
  ['cmsFreeze', 'cmsForward', 'cmsBack', 'cmsCancel', 'cmsBackEmergency'].forEach((f) => assert.throws(() => p.ctx[f](), /เจ้าของสคริปต์/, f));
});
test('สลับจริง: เว็บเดิมใช้ URL เดิม คนที่เข้าอยู่ไม่หลุด นโยบายตามมา หลังบ้านเดิมหยุดแก้ได้', () => {
  const s = scenario(), t = s.start();
  s.legacy.ctx.apiLockPolicy(4, 20);
  const before = s.login(s.legacy, M, 'province').session;
  const p = s.live();
  assert.equal(p.call({ action: 'whoami', session: before, site: 'province' }).ok, true);
  assert.equal(p.call({ action: 'login', email: 'orathai@example.com', password: s.PW, site: 'province' }).ok, false);
  assert.equal(s.login(p, W, 'v2').ok, true);
  assert.deepEqual({ ...s.admin(t, 'admin.boot').policy }, { totp_required: false, lock_max: 4, lock_minutes: 20 });
  assert.throws(() => p.ctx.apiUsers(), /หยุดใช้แล้ว/);
  assert.match(p.ctx.doGet().h, /cms-v1/);
  // ข้อมูลยังส่งจากหลังบ้านเดิม โดยถาม CMS ว่าโทเคนใช้ได้
  s.w.web['https://raw.githubusercontent.com/tvpwork-dotcom/health-checkup-2570/main/docs/data/public-summary.json'] = () => '{"dates":[]}';
  const d = p.call({ action: 'data', session: before });
  assert.deepEqual([d.ok, d.name, d.admin], [true, 'มาลี ทดสอบ', false]);
  assert.equal(p.call({ action: 'data', session: 'x' }).auth, false);
  // เข้าดูเว็บในฐานะผู้ดูแล ผ่าน URL เดิมของเว็บ
  const code = s.admin(t, 'admin.enter', { site: 'v2' }).url.split('#admin=')[1];
  const view = p.call({ action: 'enter', code });
  assert.equal(p.call({ action: 'whoami', session: view.session }).admin, true);
  assert.equal(p.call({ action: 'enter', code }).ok, false, 'ใช้ได้ครั้งเดียว');
  assert.equal(s.admin(t, 'admin.legacy.import').ok, false, 'ใช้จริงแล้วนำเข้าทับไม่ได้');
  assert.ok(Object.values(s.w.books).filter((b) => /^สำรองก่อนสลับ/.test(b.title)).length === 2);
});
test('ย้อนกลับ: การเปลี่ยนแปลงหลังสลับกลับไปอยู่ในระบบเดิมครบ', () => {
  const s = scenario(), t = s.start(), p = s.live();
  const m = s.login(p, M, 'v2').session;
  p.call({ action: 'change', session: m, oldPassword: s.PW, password: 'Nn777777' });
  s.reg(['late@example.com', 'ก', 'ข', 'ค', 'ง'], p.call);
  s.admin(t, 'admin.users.action', { emails: ['late@example.com', S], do: 'approve' });
  s.admin(t, 'admin.policy.save', { totp_required: false, lock_max: 6, lock_minutes: 10 });
  const st = s.admin(t, 'admin.boot').statuses.v2;
  s.admin(t, 'admin.site.save', { site: 'v2', sha: st.sha, state: { ...st, open: false } });
  assert.throws(() => p.ctx.cmsBack(), /rollbackExport/);
  s.cms.ctx.rollbackExport();
  assert.match(p.call({ action: 'login', email: M, password: 'Nn777777', site: 'v2' }).message, /ปรับปรุงชั่วคราว/);
  p.ctx.cmsBack(); s.data.ctx.cmsSitesOn(); s.cms.ctx.backToParallel();
  assert.equal(s.legacy.call({ action: 'login', email: M, password: 'Nn777777', site: 'v2' }).ok, true);
  assert.equal(s.legacy.call({ action: 'login', email: 'late@example.com', password: s.PW, site: 'v2' }).ok, true);
  assert.equal(s.legacy.call({ action: 'whoami', session: m }).ok, true);
  s.step(); assert.equal(s.legacy.call({ action: 'login', email: W, password: s.PW, site: 'v2', code: totp(s.secrets[W], s.w.clock) }).ok, true);
  assert.deepEqual({ ...s.legacy.ctx.apiLockPolicy() }, { max: 6, minutes: 10 });
  // หลังบ้านข้อมูลเดิมต้องเริ่มจากค่าล่าสุด ไม่ใช่ค่าก่อนสลับ
  s.data.ctx.apiSetLogin('maesariang-v2', true);
  assert.equal(s.status('site-status-maesariang-v2.json').open, false);
  assert.throws(() => s.cms.ctx.rollbackExport(), /ไม่ต้องย้อนกลับ/);
  assert.equal(s.cms.ctx.importNow().diff.length, 0);
});
test('ฉุกเฉิน CMS ล่ม: ระบบเดิมกลับมาใช้ได้ทันที และ CMS ส่งข้อมูลทับไม่ได้', () => {
  const s = scenario(); s.start(); const p = s.live();
  delete s.w.web[s.CMS_URL];
  assert.equal(p.call({ action: 'login', email: M, password: s.PW, site: 'v2' }).message, 'ระบบขัดข้อง กรุณาลองใหม่');
  p.ctx.cmsBackEmergency();
  assert.equal(p.call({ action: 'login', email: M, password: s.PW, site: 'v2' }).ok, true);
  assert.throws(() => s.cms.ctx.rollbackExport(), /ไม่ให้ทับ/);
  s.cms.ctx.backToParallel();
  assert.equal(s.cms.props.MODE, 'parallel');
});

test('บัญชีทดลองที่สร้างในโหมดคู่ขนานต้องถูกลบก่อน จึงจะสลับได้', () => {
  const s = scenario(), t = s.start(), p = s.patched();
  s.admin(t, 'admin.users.create', { email: 'trial@example.com', first: 'ก', last: 'ข', position: 'ค', org: 'ง', sites: ['v2'] });
  s.data.ctx.cmsSitesOff(); p.ctx.cmsFreeze();
  assert.throws(() => s.cms.ctx.goLive(), /บัญชีทดลอง/);
  assert.equal(s.cms.props.MODE, 'parallel');
  s.admin(t, 'admin.users.action', { emails: 'trial@example.com', do: 'delete' });
  s.cms.ctx.goLive(); assert.equal(s.cms.props.MODE, 'live');
});
