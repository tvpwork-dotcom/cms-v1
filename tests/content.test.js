const test = require('node:test'), assert = require('node:assert');
const scenario = require('./scenario.js'), drive = require('./drive-mock.js');
const PDF = Buffer.from('%PDF-1.4 ทดสอบ').toString('base64');
function setup() {
  const s = scenario(), d = drive(s), t = s.start(), a = (action, x) => s.admin(t, 'admin.content.' + action, { site: 'agency', ...x });
  const web = (id) => ({ id, name: 'หน่วยงาน ' + id, url: `https://${id}.datamindsets.net/`, category: 'ทดสอบ', icon: 'building', color: 'blue', tabs: [['home', 'หน้าแรก'], ['downloads', 'ดาวน์โหลด']] });
  assert.equal(s.admin(t, 'admin.webs.add', { webs: [web('agency'), web('other')] }).ok, true);
  const cat = (kind, name) => a('cat', { do: 'add', kind, name, icon: 'folder', color: 'blue' }).cats.find((c) => c.name === name).id;
  const pub = (x) => s.cms.call({ action: 'content', site: 'agency', ...x }), file = (id, x) => s.cms.call({ action: 'content.file', site: 'agency', id, ...x });
  return { s, d, t, a, cat, pub, file };
}
const up = (cat, x) => ({ kind: 'file', cat, title: 'แบบฟอร์ม', text: '', date: '', url: '', access: 'public', name: 'form.pdf', data: PDF, checked: true, ...x });
test('ไฟล์: อัปโหลด เผยแพร่ ดาวน์โหลด แก้ ปิด และลบ', () => {
  const { s, d, a, cat, pub, file } = setup(), c = cat('file', 'แบบฟอร์ม');
  const r = a('upload', up(c)); assert.equal(r.ok, true, r.message);
  const id = r.items[0].id; assert.equal(r.items[0].file, true); assert.equal(r.items[0].updated_by, undefined);
  assert.deepEqual(pub().items[0].file, { name: 'form.pdf', mime: 'application/pdf', size: Buffer.from(PDF, 'base64').length });
  assert.doesNotMatch(JSON.stringify(pub()), /drv\d|@/); assert.equal(file(id).data, PDF);
  s.w.clock += 2000;
  const e = a('upload', up(c, { id, was: r.items[0].updated_at, name: 'new.pdf' })); assert.equal(e.ok, true, e.message);
  assert.equal(Object.values(d.files).filter((f) => f.trashed).length, 1); assert.match(a('save', { ...up(c), data: undefined, id, was: 'old' }).message, /มีคนแก้/);
  a('item', { do: 'off', id }); assert.equal(pub().items.length, 0); assert.equal(file(id).ok, false);
  a('item', { do: 'delete', id }); assert.equal(Object.values(d.files).filter((f) => f.trashed).length, 2);
});
test('ไฟล์ที่ต้อง log in: คนนอกไม่ได้ลิงก์หรือไฟล์ สมาชิกที่ไม่มีสิทธิ์เว็บนี้ก็ไม่ได้', () => {
  const { s, t, a, cat, pub, file } = setup(), c = cat('file', 'ภายใน'), M = 'malee@example.com';
  const id = a('upload', up(c, { access: 'login', text: 'รายละเอียดภายใน' })).items[0].id;
  assert.equal(pub().items[0].locked, true); assert.doesNotMatch(JSON.stringify(pub()), /รายละเอียดภายใน|form\.pdf/);
  assert.equal(file(id).auth, false); assert.equal(file(id, { session: 'x' }).auth, false);
  const v2 = s.login(s.cms, M, 'v2').session; assert.equal(file(id, { session: v2 }).auth, false);
  s.admin(t, 'admin.users.sites', { emails: [M], sites: ['v2', 'agency'] });
  const m = s.login(s.cms, M, 'agency').session; assert.equal(pub({ session: m }).member, true); assert.equal(file(id, { session: m }).data, PDF);
  assert.equal(s.cms.call({ action: 'content.file', site: 'other', id, session: m }).ok, false);
});
test('หมวดและลำดับ: เพิ่ม แก้ เรียง ย้ายก่อนลบ และไม่ข้ามเว็บ', () => {
  const { s, t, a, cat, pub } = setup(), x = cat('link', 'หน่วยงานสาธารณสุข'), y = cat('link', 'ระบบงาน'), other = cat('file', 'แบบฟอร์ม');
  const link = (title, c) => a('save', { kind: 'link', cat: c, title, url: 'https://example.com/', access: 'public' });
  link('ก', x); const r = link('ข', x); assert.equal(r.ok, true, r.message);
  const ids = r.items.map((i) => i.id).reverse(); a('item', { do: 'order', ids }); assert.deepEqual(pub().items.map((i) => i.title), ['ข', 'ก']);
  assert.match(link('ค', other).message, /เลือกหมวด/); assert.match(a('cat', { do: 'add', kind: 'link', name: 'ระบบงาน' }).message, /แล้ว/);
  assert.match(a('cat', { do: 'delete', kind: 'link', id: x }).message, /2 รายการ/); assert.match(a('cat', { do: 'delete', kind: 'link', id: x, to: other }).message, /2 รายการ/);
  assert.equal(a('cat', { do: 'delete', kind: 'link', id: x, to: y }).ok, true); assert.ok(pub().items.every((i) => i.cat === y));
  assert.equal(s.admin(t, 'admin.content.item', { site: 'other', do: 'delete', id: ids[0] }).ok, false);
});
test('ปฏิเสธข้อมูลไม่ปลอดภัย และไม่เหลือไฟล์ค้างเมื่อบันทึกไม่ผ่าน', () => {
  const { d, a, cat } = setup(), c = cat('file', 'แบบฟอร์ม'), l = cat('link', 'ลิงก์');
  for (const url of ['http://example.com', 'javascript:alert(1)', 'https://a"b']) assert.match(a('save', { kind: 'link', cat: l, title: 'x', url }).message, /https/);
  assert.match(a('upload', up(c, { name: 'run.exe' })).message, /รับไฟล์/); assert.match(a('upload', up(c, { name: 'a.docx' })).message, /ไม่ตรง/);
  assert.match(a('upload', up(c, { checked: false })).message, /ยืนยัน/); assert.match(a('save', { kind: 'file', cat: c, title: 'เลข 1-1017-00230-70-8' }).message, /เลขบัตร/);
  assert.match(a('upload', up('nope')).message, /เลือกหมวด/); assert.ok(Object.values(d.files).filter((f) => f.bytes).every((f) => f.trashed));
  d.down = true; assert.match(a('upload', up(c)).message, /ที่เก็บไฟล์/);
});
test('ขนาดคำขอ: รับใหญ่เฉพาะคำสั่งอัปโหลด', () => {
  const { s, t, a, cat } = setup(), c = cat('file', 'ใหญ่'), big = Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(200000)]).toString('base64');
  assert.equal(a('upload', up(c, { data: big })).ok, true); assert.equal(s.admin(t, 'admin.content.save', { site: 'agency', ...up(c, { data: big }) }).ok, false);
  s.admin(t, 'admin.webs.state', { ids: ['agency'], do: 'delete' }); assert.equal(s.w.books[s.cms.props.SPREADSHEET_ID].getSheetByName('CONTENT').raw.data.slice(1).filter((r) => r[0]).length, 0);
});
