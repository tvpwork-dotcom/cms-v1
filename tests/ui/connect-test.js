// ทดสอบ connect.js ในเบราว์เซอร์จริง: เว็บใหม่และเว็บเดิม (OLD_DIR=โฟลเดอร์ที่ใช้ patch แล้ว) กับหลังบ้านจำลอง
const assert = require('node:assert'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright-core');
const scenario = require('../scenario.js'), { totp } = require('../gas-env.js');
const FRONT = path.join(__dirname, '../../frontend'), SHOTS = path.join(__dirname, '../../design/screenshots');
const exe = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
const EXEC = 'https://script.google.com/macros/s/TEST/exec', M = 'wichai@example.com';
const PAGE = `<!DOCTYPE html><html lang="th"><head><meta charset="utf-8"><script src="https://cms-v1.datamindsets.net/connect.js" data-site="newweb" data-title="เว็บทดสอบ"></script></head>
<body><header><h1>เว็บทดสอบ</h1><div class="toolbar"></div></header><nav><button id="home">หน้าแรก</button><button id="report">รายงาน</button></nav><main id="out"></main>
<script>addEventListener('DOMContentLoaded', async () => { const need = await CMS.tabs({ home: document.getElementById('home'), report: document.getElementById('report') }); document.getElementById('out').textContent = 'need:' + need.join(','); });</script></body></html>`;
(async () => {
  const s = scenario(), t = s.start(); let n = 0; const ok = (m) => console.log(`ok ${++n} - ${m}`);
  const add = (webs, x) => { const r = s.admin(t, 'admin.webs.add', { webs, grant: 'all', ...x }); assert.equal(r.ok, true, r.message); };
  const web = (id, url) => ({ id, name: 'เว็บ ' + id, url, category: 'ทดสอบ', icon: 'chart', color: 'pink', tabs: [['home', 'หน้าแรก'], ['report', 'รายงาน']] });
  assert.equal(s.admin(t, 'admin.users.action', { emails: M, do: 'reset2fa' }).ok, true); // ต้องสแกน QR ใหม่
  add([web('newweb', 'https://newweb.datamindsets.net/')]);
  const status = {}, OLD = [['waittime', 'waittime-maesariang/docs', 'mrh-svc1.datamindsets.net/'], ['health-status', 'health_status', 'health-status.datamindsets.net/'], ['person-hdc', 'pop-hdc-mhs1/docs', 'person-hdc-mhs1.datamindsets.net/'], ['ipuc', 'ipuc-dashboard', 'tvpwork-dotcom.github.io/ipuc-dashboard/']];
  status.newweb = { open: true, login_required: false, hidden_tabs: [], login_tabs: [] };
  const browser = await chromium.launch({ executablePath: exe, args: ['--no-proxy-server'] });
  const type = (f) => ({ '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.html': 'text/html', '.svg': 'image/svg+xml', '.csv': 'text/csv' }[path.extname(f)] || 'application/octet-stream');
  const open = async () => {
    const c = await browser.newContext({ viewport: { width: 1280, height: 800 } }), p = await c.newPage(); p.bad = []; p.on('pageerror', (e) => p.bad.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') p.bad.push(m.text()); }); p.csp = () => p.bad.filter((x) => /Content Security/i.test(x));
    await c.route('**/*', (r) => {
      const u = new URL(r.request().url()), full = u.host + u.pathname, cors = { 'Access-Control-Allow-Origin': '*' };
      if (u.href === EXEC) return r.fulfill({ headers: cors, contentType: 'application/json', body: s.cms.post(r.request().postData()) });
      if (u.host === 'cms-v1.datamindsets.net') { let b = fs.readFileSync(path.join(FRONT, u.pathname), 'utf8'); if (u.pathname === '/connect.js') { assert.match(b, /var API = '/); b = b.replace(/var API = '[^']*'/, `var API = '${EXEC}'`); } return r.fulfill({ contentType: 'text/javascript', body: b }); }
      const m = /site-status-([a-z0-9-]+)\.json$/.exec(u.pathname);
      if (m) return status[m[1]] ? r.fulfill({ headers: cors, json: status[m[1]] }) : r.fulfill({ status: 404, headers: cors, body: '' });
      if (u.host === 'newweb.datamindsets.net') return r.fulfill({ contentType: 'text/html; charset=utf-8', body: PAGE });
      const o = OLD.find((x) => full.startsWith(x[2]));
      if (o && process.env.OLD_DIR) { const f = path.join(process.env.OLD_DIR, o[1], decodeURIComponent(full.slice(o[2].length)) || 'index.html'); return fs.existsSync(f) && fs.statSync(f).isFile() ? r.fulfill({ contentType: type(f), body: fs.readFileSync(f) }) : r.fulfill({ status: 404, body: '' }); }
      return r.abort();
    });
    return p;
  };
  const NEW = 'https://newweb.datamindsets.net/', seen = (p, sel) => p.waitForSelector(sel, { state: 'visible', timeout: 9000 });
  let p = await open(); await p.goto(NEW); await seen(p, '#au-in'); assert.equal(await p.textContent('#out'), 'need:'); assert.equal(await p.$('#au'), null); ok('เว็บสาธารณะเปิดได้ทันที มีปุ่มเข้าสู่ระบบ');
  status.newweb = { open: true, login_required: false, hidden_tabs: ['report'], login_tabs: ['home'] };
  p = await open(); await p.goto(NEW); await p.waitForFunction(() => document.getElementById('out').textContent === 'need:home'); assert.equal(await p.isVisible('#report'), false); ok('ปิดแท็บและแท็บที่ต้อง log in ตามที่ตั้งใน CMS');
  status.newweb = { open: false, message: 'ปิดชั่วคราวเพื่อทดสอบ', login_required: false, hidden_tabs: [], login_tabs: [] };
  p = await open(); await p.goto(NEW); await seen(p, '#sg'); assert.match(await p.textContent('#sg'), /ปิดชั่วคราวเพื่อทดสอบ/); assert.equal(await p.isVisible('h1:text("เว็บทดสอบ")'), false); ok('ปิดปรับปรุงจาก CMS แล้วเว็บปิดจริง');
  delete status.newweb; p = await open(); await p.goto(NEW); await seen(p, '#home'); assert.equal(await p.$('#sg'), null); ok('ยังไม่มีไฟล์สถานะ เว็บเปิดตามปกติ ไม่พัง');
  status.newweb = { open: true, login_required: true, hidden_tabs: [], login_tabs: [] };
  p = await open(); await p.goto(NEW); await seen(p, '#au'); fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, 'connect-login.png') });
  await p.fill('#au [name=email]', M); await p.fill('#au [name=password]', s.PW); await p.click('#au .au-go');
  await seen(p, '#au [name=code]'); if (await p.$('#au .au-qr')) { await seen(p, '#au .au-qr img'); s.secrets[M] = (await p.textContent('#au .au-secret')).replace(/ /g, ''); ok('QR ตั้ง 2 ชั้นวาดในเครื่องได้'); }
  s.step(); await p.fill('#au [name=code]', totp(s.secrets[M], s.w.clock)); await p.click('#au .au-go'); await seen(p, '#au-out'); assert.equal(await p.$('#au'), null); assert.ok(await p.$('#au-user')); ok('ล็อกอินด้วยบัญชี CMS และรหัส 2 ชั้นเข้าเว็บใหม่ได้');
  await p.reload(); await seen(p, '#au-user'); assert.equal(await p.$('#au'), null); ok('โหลดใหม่ไม่ต้องล็อกอินซ้ำ');
  if (process.env.OLD_DIR) for (const [id, , url] of OLD) {
    status[id] = { open: true, login_required: false, hidden_tabs: [], login_tabs: [] };
    p = await open(); await p.goto('https://' + url, { waitUntil: 'domcontentloaded' }); await p.waitForTimeout(700); assert.equal(await p.$('#sg'), null); assert.equal(await p.$('#au'), null); assert.ok((await p.evaluate(() => getComputedStyle(document.body).visibility)) === 'visible'); assert.ok(await p.$('#au-in, #au-out') || !(await p.$('.toolbar')), 'ปุ่มเข้าสู่ระบบ ' + id); assert.deepEqual(p.csp(), []);
    await p.screenshot({ path: `/tmp/old/${id}.png` });
    status[id].open = false; p = await open(); await p.goto('https://' + url, { waitUntil: 'domcontentloaded' }); await seen(p, '#sg'); assert.deepEqual(p.csp(), []);
    status[id] = { open: true, login_required: true, hidden_tabs: [], login_tabs: [] }; p = await open(); await p.goto('https://' + url, { waitUntil: 'domcontentloaded' }); await seen(p, '#au [name=email]'); assert.deepEqual(p.csp(), []); ok(`เว็บเดิม ${id}: เปิด ปิด และบังคับล็อกอินจาก CMS ได้`);
  }
  await browser.close(); console.log(`ผ่าน ${n} ข้อ`);
})().catch((e) => { console.error(e); process.exit(1); });
