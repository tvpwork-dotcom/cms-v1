// ฉากจำลอง: ระบบสมาชิกเดิม + หลังบ้านข้อมูลเดิม + CMS ใช้ชีตและ GitHub จำลองร่วมกัน (อีเมล @example.com ทั้งหมด)
const { world, totp, OWNER, CMS_FILES } = require('./gas-env.js');
const CMS_URL = 'https://script.google.com/macros/s/CMS_TEST/exec';
const PW = 'Ab123456';
const LIVE = 'tvpwork-dotcom/health-checkup-2570:docs/data/', SAND = 'tvpwork-dotcom/cms-v1:sandbox/';
const STATUS = {
  'site-status-province.json': { open: true, message: '', updated_at: '2026-12-27T16:39:01+07:00', login_required: true, hidden_tabs: ['age', 'district', 'future-tab'], login_tabs: ['monitor', 'exec'] },
  'site-status-maesariang-v2.json': { open: true, message: '', updated_at: '2026-12-27T19:20:57+07:00', login_required: false, hidden_tabs: ['trend', 'result/age'], login_tabs: [] },
  'site-status-maesariang.json': { open: false, message: '', updated_at: '2026-12-27T14:11:09+07:00', login_required: true, hidden_tabs: ['perf'] },
  'site-status-statement.json': { open: true, message: '', updated_at: '', login_required: true, hidden_tabs: [], login_tabs: ['claim', 'statement'] }
};
const PEOPLE = [
  [OWNER, 'ปกรณ์', 'เจ้าของตัวอย่าง', 'นักวิชาการสาธารณสุข', 'โรงพยาบาลตัวอย่าง ก'],
  ['malee@example.com', 'มาลี', 'ทดสอบ', 'พยาบาลวิชาชีพ', 'โรงพยาบาลตัวอย่าง ก'],
  ['wichai@example.com', 'วิชัย', 'สมมติ', 'นักวิชาการคอมพิวเตอร์', 'สสอ.ตัวอย่าง'],
  ['orathai@example.com', 'อรทัย', 'ตัวอย่าง', 'เจ้าพนักงานสาธารณสุข', 'รพ.สต.ตัวอย่าง 1'],
  ['somchai@example.com', 'สมชาย', 'ทดลอง', 'พยาบาลวิชาชีพ', 'รพ.สต.ตัวอย่าง 2']
];
module.exports = function scenario() {
  const w = world(); w.clock = Date.parse('2026-12-31T01:00:00Z');
  Object.keys(STATUS).forEach((f) => { w.github[LIVE + f] = JSON.stringify(STATUS[f]); });
  const members = (file, props) => w.project([file], props);
  const legacy = members('tests/fixtures/legacy-members-Code.gs', {});
  legacy.ctx.setup();
  const secrets = {};
  const step = () => { w.clock += 30000; };
  const reg = (p, call) => call({ action: 'register', first: p[1], last: p[2], position: p[3], org: p[4], email: p[0], password: PW });
  PEOPLE.forEach((p) => reg(p, legacy.call));
  PEOPLE.slice(0, 4).forEach((p) => legacy.ctx.apiUserAction(p[0], 'approve'));
  /** เข้าสู่ระบบครบทุกขั้นแบบผู้ใช้จริง */
  const login = (sys, email, site, password = PW) => {
    step();
    let r = sys.call({ action: 'login', email, password, site });
    if (r.need === 'setup') { secrets[email] = r.secret; r = sys.call({ action: 'login', email, password, site, code: totp(r.secret, w.clock) }); }
    else if (r.need === 'totp') r = sys.call({ action: 'login', email, password, site, code: totp(secrets[email], w.clock) });
    return r;
  };
  // เจ้าของและวิชัยตั้ง 2 ชั้นในระบบเดิมไว้แล้ว ส่วนอรทัยใช้ได้เฉพาะ V2
  legacy.ctx.apiUserTotp([OWNER, 'wichai@example.com'], 'on');
  login(legacy, OWNER, 'v2'); login(legacy, 'wichai@example.com', 'v2');
  legacy.ctx.apiUserSites('orathai@example.com', ['v2']);
  const cms = w.project(CMS_FILES, { PEPPER: legacy.props.PEPPER, GITHUB_TOKEN: 'test-token', LEGACY_SHEET_ID: legacy.props.SPREADSHEET_ID });
  w.web[CMS_URL] = (body) => cms.post(body);
  cms.ctx.setup();
  const patched = () => { const p = members('backend/legacy/members/Code.gs', legacy.props); p.props.CMS_URL = CMS_URL; return p; };
  const data = w.project(['Auth', 'Config', 'Store', 'Publish'].map((f) => `tests/fixtures/legacy-data-${f}.gs`).concat('backend/legacy/data/Code.gs'),
    { ADMIN_EMAILS: OWNER, GITHUB_TOKEN: 'test-token', GITHUB_REPO: 'tvpwork-dotcom/health-checkup-2570', SPREADSHEET_ID: w.book('data').getId() });
  w.books[data.props.SPREADSHEET_ID].insertSheet('UPDATE_LOG');
  const start = () => { cms.ctx.importNow(); cms.ctx.makeMeOwner(); return login(cms, OWNER, 'cms').session; };
  const admin = (session, action, extra) => cms.call({ action, session, ...extra });
  const usersOf = (sys) => { const sh = w.books[sys.props.SPREADSHEET_ID].getSheetByName('USERS').raw.data; return sh.slice(1).filter((r) => r[0]).map((r) => Object.fromEntries(sh[0].map((k, i) => [k, r[i] ?? '']))); };
  const user = (sys, email) => usersOf(sys).find((u) => u.email === email);
  const status = (f, sand) => JSON.parse(w.github[(sand ? SAND : LIVE) + f] || 'null');
  const live = () => { const p = patched(); data.ctx.cmsSitesOff(); p.ctx.cmsFreeze(); cms.ctx.goLive(); p.ctx.cmsForward(); return p; };
  return { w, legacy, cms, data, patched, login, start, admin, user, usersOf, status, live, secrets, step, reg, PW, OWNER, STATUS, LIVE, SAND, CMS_URL };
};
