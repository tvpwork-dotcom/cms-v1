const test = require('node:test'), assert = require('node:assert');
const scenario = require('./scenario.js');
const F = 'site-status-maesariang-v2.json';
const state = (st, x) => ({ open: st.open, message: st.message, login_required: st.login_required, hidden_tabs: st.hidden_tabs, login_tabs: st.login_tabs, ...x });

test('คู่ขนาน: เขียนเฉพาะไฟล์ทดลอง ไฟล์จริงไม่เปลี่ยน', () => {
  const s = scenario(), t = s.start(), before = s.w.github[s.LIVE + F];
  const st = s.admin(t, 'admin.boot').statuses.v2;
  assert.equal(st.sandbox, false);
  const r = s.admin(t, 'admin.site.save', { site: 'v2', sha: st.sha, state: state(st, { open: false, message: 'ทดสอบ' }) });
  assert.equal(r.status.sandbox, true);
  assert.equal(s.w.github[s.LIVE + F], before);
  assert.equal(s.status(F, true).open, false);
  assert.equal(s.admin(t, 'admin.boot').statuses.v2.message, 'ทดสอบ');
  assert.equal(s.admin(t, 'admin.site.save', { site: 'v2', sha: r.status.sha, state: state(r.status, { open: true }) }).ok, true);
});
test('ใช้จริง: รูปแบบไฟล์เหมือนที่หลังบ้านเดิมเขียน', () => {
  const s = scenario(), t0 = s.start();
  // หลังบ้านเดิมเขียนก่อน เพื่อใช้เป็นแบบเทียบ
  s.data.props.SITE_STATUS = JSON.stringify({ 'maesariang-v2': s.STATUS[F] });
  s.data.ctx.apiSetTabs('maesariang-v2', ['trend'], ['result/age', 'monitor']);
  const old = s.status(F);
  s.w.github[s.LIVE + F] = JSON.stringify(s.STATUS[F]);
  s.live();
  const st = s.admin(t0, 'admin.boot').statuses.v2;
  const r = s.admin(t0, 'admin.site.save', { site: 'v2', sha: st.sha, state: state(st, { hidden_tabs: ['trend'], login_tabs: ['monitor', 'result/age', 'trend'] }) });
  assert.equal(r.ok, true);
  const now = s.status(F);
  assert.deepEqual(Object.keys(now).sort(), Object.keys(old).sort());
  assert.deepEqual({ ...now, updated_at: '' }, { ...old, updated_at: '' });
  assert.match(now.updated_at, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\+07:00$/);
  assert.ok(!s.w.commits.pop().message.includes('@'), 'ไม่มีอีเมลใน commit สาธารณะ');
});
test('กันเขียนทับ: ข้อมูลเก่า เว็บระงับ แท็บไม่รู้จัก และหลังบ้านเดิมยังเขียนอยู่', () => {
  const s = scenario(), t = s.start(), p = s.live(), b = s.admin(t, 'admin.boot').statuses;
  const save = (site, x, sha) => s.admin(t, 'admin.site.save', { site, sha: sha || b[site].sha, state: state(b[site], x) });
  assert.match(save('v1', { open: true }).message, /ระงับ/);
  assert.match(save('v2', { hidden_tabs: ['zzz'] }).message, /ไม่รู้จักแท็บ/);
  assert.match(save('v2', { open: false }, 'old').message, /มีคนแก้/);
  assert.equal(save('v2', {}).unchanged, true);
  // แท็บที่ CMS ไม่รู้จักแต่ปิดไว้ ต้องยังปิด
  const known = b.province.hidden_tabs.filter((x) => x !== 'future-tab');
  assert.equal(s.admin(t, 'admin.site.save', { site: 'province', sha: b.province.sha, state: state(b.province, { hidden_tabs: known, message: 'x' }) }).ok, true);
  assert.ok(s.status('site-status-province.json').hidden_tabs.includes('future-tab'));
  assert.throws(() => s.data.ctx.apiSetSite('province', false, ''), /ย้ายไปที่/);
  s.data.ctx.cmsSitesOn();
  assert.match(save('v2', { open: false }).message, /หลังบ้านเดิมยังเป็นผู้เขียน/);
  assert.ok(p);
});
test('GitHub ล่ม: หน้าผู้ดูแลยังเปิดได้ และสถานะไม่เปลี่ยน', () => {
  const s = scenario(), t = s.start(); s.w.githubDown = true;
  const b = s.admin(t, 'admin.boot');
  assert.equal(b.ok, true); assert.ok(b.status_error);
});
