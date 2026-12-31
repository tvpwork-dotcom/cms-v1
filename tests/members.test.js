const test = require('node:test'), assert = require('node:assert');
const scenario = require('./scenario.js'), { totp } = require('./gas-env.js');

/* ลบค่าที่สุ่มทุกครั้ง แล้วเทียบคำตอบของสองระบบคำต่อคำ */
const shape = (r) => JSON.stringify(r, (k, v) => (['session', 'secret', 'uri', 'ticket'].includes(k) && v ? '<' + k + '>' : v));
test('คำตอบของชุดคำสั่งสมาชิกเหมือนระบบเดิมคำต่อคำ', () => {
  const s = scenario(); s.cms.ctx.importNow(); s.cms.props.MODE = 'live';
  const run = (sys) => {
    const out = [], call = (q) => { const r = sys.call(q); out.push([q.action, shape(r)]); return r; };
    const E = 'malee@example.com', P = s.PW, N = 'Zz999999', clock = s.w.clock;
    call({ action: 'register', email: 'new@example.com', first: 'ก', last: 'ข', position: 'ค', org: 'ง', password: P });
    call({ action: 'register', email: E, first: 'ก', last: 'ข', position: 'ค', org: 'ง', password: P });
    call({ action: 'register', email: 'bad', password: P });
    call({ action: 'register', email: 'n2@example.com', first: 'ก', last: 'ข', position: 'ค', org: 'ง', password: 'short' });
    call({ action: 'login', email: 'none@example.com', password: P, site: 'v2' });
    call({ action: 'login', email: 'somchai@example.com', password: P, site: 'v2' });
    call({ action: 'login', email: E, password: 'Wrong123456', site: 'v2' });
    const t = call({ action: 'login', email: E, password: P, site: 'province' }).session;
    call({ action: 'whoami', session: t }); call({ action: 'whoami', session: t, site: 'province' }); call({ action: 'whoami', session: t, site: 'zzz' }); call({ action: 'whoami', session: 'x' });
    call({ action: 'login', email: 'orathai@example.com', password: P, site: 'province' });
    const o = call({ action: 'login', email: 'orathai@example.com', password: P, site: 'v2' }).session;
    call({ action: 'whoami', session: o, site: 'statement' }); call({ action: 'whoami', session: o, site: 'v2' });
    call({ action: 'login', email: 'wichai@example.com', password: P, site: 'v2' });
    call({ action: 'login', email: 'wichai@example.com', password: P, site: 'v2', code: '000000' });
    s.w.clock += 60000;
    const code = totp(s.secrets['wichai@example.com'], s.w.clock);
    call({ action: 'login', email: 'wichai@example.com', password: P, site: 'v2', code });
    call({ action: 'login', email: 'wichai@example.com', password: P, site: 'v2', code }); // ใช้ซ้ำไม่ได้
    call({ action: 'change', session: t, oldPassword: 'x', password: N }); call({ action: 'change', session: t, oldPassword: P, password: 'bad' }); call({ action: 'change', session: t, oldPassword: P, password: N });
    const ts = call({ action: 'totpStart', session: t, password: N });
    call({ action: 'totpEnable', session: t, code: '000000' }); call({ action: 'totpEnable', session: t, code: totp(ts.secret, s.w.clock) });
    s.w.clock += 30000;
    call({ action: 'totpDisable', session: t, password: N, code: totp(ts.secret, s.w.clock) });
    const mail = () => s.w.mails[s.w.mails.length - 1].body;
    call({ action: 'forgot', email: 'x' }); call({ action: 'forgot', email: 'none@example.com' }); call({ action: 'forgot', email: E, site: 'province' });
    const link = mail().match(/(https\S+)#reset=(\w+)/); out.push(['link', link[1]]);
    call({ action: 'reset', token: 'bad', password: P }); call({ action: 'reset', token: link[2], password: P }); call({ action: 'reset', token: link[2], password: P });
    call({ action: 'forgot', email: E, site: 'v2', mode: 'temp' });
    const temp = mail().match(/ชั่วคราว: (\w+)/)[1];
    const tk = call({ action: 'login', email: E, password: temp, site: 'v2' }).ticket;
    call({ action: 'newpassword', ticket: 'x', password: N, site: 'v2' });
    const ns = call({ action: 'newpassword', ticket: tk, password: N, site: 'v2' }).session;
    call({ action: 'login', email: E, password: temp, site: 'v2' });
    call({ action: 'logout', session: ns }); call({ action: 'whoami', session: ns }); call({ action: 'enter', code: 'x' });
    for (let i = 0; i < 6; i++) call({ action: 'login', email: E, password: 'Wrong123456', site: 'v2' });
    call({ action: 'nope' });
    s.w.clock = clock;
    return out;
  };
  const a = run(s.legacy), b = run(s.cms);
  assert.equal(b.length, a.length);
  a.forEach((x, i) => assert.deepEqual(b[i], x, 'ลำดับ ' + i));
});
test('บัญชีเดิมใช้รหัสผ่านและแอป 2 ชั้นเดิมได้ และชีตเดิมไม่ถูกแก้', () => {
  const s = scenario(), before = JSON.stringify(s.w.books[s.legacy.props.SPREADSHEET_ID].getSheetByName('USERS').raw.data);
  const r = s.cms.ctx.importNow();
  assert.deepEqual([r.legacy, r.same, r.diff.length, r.missing.length], [5, 5, 0, 0]);
  assert.equal(s.login(s.cms, 'wichai@example.com', 'v2').ok, true);
  assert.equal(s.login(s.cms, 'malee@example.com', 'province').ok, true);
  assert.equal(JSON.stringify(s.w.books[s.legacy.props.SPREADSHEET_ID].getSheetByName('USERS').raw.data), before);
});
test('รหัส 2 ชั้นถูกจำว่าใช้แล้วทันที แม้เข้าไม่ได้เพราะไม่มีสิทธิ์', () => {
  const s = scenario(); s.start(); s.step();
  const q = { action: 'login', email: 'wichai@example.com', password: s.PW, site: 'cms', code: totp(s.secrets['wichai@example.com'], s.w.clock) };
  assert.match(s.cms.call(q).message, /ไม่ได้รับสิทธิ์/);
  assert.match(s.cms.call({ ...q, site: 'v2' }).message, /6 หลักไม่ถูกต้อง/);
});
test('ค่าลับไม่อยู่ในชีตประวัติ log หรือคำตอบของหน้าผู้ดูแล', () => {
  const s = scenario(), t = s.start(), boot = s.admin(t, 'admin.boot');
  const text = JSON.stringify([boot, s.cms.logs, s.w.books[s.cms.props.SPREADSHEET_ID].getSheetByName('AUDIT').raw.data]);
  const u = s.user(s.cms, s.OWNER);
  [s.PW, s.cms.props.PEPPER, 'test-token', t, u.hash, u.salt, u.totp].forEach((x) => assert.ok(!text.includes(x)));
  assert.ok(!JSON.stringify(s.usersOf(s.cms)).includes(s.PW));
});
test('ใส่ไอดีชีตเดิมผิดช่อง: setup() ย้ายไป LEGACY_SHEET_ID สร้างชีตใหม่ และไม่แก้ชีตเดิม', () => {
  const s = scenario(), p = s.cms.props, old = s.legacy.props.SPREADSHEET_ID, good = p.SPREADSHEET_ID;
  const before = JSON.stringify(s.w.books[old].getSheetByName('USERS').raw.data);
  p.SPREADSHEET_ID = old; delete p.LEGACY_SHEET_ID;
  s.cms.ctx.setup();
  assert.equal(p.LEGACY_SHEET_ID, old);
  assert.notEqual(p.SPREADSHEET_ID, old);
  assert.equal(s.w.books[old].getSheetByName('WEBS'), null);
  assert.equal(JSON.stringify(s.w.books[old].getSheetByName('USERS').raw.data), before);
  const fresh = p.SPREADSHEET_ID;
  s.cms.ctx.setup();
  assert.equal(p.SPREADSHEET_ID, fresh, 'รันซ้ำไม่สร้างชีตเพิ่ม');
  p.SPREADSHEET_ID = old; p.LEGACY_SHEET_ID = good;
  assert.throws(() => s.cms.ctx.setup(), /ตรวจค่า/);
});
