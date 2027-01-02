import { h, icon, tile, button, toast, confirmBox, thai, segment, toggle, lookPicker, grip, sortable } from './ui.js';
import { S, can, act, chip, empty, form, tabsBar, redraw, siteLook, liveSites, siteOptions } from './pages.js';
/* ---------- เนื้อหาเว็บ: ไฟล์ดาวน์โหลด ลิงก์ ข่าว และข้อมูลหน่วยงาน ---------- */
const KINDS = [['file', 'ไฟล์ดาวน์โหลด', 'down'], ['link', 'ลิงก์เว็บ', 'link'], ['news', 'ข่าวประกาศ', 'bell'], ['info', 'ข้อมูลหน่วยงาน', 'info']];
const now = { site: '', kind: 'file', cat: '', q: '', data: null, loading: '' };
const field = (label, input, hint) => h('label', { class: 'field' }, h('span', {}, label), input, hint && h('small', { class: 'under' }, hint));
export const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
const cats = () => now.data.cats.filter((c) => c.kind === now.kind);
const items = () => now.data.items.filter((r) => r.kind === now.kind);
async function send(action, extra, done) {
  const r = await act(action, { site: now.site, ...extra }, done);
  if (r) { now.data = r; redraw(); }
  return r;
}
async function open(site) {
  now.site = site; now.data = null; now.cat = ''; now.q = ''; now.loading = site;
  const r = await act('admin.content.get', { site });
  if (now.loading !== site) return; // เลือกเว็บอื่นไปแล้วระหว่างรอ
  now.data = r || { error: true }; redraw();
}
export function contentPage() {
  const list = liveSites().filter((s) => !s.locked);
  if (!list.length) return empty('globe', 'ยังไม่มีเว็บในทะเบียน');
  const s = list.find((x) => x.id === now.site) || list[0];
  if (s.id !== now.site) open(s.id);
  const head = h('section', { class: 'card flat slim' }, h('div', { class: 'filters' }, h('label', { class: 'pick-site', style: { 'min-width': '0' } }, tile(...siteLook(s)), h('select', { style: { 'min-width': '0', width: '100%' }, 'aria-label': 'เลือกเว็บ', onchange: (e) => { open(e.target.value); redraw(); } }, siteOptions(list, s.id)))));
  if (!now.data) return [head, h('p', { class: 'boot' }, 'กำลังโหลดเนื้อหา…')];
  if (now.data.error) return [head, h('section', { class: 'card flat' }, empty('warn', 'โหลดเนื้อหาไม่สำเร็จ'), button('ลองใหม่', { kind: 'primary', ic: 'refresh', onclick: () => open(s.id) }))];
  const edit = can('content.manage');
  return [head, tabsBar('ประเภทเนื้อหา', KINDS.map(([k, t, ic]) => [k, t, now.data.items.filter((r) => r.kind === k).length, ic]), now.kind, (k) => { now.kind = k; now.cat = ''; now.q = ''; redraw(); }), catCard(edit), itemCard(edit)];
}
function catCard(edit) {
  const rows = h('div', { class: 'webs', 'data-drop': 'content-cats' }, cats().map((c) => { const n = items().filter((r) => r.cat === c.id).length; return h('div', { class: 'web', 'data-id': c.id }, edit && grip(c.name), tile(c.icon, c.color), h('div', { class: 'grow' }, h('b', {}, c.name)), chip(`${n} รายการ`, n ? 'blue' : 'gray'),
    edit && h('span', { class: 'row wrap' }, button('แก้ไข', { kind: 'soft', ic: 'pen', onclick: () => catForm(c) }), button('ลบ', { kind: 'soft red', ic: 'trash', onclick: () => catDelete(c, n) }))); }));
  if (edit) sortable(rows, () => send('admin.content.cat', { kind: now.kind, do: 'order', ids: [...rows.children].map((e) => e.dataset.id) }, 'บันทึกลำดับหมวดแล้ว'));
  return h('section', { class: 'card flat' }, h('div', { class: 'filters' }, h('h2', { class: 'grow' }, 'หมวดหมู่'), edit && button('เพิ่มหมวด', { kind: 'soft', ic: 'plus', onclick: () => catForm() })), cats().length ? rows : empty('folder', 'เพิ่มหมวดก่อน แล้วจึงเพิ่มรายการ'));
}
function catForm(c) {
  const name = h('input', { value: c ? c.name : '', maxlength: '60', required: true, autocomplete: 'off' }), look = lookPicker(c ? c.icon : 'folder', c ? c.color : 'blue');
  form(c ? `แก้ไขหมวด ${c.name}` : 'เพิ่มหมวด', c ? 'pen' : 'plus', 'green', h('div', {}, field('ชื่อหมวด', name), h('div', { class: 'field' }, h('span', {}, 'สีและไอคอน'), look.node)), 'บันทึก',
    () => name.reportValidity() && send('admin.content.cat', { kind: now.kind, do: c ? 'edit' : 'add', id: c && c.id, name: name.value, ...look.value() }, 'บันทึกหมวดแล้ว'), true);
}
async function catDelete(c, n) {
  const go = (to) => send('admin.content.cat', { kind: now.kind, do: 'delete', id: c.id, to }, 'ลบหมวดแล้ว');
  if (!n) return await confirmBox({ title: `ลบหมวด ${c.name}`, text: 'หมวดนี้ไม่มีรายการ', yes: 'ลบหมวด', danger: true }) && go();
  const others = cats().filter((x) => x !== c);
  if (!others.length) return toast('เพิ่มหมวดอื่นก่อน แล้วจึงย้ายรายการและลบหมวดนี้ได้', true);
  const to = h('select', {}, others.map((x) => h('option', { value: x.id }, x.name)));
  form(`ลบหมวด ${c.name}`, 'trash', 'red', h('div', {}, h('p', {}, `ย้าย ${n} รายการไปหมวดอื่นก่อนลบ ตัวรายการไม่ถูกลบ`), field('ย้ายไปหมวด', to)), 'ย้ายและลบหมวด', () => go(to.value));
}
function itemCard(edit) {
  const label = KINDS.find((k) => k[0] === now.kind)[1], box = h('div');
  const draw = () => {
    const q = now.q.trim().toLowerCase(), list = items().filter((r) => (!now.cat || r.cat === now.cat) && (!q || [r.title, r.text, r.name, r.url].join(' ').toLowerCase().includes(q))), full = !q;
    const rows = h('div', { class: 'webs', 'data-drop': 'content-items' }, list.map((r) => { const c = cats().find((x) => x.id === r.cat) || { name: 'ไม่มีหมวด', icon: 'warn', color: 'gray' };
      return h('div', { class: 'web', 'data-id': r.id }, edit && full && grip(r.title), tile(c.icon, c.color), h('div', { class: 'grow' }, h('b', {}, r.title), h('small', {}, [r.file ? `${r.name} (${size(+r.size)})` : r.url, thai(r.date || r.updated_at)].filter(Boolean).join(' · '))),
        h('span', { class: 'chips' }, chip(c.name, 'violet'), r.access === 'login' ? chip('ต้อง log in', 'blue', 'lock') : chip('สาธารณะ', 'teal'), r.state === 'off' && chip('ปิดอยู่', 'orange')),
        edit && h('span', { class: 'row wrap' }, toggle('แสดง ' + r.title, r.state === 'on', (v) => send('admin.content.item', { id: r.id, do: v ? 'on' : 'off' }, v ? 'เปิดแล้ว' : 'ปิดแล้ว').then((x) => { if (!x) redraw(); })), button('แก้ไข', { kind: 'soft', ic: 'pen', onclick: () => itemForm(r) }), button('ลบ', { kind: 'soft red', ic: 'trash', onclick: () => itemDelete(r) }))); }));
    if (edit && full) sortable(rows, () => send('admin.content.item', { do: 'order', ids: [...rows.children].map((e) => e.dataset.id) }, 'บันทึกลำดับแล้ว'));
    box.replaceChildren(list.length ? rows : empty('search', 'ยังไม่มีรายการ'));
  };
  draw();
  return h('section', { class: 'card flat' }, h('div', { class: 'filters' }, h('label', { class: 'search' }, icon('search'), h('input', { type: 'search', placeholder: 'ค้นหา' + label, 'aria-label': 'ค้นหา' + label, value: now.q, oninput: (e) => { now.q = e.target.value; draw(); } })),
    h('select', { 'aria-label': 'กรองตามหมวด', onchange: (e) => { now.cat = e.target.value; draw(); } }, h('option', { value: '' }, 'ทุกหมวด'), cats().map((c) => h('option', { value: c.id, selected: c.id === now.cat }, c.name))),
    edit && button('เพิ่ม' + label, { kind: 'primary', ic: 'plus', onclick: () => (cats().length ? itemForm() : toast('เพิ่มหมวดก่อน', true)) })), now.kind === 'news' && h('p', { class: 'note' }, 'หน้าเว็บเรียงข่าวตามวันที่ ใหม่สุดก่อน'), box);
}
const readFile = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = () => no(new Error('อ่านไฟล์ไม่ได้')); r.readAsDataURL(f); });
function itemForm(r) {
  const k = now.kind, v = r || { cat: now.cat || cats()[0].id, access: 'public' };
  const title = h('input', { value: v.title || '', maxlength: '200', required: true, autocomplete: 'off' }), text = h('textarea', { rows: k === 'news' || k === 'info' ? '6' : '2', maxlength: '5000' }, v.text || '');
  const url = h('input', { type: 'url', value: v.url || '', maxlength: '500', placeholder: 'https://', pattern: 'https://.+', required: k === 'link' }), date = h('input', { type: 'date', value: v.date || '' });
  const cat = h('select', {}, cats().map((c) => h('option', { value: c.id, selected: c.id === v.cat }, c.name)));
  const file = h('input', { type: 'file', accept: '.pdf,.docx,.xlsx,.pptx,.jpg,.jpeg,.png,.webp' }), checked = h('input', { type: 'checkbox' }), drop = h('input', { type: 'checkbox' }); let access = v.access;
  const f = h('form', { onsubmit: (e) => e.preventDefault() }, field('ชื่อรายการ', title), h('div', { class: 'two' }, field('หมวด', cat), field('วันที่ (ค.ศ. ในช่องนี้ หน้าเว็บแสดง พ.ศ.)', date)), field('รายละเอียด (ไม่บังคับ)', text),
    k !== 'link' && field(k === 'file' ? 'ไฟล์ (ไม่เกิน 10 MB)' : 'แนบภาพหรือเอกสาร (ไม่บังคับ ไม่เกิน 10 MB)', file, v.file ? 'ไฟล์ปัจจุบัน: ' + v.name + ' เลือกใหม่เมื่อต้องการแทน' : ''),
    k !== 'link' && h('label', { class: 'plain' }, checked, h('span', {}, 'ตรวจแล้ว ไฟล์ไม่มีเลขบัตรประชาชนหรือข้อมูลสุขภาพรายบุคคล')), v.file && k !== 'file' && h('label', { class: 'plain' }, drop, h('span', {}, 'เอาไฟล์แนบออก')),
    field(k === 'link' ? 'ลิงก์' : k === 'file' ? 'หรือใช้ลิงก์แทนไฟล์ (ไฟล์ใหญ่กว่า 10 MB)' : 'ลิงก์อ่านต่อ (ไม่บังคับ)', url), h('div', { class: 'field' }, h('span', {}, 'ใครเห็นได้'), segment('access', 'ใครเห็นได้', [['public', 'สาธารณะ', 'green'], ['login', 'ต้อง log in', 'blue']], access, (x) => { access = x; }), h('small', { class: 'under' }, 'แบบต้อง log in คนทั่วไปยังเห็นชื่อรายการ แต่เปิดไม่ได้')));
  form((r ? 'แก้ไข' : 'เพิ่ม') + KINDS.find((x) => x[0] === k)[1], r ? 'pen' : 'plus', 'green', f, 'บันทึก', async () => {
    if (!f.reportValidity()) return false;
    const pick = file.files[0], q = { kind: k, id: r && r.id, was: r && r.updated_at, title: title.value, text: text.value, date: date.value, url: url.value, cat: cat.value, access, drop: drop.checked };
    if (!pick) return send('admin.content.save', q, 'บันทึกแล้ว');
    if (pick.size > 10485760) { toast('ไฟล์ใหญ่เกิน 10 MB', true); return false; }
    if (!checked.checked) { toast('ติ๊กยืนยันว่าไฟล์ไม่มีข้อมูลส่วนบุคคลก่อน', true); return false; }
    try { return await send('admin.content.upload', { ...q, name: pick.name, checked: true, data: await readFile(pick) }, 'อัปโหลดและบันทึกแล้ว'); } catch (e) { toast(e.message, true); return false; }
  }, true);
}
async function itemDelete(r) {
  if (await confirmBox({ title: 'ลบ ' + r.title, text: 'รายการหายจากเว็บทันที เรียกคืนจากหน้านี้ไม่ได้' + (r.file ? ' ไฟล์ย้ายไปถังขยะของ Google Drive' : '') + ' ถ้าแค่ไม่ต้องการแสดงให้ปิดแทน', yes: 'ลบ', danger: true })) await send('admin.content.item', { id: r.id, do: 'delete' }, 'ลบแล้ว');
}
