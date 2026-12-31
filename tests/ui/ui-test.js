// ทดสอบหน้าเว็บด้วยเบราว์เซอร์จริงบนหลังบ้านจำลอง
const assert = require('node:assert'), path = require('path'), fs = require('fs');
const { chromium } = require('playwright-core');
const serve = require('./server.js');
const SHOTS = path.join(__dirname, '../../design/screenshots');
const exe = process.env.CHROME || ['/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const { s, server, url, code } = await serve();
  const browser = await chromium.launch({ executablePath: exe });
  const errors = []; let n = 0;
  const ok = (name) => console.log(`ok ${++n} - ${name}`);
  const open = async (size) => { const p = await (await browser.newContext({ viewport: size, locale: 'th-TH' })).newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); }); return p; };
  const signIn = async (p, email = s.OWNER, password = s.PW) => {
    await p.goto(url); await p.fill('[name=email]', email); await p.fill('[name=password]', password); await p.click('button[type=submit]');
    await p.waitForSelector('[name=code]'); await p.fill('[name=code]', code(email)); await p.click('button[type=submit]'); await p.waitForSelector('.top');
  };
  const go = async (p, r) => { await p.evaluate((x) => { location.hash = '#/' + x; }, r); await p.waitForFunction((x) => document.querySelector(`nav a[href="#/${x}"][aria-current]`), r); };
  const shot = async (p, name) => { await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(260); // รอแอนิเมชันจบ
    await p.screenshot({ path: path.join(SHOTS, name + '.png') }); };
  const wide = (p) => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const yes = (p) => p.click('dialog.box .row.end button:last-child');
  const toast = (p, re) => p.waitForFunction((x) => [...document.querySelectorAll('.toast')].some((t) => new RegExp(x).test(t.textContent)), re.source);

  const p = await open({ width: 1440, height: 900 });
  await p.goto(url); await shot(p, 'desktop-login');
  await p.fill('[name=email]', s.OWNER); await p.fill('[name=password]', 'Wrong123456'); await p.click('button[type=submit]');
  await p.waitForFunction(() => /ไม่ถูกต้อง/.test(document.querySelector('.msg').textContent)); ok('รหัสผิดแจ้งข้อความ ไม่เข้าระบบ');
  await signIn(p); ok('เข้าสู่ระบบด้วยบัญชีเดิมและรหัส 2 ชั้น');
  const groups = await p.$$eval('.nav-group h2 span', (x) => x.map((e) => e.textContent));
  assert.deepEqual(groups, ['ภาพรวม', 'ผู้ใช้และสิทธิ์', 'เว็บไซต์', 'นำเข้าข้อมูล', 'ประวัติ', 'ตั้งค่า']); ok('เมนูซ้ายแบ่งหมวดครบ');
  const ROUTES = ['overview', 'users', 'pending', 'staff', 'hub', 'sites', 'tabs', 'webs', 'audit', 'security', 'migrate', 'menu', 'account'];
  for (const r of ROUTES) { await go(p, r); assert.ok(await wide(p) <= 0, r + ' ล้นจอ'); await shot(p, 'desktop-' + r); }
  ok('ทุกหน้าเปิดได้และไม่ล้นจอ 1440');
  await go(p, 'hub'); assert.deepEqual(await p.$$eval('.app-cover', (x) => x.map((e) => [e.target, e.href.startsWith('https://')])), Array(4).fill(['_blank', true])); assert.ok(await p.$$eval('.cat', (x) => x.length) >= 2);
  await p.click('.app-tools button'); await p.waitForSelector('.drawer .switch'); await p.click('.drawer .close'); ok('ศูนย์รวมเว็บมีลิงก์ครบทุกเว็บ แยกหมวด และตั้งค่าได้จากการ์ด');
  await go(p, 'overview'); await p.click('.fold'); await p.waitForTimeout(300); await shot(p, 'desktop-overview-compact'); await p.click('.fold');
  assert.equal(await p.evaluate(() => { const n = document.querySelector('.side nav'); return n.scrollHeight - n.clientHeight; }), 0); ok('เมนูแสดงครบโดยไม่ต้องเลื่อนที่จอสูง 900');
  await p.click('.people .good'); await yes(p); await toast(p, /อนุมัติแล้ว/);
  assert.equal(s.user(s.cms, 'somchai@example.com').status, 'ACTIVE'); ok('อนุมัติจากหน้าภาพรวม');
  await go(p, 'users'); await p.fill('[type=search]', 'มาลี'); assert.equal(await p.$$eval('tbody tr', (x) => x.length), 1); await p.click('tbody .name');
  await p.waitForSelector('.drawer'); await shot(p, 'desktop-user-drawer');
  await p.uncheck('.drawer [value=v1]'); await p.uncheck('.drawer [value=statement]'); await p.click('.drawer .body > .btn.primary'); await toast(p, /บันทึกสิทธิ์เว็บแล้ว/);
  assert.equal(s.user(s.cms, 'malee@example.com').sites, 'province,v2'); await p.click('.drawer .close'); ok('ค้นหาและตั้งสิทธิ์เว็บรายคน');
  await p.fill('[type=search]', ''); await p.click('.filters .btn.primary'); await p.waitForSelector('dialog.box form');
  for (const [k, v] of Object.entries({ email: 'natee@example.com', first: 'นที', last: 'ใหม่', position: 'นักวิชาการ', org: 'รพ.สต.ตัวอย่าง 3' })) await p.fill(`dialog.box [name=${k}]`, v);
  await p.check('dialog.box [value=v2]'); await shot(p, 'desktop-user-add'); await yes(p); await toast(p, /เพิ่มผู้ใช้แล้ว/); assert.equal(s.user(s.cms, 'natee@example.com').sites, 'v2'); ok('เพิ่มผู้ใช้ใหม่');
  await p.selectOption('[aria-label="กรองตามระดับ"]', 'owner'); assert.equal(await p.$$eval('tbody tr', (x) => x.length), 1); await p.selectOption('[aria-label="กรองตามระดับ"]', 'all'); ok('กรองตามระดับผู้ใช้');
  await p.check('[aria-label="เลือก มาลี ทดสอบ"]'); await p.check('[aria-label="เลือก อรทัย ตัวอย่าง"]'); await p.click('.bulk .btn.primary'); for (const v of ['province', 'v2', 'statement']) await p.check(`dialog.box [value=${v}]`); await yes(p);
  await p.waitForFunction(() => !document.querySelector('dialog')); assert.equal(s.user(s.cms, 'orathai@example.com').sites, 'province,v2,statement'); ok('ตั้งสิทธิ์เว็บหลายคนพร้อมกัน');
  const live = s.w.github[s.LIVE + 'site-status-maesariang-v2.json'];
  await go(p, 'tabs'); await p.click('.site-tabs button:nth-child(2)'); await p.check('[name="v2:monitor"][value=login]', { force: true }); assert.ok(await p.$('.tabrow.changed')); await shot(p, 'desktop-tabs-edited');
  await p.click('.savebar .primary'); await yes(p); await toast(p, /ไฟล์ทดลอง/);
  assert.deepEqual(s.status('site-status-maesariang-v2.json', true).login_tabs, ['monitor']); assert.equal(s.w.github[s.LIVE + 'site-status-maesariang-v2.json'], live); ok('ตั้งสิทธิ์แท็บลงไฟล์ทดลอง ไฟล์จริงไม่เปลี่ยน');
  await go(p, 'sites'); assert.equal(await p.$$eval('.locked input, .locked button', (x) => x.length), 0); ok('แม่สะเรียง Version1 แก้ไม่ได้');
  await go(p, 'migrate'); await p.click('.cards2 .btn.primary'); await p.waitForSelector('.report'); ok('เทียบข้อมูลกับระบบเดิม');
  const bad = 'x@example.com';
  s.reg([bad, '<img src=x onerror=alert(1)>', 'ข', 'ค', 'ง'], s.cms.call); await p.click('[aria-label="โหลดใหม่"]'); await toast(p, /โหลดข้อมูลล่าสุด/); await go(p, 'pending');
  assert.equal(await p.$('main img'), null); assert.match(await p.textContent('tbody'), /<img src=x/); ok('ชื่อที่มี HTML แสดงเป็นข้อความ');
  await p.click('.fold'); assert.ok(await p.evaluate(() => document.querySelector('.side').getBoundingClientRect().width < 270)); await p.click('.fold');
  s.admin(s.login(s.cms, s.OWNER, 'cms').session, 'admin.users.action', { emails: bad, do: 'delete' });
  // เมนู: เปลี่ยนชื่อ ลากสลับ ทำเมนูย่อย ซ่อน ลบ บันทึก
  const drag = async (from, to, where = .8) => { const g = p.locator(from), t = p.locator(to); await t.scrollIntoViewIfNeeded(); await g.scrollIntoViewIfNeeded(); const a = await g.boundingBox(), b = await t.boundingBox(); await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down(); await p.mouse.move(b.x + b.width / 2, b.y + b.height * .5, { steps: 6 }); await p.mouse.move(b.x + b.width / 2, b.y + b.height * where, { steps: 4 }); await p.mouse.up(); };
  const names = () => p.$$eval('.side nav .nav-item > span:not(.tile)', (x) => x.map((e) => e.textContent));
  await go(p, 'menu'); await p.click('[aria-label="แก้ไข ผู้ใช้ทั้งหมด"]'); await p.fill('dialog.box input', 'สมาชิก'); await yes(p); assert.ok((await names()).includes('สมาชิก'));
  await drag('[aria-label^="ลากเพื่อย้าย ระดับและสิทธิ์"]', '.menu-row:has([aria-label="แก้ไข สมาชิก"])', .15); let list = await names(); assert.ok(list.indexOf('ระดับและสิทธิ์') < list.indexOf('สมาชิก')); ok('จัดการเมนู: เปลี่ยนชื่อและลากสลับตำแหน่ง');
  await p.locator('.menu-group').nth(2).getByText('เพิ่มกลุ่มเมนูย่อย').click(); await p.fill('dialog.box input', 'งานเว็บ'); await yes(p);
  await drag('[aria-label^="ลากเพื่อย้าย สิทธิ์รายแท็บ"]', '.menu-group:nth-child(3) .menu-sub', .5); assert.ok(await p.$('.nav-sub a[href="#/tabs"]')); await shot(p, 'desktop-menu-edit');
  await p.focus('[aria-label^="ลากเพื่อย้าย ประวัติการใช้งาน"]'); await p.keyboard.press('ArrowUp'); assert.equal(await p.$$eval('.menu-group:nth-child(4) .menu-row', (x) => x.some((e) => /ประวัติการใช้งาน/.test(e.textContent))), true);
  await p.click('[aria-label="ลบ HC2570"]'); await p.click('[aria-label="ซ่อน ความปลอดภัย"]'); await p.click('.savebar .primary'); await toast(p, /บันทึกเมนูแล้ว/); await p.reload(); await p.waitForSelector('.side'); list = await names();
  assert.ok(list.includes('สมาชิก') && !list.includes('HC2570') && !list.includes('ความปลอดภัย')); assert.ok(await p.$('.nav-sub a[href="#/tabs"]')); ok('เมนูย่อย ซ่อน ลบ ย้ายด้วยแป้นพิมพ์ และคงอยู่หลังโหลดใหม่');
  await p.click('.nav-folder .nav-item'); assert.equal(await p.$('.nav-sub'), null); await p.click('.nav-folder .nav-item'); await p.click('text=กลับเป็นเมนูมาตรฐาน'); await yes(p); await toast(p, /มาตรฐานแล้ว/); assert.ok((await names()).includes('ผู้ใช้ทั้งหมด')); ok('พับเมนูย่อยและกลับเป็นเมนูมาตรฐาน');
  // ทะเบียนเว็บ
  await go(p, 'webs'); await p.click('text="เพิ่มเว็บ"'); await p.fill('[name=name]', 'ติดตามความดัน'); await p.fill('[name=url]', 'https://bp.datamindsets.net/'); assert.equal(await p.inputValue('[name=id]'), 'bp'); await p.fill('[name=category]', 'โรคเรื้อรัง');
  await p.click('text=วางหลายบรรทัด'); await p.fill('dialog.box textarea', 'home | หน้าแรก\nreport | รายงาน'); await p.click('text=เพิ่มจากข้อความ'); await drag('.tab-line:nth-child(2) .grip', '.tab-line:nth-child(1)', .1); await p.click('.icon-box [data-v="steth"]'); await shot(p, 'desktop-web-add'); await yes(p);
  await p.waitForSelector('dialog pre'); await shot(p, 'desktop-web-install'); assert.match(await p.textContent('dialog pre'), /data-site="bp"/); await p.click('dialog .row.end .btn');
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.web')].at(-1).dataset.id), 'bp'); ok('เพิ่มเว็บ เรียงแท็บด้วยการลาก และได้โค้ดติดตั้ง');
  await drag('.web[data-id=bp] .grip', '.web[data-id=province]', .1); await toast(p, /บันทึกลำดับแล้ว/); assert.equal(await p.$eval('.web', (e) => e.dataset.id), 'bp'); ok('ลากสลับลำดับเว็บ');
  await p.click('text="เพิ่มหลายเว็บ"'); await p.click('text=/ใส่เว็บเดิมที่เคยสร้างไว้ 4 เว็บ/'); assert.match(await p.inputValue('dialog.box textarea'), /waittime \| .*mrh-svc1/); assert.ok(await p.isChecked('dialog.box [name=start][value=open]')); await shot(p, 'desktop-webs-old'); ok('ใส่รายการเว็บเดิมให้ครบในคลิกเดียว'); await p.fill('dialog.box textarea', Array.from({ length: 100 }, (_, i) => `site-${i} | เว็บตัวอย่าง ${i} | https://site-${i}.datamindsets.net/ | หมวด ${i % 6 + 1}`).join('\n')); await yes(p); await toast(p, /เพิ่ม 100 เว็บแล้ว/); await shot(p, 'desktop-webs-100');
  await go(p, 'sites'); await shot(p, 'desktop-sites-100'); assert.equal(await p.$$eval('tbody tr', (x) => x.length), 30); await p.fill('[type=search]', 'ตัวอย่าง 7'); await p.click('[aria-label^="เลือกทั้งหมด"]'); await p.click('.bulk .soft.red'); await yes(p); await toast(p, /ปิดปรับปรุงแล้ว 11 เว็บ/);
  assert.equal(s.status('site-status-site-77.json', true).open, false); await p.fill('[type=search]', ''); ok('105 เว็บ: ค้นหา เลือก และปิดพร้อมกัน 11 เว็บ');
  await go(p, 'tabs'); await p.selectOption('.pick-site select', 'bp'); assert.equal(await p.$$eval('.tabrow', (x) => x.length), 2); await go(p, 'users'); await p.click('tbody .name'); await p.waitForSelector('.drawer'); await p.waitForTimeout(250); await shot(p, 'desktop-user-sites-100'); await p.click('.drawer .close'); await go(p, 'overview'); assert.ok(await wide(p) <= 0); ok('หน้าแท็บ ผู้ใช้ และภาพรวมรองรับเว็บจำนวนมาก');
  s.w.clock += 9 * 3600000; await p.click('[aria-label="โหลดใหม่"]'); await p.waitForSelector('.login-card'); ok('หมดเวลาแล้วกลับหน้าเข้าสู่ระบบ');

  // ผู้ดูแลใหม่ที่ถูกรีเซ็ต 2 ชั้น ต้องสแกน QR ก่อนเข้า
  const own = s.login(s.cms, s.OWNER, 'cms').session, W = 'wichai@example.com';
  s.admin(own, 'admin.users.role', { email: W, role: 'auditor' }); s.admin(own, 'admin.users.action', { emails: W, do: 'reset2fa' });
  const q = await open({ width: 390, height: 844 });
  await q.goto(url); await shot(q, 'mobile-login'); await q.fill('[name=email]', W); await q.fill('[name=password]', s.PW); await q.click('button[type=submit]'); await q.waitForSelector('.qr img');
  s.secrets[W] = (await q.textContent('.qr code')).replace(/ /g, ''); await q.fill('[name=code]', code(W)); await q.click('button[type=submit]'); await q.waitForSelector('.top'); ok('ผู้ดูแลที่ยังไม่ตั้ง 2 ชั้นถูกบังคับให้ตั้งก่อน');
  await go(q, 'users'); assert.equal(await q.$('tbody input'), null); await go(q, 'sites'); assert.equal(await q.$('.savebar'), null); ok('ผู้ตรวจสอบเห็นอย่างเดียว ไม่มีปุ่มแก้');
  const m = await open({ width: 390, height: 844 }); await signIn(m);
  for (const r of ROUTES) { await go(m, r); assert.ok(await wide(m) <= 0, r + ' ล้นจอมือถือ'); if (['overview', 'users', 'hub', 'tabs', 'sites', 'staff', 'webs', 'menu'].includes(r)) await shot(m, 'mobile-' + (r === 'menu' ? 'menu-edit' : r)); }
  await m.click('.menu'); await m.waitForTimeout(300); await shot(m, 'mobile-menu'); ok('มือถือ 390 ไม่ล้นจอ และเมนูเปิดได้');
  assert.deepEqual(errors, []); ok('ไม่มีข้อผิดพลาดในคอนโซล');
  s.admin(own, 'admin.users.role', { email: W, role: 'site_admin' });
  const a = await open({ width: 1440, height: 900 }); await signIn(a, W);
  assert.equal(await a.$('nav a[href="#/users"]'), null); assert.doesNotMatch(await a.textContent('body'), /malee@/); await go(a, 'sites'); assert.ok(await a.$('tbody input[type=checkbox]')); await a.evaluate(() => { location.hash = '#/users'; }); await a.waitForSelector('nav a[href="#/overview"][aria-current]');
  assert.deepEqual(errors, []); ok('ผู้ดูแลเว็บเห็นเฉพาะเมนูเว็บ เปิดหน้าผู้ใช้ตรงๆ ไม่ได้');
  // ลืมรหัสผ่าน: ขอลิงก์ เปิดจากอีเมล ตั้งรหัสใหม่ แล้วเข้าด้วยรหัสใหม่
  const f = await open({ width: 390, height: 844 }); await f.goto(url); await f.click('.linkish'); await shot(f, 'mobile-forgot'); await f.fill('[name=email]', s.OWNER); await f.click('button[type=submit]'); await f.waitForSelector('.msg.good:has-text("ส่งลิงก์ตั้งรหัสใหม่")');
  const hash = s.w.mails.at(-1).body.match(/#reset=\w+/)[0]; await f.goto(url + hash); await f.waitForSelector('[name=again]'); assert.equal(await f.evaluate(() => location.hash), ''); assert.ok(await wide(f) <= 0); await shot(f, 'mobile-reset');
  await f.fill('[name=password]', 'Zx876543'); await f.fill('[name=again]', 'Zx876543'); await f.click('button[type=submit]'); await f.waitForSelector('.msg.good:has-text("ตั้งรหัสผ่านใหม่แล้ว")');
  await signIn(f, s.OWNER, 'Zx876543'); await f.evaluate((x) => { location.hash = x; }, hash); await f.waitForSelector('[name=again]'); await f.fill('[name=password]', 'Zx876543'); await f.fill('[name=again]', 'Zx876543'); await f.click('button[type=submit]');
  await f.waitForSelector('.msg:not(.good):has-text("ขอลิงก์ใหม่")'); ok('ลืมรหัสผ่าน: ตั้งรหัสใหม่จากลิงก์ในอีเมลได้ และลิงก์ใช้ซ้ำไม่ได้');
  // ลบเว็บออกจากระบบ และใส่ลิงก์เว็บที่ยังไม่มี
  const x = f; await signIn(x, s.OWNER, 'Zx876543'); await go(x, 'webs'); await x.click('.web[data-id=site-1] .btn.red'); await x.waitForSelector('dialog.box:has-text("ตัวเว็บจริงไม่ถูกลบ")'); await yes(x); await toast(x, /ลบออกจากระบบแล้ว/); assert.equal(await x.$('.web[data-id=site-1]'), null); assert.equal(await x.$('.web[data-id=v2] .btn.red'), null);
  await x.click('text="เพิ่มหลายเว็บ"'); await x.click('text=/ใส่ลิงก์เว็บอื่นที่ยังไม่มี 8 เว็บ/'); assert.ok(await x.isChecked('dialog.box [name=start][value=link]')); const commits = s.w.commits.length; await yes(x); await toast(x, /เพิ่ม 8 เว็บแล้ว/); assert.equal(s.w.commits.length, commits);
  await go(x, 'hub'); assert.match(await x.textContent('.app:has([href="https://ppfmhs1.datamindsets.net/"])'), /ลิงก์อย่างเดียว/); assert.ok(await wide(x) <= 0); ok('ลบเว็บที่ไม่ใช้ และใส่ลิงก์เว็บที่ยังไม่มีในคลิกเดียว');
  assert.deepEqual(errors, []);
  // หมวดเว็บในที่เดียว
  const c = await open({ width: 1440, height: 900 }); await signIn(c, s.OWNER, 'Zx876543'); await go(c, 'webs'); await c.click('[role=tab]:has-text("หมวด"), button:has-text("หมวด")'); await c.click('text="เพิ่มหมวด"'); await c.fill('dialog.box [name=cat]', 'งานวิจัย');
  assert.ok(await c.locator('.icon-box button').count() > 200); await shot(c, 'desktop-icons'); await c.click('.icon-groups button:has-text("การเงิน")'); assert.equal(await c.locator('.icon-box h4').count(), 1);
  await c.fill('.look [type=search]', 'วัคซีน'); await c.click('.icon-box button'); await c.click('.look .t-pink.swatch'); assert.match(await c.textContent('.look-now'), /วัคซีน/); await yes(c); await toast(c, /เพิ่มหมวดแล้ว/);
  const row = (n) => `.web[data-id="${n}"]`; assert.match(await c.textContent(row('งานวิจัย')), /ยังไม่มีเว็บ/);
  await c.click(row('ตรวจสุขภาพ') + ' .btn:has-text("แก้ไข")'); await c.fill('dialog.box [name=cat]', 'คัดกรองสุขภาพ'); await yes(c); await toast(c, /บันทึกหมวดแล้ว/); assert.match(await c.textContent(row('คัดกรองสุขภาพ')), /แม่สะเรียง Version2/);
  await c.focus(row('งานวิจัย') + ' .grip'); await c.keyboard.press('ArrowUp'); await toast(c, /บันทึกลำดับหมวดแล้ว/); await shot(c, 'desktop-cats');
  await c.click(row('คัดกรองสุขภาพ') + ' .btn.red'); await c.selectOption('dialog.box [name=to]', 'งานวิจัย'); await shot(c, 'desktop-cat-delete'); await yes(c); await toast(c, /ย้ายเว็บและลบหมวดแล้ว/); assert.equal(await c.$(row('คัดกรองสุขภาพ')), null);
  await go(c, 'hub'); assert.match(await c.textContent('.cat:has(.cat-head:has-text("งานวิจัย"))'), /แม่สะเรียง Version2/); await c.setViewportSize({ width: 390, height: 844 }); await go(c, 'webs'); await c.waitForTimeout(400); assert.ok(await wide(c) <= 0, 'ล้นจอ ' + await c.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).slice(0, 6).map((e) => e.tagName + '.' + e.className + e.textContent.slice(0, 30)).join('|'))); await shot(c, 'mobile-cats'); await c.click(row('งานวิจัย') + ' .btn:has-text("แก้ไข")'); assert.match(await c.textContent('.look-now'), /วัคซีน/, 'ไอคอนถูกบันทึก'); assert.equal(await c.$eval('dialog.box', (e) => e.scrollWidth - e.clientWidth), 0); await shot(c, 'mobile-icons');
  assert.deepEqual(errors, []); ok('หมวดเว็บ: เพิ่ม เปลี่ยนชื่อ เรียง ย้ายเว็บแล้วลบ ในหน้าเดียว');
  await browser.close(); server.close(); console.log(`ผ่าน ${n} ข้อ`);
})().catch((e) => { console.error(e); process.exit(1); });
