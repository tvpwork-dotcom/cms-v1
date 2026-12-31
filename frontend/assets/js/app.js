import { h, icon, tile, button, toast, confirmBox } from './ui.js';
import { call, post, token, config, setExpired } from './api.js';
import { loginPage } from './login.js';
import * as P from './pages.js';

const root = document.getElementById('root');
if (window.top !== window.self) { root.textContent = 'เปิดหน้านี้ในหน้าต่างของตัวเอง'; throw new Error('framed'); }

/* เมนูซ้าย: หมวด > รายการ [เส้นทาง, ชื่อ, ไอคอน, สี, คำอธิบาย, ฟังก์ชันหน้า] */
const MENU = [
  ['ภาพรวม', [['overview', 'แดชบอร์ด', 'chart', 'blue', 'สรุปผู้ใช้ เว็บไซต์ และเหตุการณ์ล่าสุด', P.overview]]],
  ['ผู้ใช้และสิทธิ์', [['users', 'ผู้ใช้ทั้งหมด', 'users', 'violet', 'ค้นหา กำหนดเว็บที่ใช้ได้ และจัดการบัญชี', () => P.users(), 'users.view'], ['pending', 'รออนุมัติ', 'clock', 'orange', 'คำขอลงทะเบียนที่ยังไม่ได้ตรวจ', () => P.users('pending'), 'users.view'], ['staff', 'ระดับและสิทธิ์', 'shield', 'pink', 'ระดับผู้ใช้ 6 ระดับ และตารางว่าใครทำอะไรได้', P.staff, 'users.view']]],
  ['เว็บไซต์', [['sites', 'เปิด-ปิดเว็บ', 'globe', 'green', 'เปิด ปิดปรับปรุง และบังคับล็อกอินของแต่ละเว็บ', P.sites, 'sites.view'], ['tabs', 'สิทธิ์รายแท็บ', 'tabs', 'teal', 'ตั้งแต่ละแท็บเป็น สาธารณะ ต้อง log in หรือปิด', P.tabs, 'sites.view']]],
  ['นำเข้าข้อมูล', [['hc2570Url', 'HC2570', 'heart', 'red'], ['statementUrl', 'ชดเชย Statement', 'money', 'amber']]],
  ['ประวัติ', [['audit', 'ประวัติการใช้งาน', 'history', 'indigo', 'ใครทำอะไร เมื่อไร', P.audit]]],
  ['ตั้งค่า', [['security', 'ความปลอดภัย', 'lock', 'violet', 'นโยบาย 2 ชั้นและการพักบัญชี', P.security, 'users.view'], ['migrate', 'ย้ายและสำรองข้อมูล', 'move', 'orange', 'เทียบกับระบบเดิม นำเข้า สำรอง และขั้นตอนสลับ', P.migrate, 'system.manage'], ['account', 'บัญชีของฉัน', 'me', 'blue', 'ข้อมูลบัญชีและรหัสผ่าน', P.account]]]
];
const PAGES = Object.fromEntries(MENU.flatMap(([g, items]) => items.filter((i) => i[5]).map((i) => [i[0], { group: g, name: i[1], ic: i[2], color: i[3], about: i[4], draw: i[5], perm: i[6] }])));
const MODE = { parallel: ['โหมดคู่ขนาน', 'orange', 'flask', 'เว็บจริงยังใช้ระบบเดิม การแก้ที่นี่เป็นการทดลอง'], live: ['ใช้งานจริง', 'green', 'ok', ''], frozen: ['หยุดรับการแก้ไข', 'red', 'pause', 'กำลังย้ายระบบ แก้ไขอะไรไม่ได้ชั่วคราว'] };
let view = null;

const route = () => { const r = location.hash.replace(/^#\//, ''); return PAGES[r] && allowed(PAGES[r].perm) ? r : 'overview'; };
const allowed = (perm) => !perm || P.can(perm);
function shell() {
  const nav = h('nav', { 'aria-label': 'เมนูหลัก' }), content = h('main', { id: 'main', tabindex: '-1' }), head = h('div', { class: 'top-title' }), who = h('div', { class: 'top-side' });
  const side = h('aside', { class: 'side', id: 'side' }, h('a', { class: 'brand', href: '#/overview' }, h('img', { src: 'assets/icon.svg', alt: '' }), h('span', {}, h('b', {}, 'CMS หลังบ้านกลาง'), h('small', {}, 'Dashboard สุขภาพ'))), nav,
    h('button', { type: 'button', class: 'fold', onclick: () => { const on = document.body.classList.toggle('mini-side'); localStorage.setItem('cms-mini', on ? '1' : ''); fold.setAttribute('aria-label', on ? 'ขยายเมนู' : 'ย่อเมนู'); } }, icon('collapse'), h('span', {}, 'ย่อเมนู')));
  const fold = side.querySelector('.fold');
  const menuBtn = h('button', { type: 'button', class: 'iconbtn menu', 'aria-label': 'เปิดเมนู', 'aria-expanded': 'false', 'aria-controls': 'side', onclick: () => open(!document.body.classList.contains('side-open')) }, icon('menu'));
  const open = (on) => { document.body.classList.toggle('side-open', on); menuBtn.setAttribute('aria-expanded', String(on)); if (on) nav.querySelector('a').focus(); };
  root.replaceChildren(h('a', { class: 'skip', href: '#main', onclick: (e) => { e.preventDefault(); content.focus(); } }, 'ข้ามไปเนื้อหา'), side, h('div', { class: 'veil', onclick: () => open(false) }),
    h('div', { class: 'page' }, h('header', { class: 'top' }, menuBtn, head, who), content, h('footer', {}, `พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง · CMS ${P.S.data.version}`)));
  document.body.classList.toggle('mini-side', localStorage.getItem('cms-mini') === '1');
  view = { nav, content, head, who, open };
}
function draw() {
  if (!view || !P.S.data) return;
  const d = P.S.data, now = route(), page = PAGES[now], pending = d.users.filter((u) => u.status === 'PENDING').length;
  view.nav.replaceChildren(...MENU.map(([group, all]) => [group, all.filter((i) => allowed(i[6]))]).filter((g) => g[1].length).map(([group, items]) => h('div', { class: 'nav-group' }, h('h2', {}, group), items.map(([id, name, ic, color, , fn]) => fn
    ? h('a', { href: '#/' + id, title: name, 'aria-current': id === now ? 'page' : null }, tile(ic, color), h('span', {}, name), id === 'pending' && pending > 0 && h('b', { class: 'count' }, String(pending)))
    : /^https:\/\//.test(config[id] || '') && h('a', { href: config[id], target: '_blank', rel: 'noopener', title: name + ' (เปิดหลังบ้านเดิม)' }, tile(ic, color), h('span', {}, name), h('i', { class: 'ext' }, icon('link')))))));
  const [mode, color, mic, about] = MODE[d.mode];
  view.head.replaceChildren(h('small', {}, page.group), h('strong', {}, page.name));
  view.who.replaceChildren(h('span', { class: 'chip c-' + color + ' mode', title: about || mode }, icon(mic), mode), h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'โหลดใหม่', title: 'โหลดใหม่', onclick: refresh }, icon('refresh')),
    h('a', { class: 'me', href: '#/account' }, h('span', { class: 'avatar' }, d.me.first.charAt(0)), h('span', {}, d.me.first)), h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'ออกจากระบบ', title: 'ออกจากระบบ', onclick: logout }, icon('out')));
  document.title = page.name + ' · CMS หลังบ้านกลาง';
  view.content.replaceChildren(h('div', { class: 'head' }, tile(page.ic, page.color), h('div', {}, h('h1', {}, page.name), h('p', {}, page.about))), about ? h('p', { class: 'alert' }, icon(mic), h('span', {}, h('b', {}, mode + ' '), about)) : '', h('div', { class: 'content' }, page.draw()));
}
async function load() {
  P.S.data = await call('admin.boot');
  if (!view) shell();
  draw();
}
async function refresh(e) {
  if (P.anyDirty() && !await confirmBox({ title: 'โหลดใหม่', text: 'การแก้ไขเว็บที่ยังไม่บันทึกจะหายไป', yes: 'โหลดใหม่', danger: true })) return;
  const b = e.currentTarget || e.target.closest('button'); b && b.classList.add('spin');
  try { P.S.draft = {}; await load(); toast('โหลดข้อมูลล่าสุดแล้ว'); } catch (err) { toast(err.message, true); } finally { b && b.classList.remove('spin'); }
}
async function logout() {
  if (P.anyDirty() && !await confirmBox({ title: 'ออกจากระบบ', text: 'การแก้ไขเว็บที่ยังไม่บันทึกจะหายไป', yes: 'ออกจากระบบ', danger: true })) return;
  const t = token.get(); reset();
  try { await post({ action: 'logout', session: t }); } catch (e) { toast('ออกจากระบบในเครื่องนี้แล้ว แต่แจ้งเซิร์ฟเวอร์ไม่สำเร็จ', true); }
}
function reset(message) {
  token.set(''); view = null; Object.assign(P.S, { data: null, draft: {}, report: null, q: '', site: '', filter: 'all', level: 'all', auditQ: '' }); P.S.sel.clear();
  document.querySelectorAll('dialog').forEach((d) => d.remove());
  document.body.classList.remove('side-open'); loginPage(root, start, message);
}
async function start() {
  root.replaceChildren(h('p', { class: 'boot' }, 'กำลังโหลดข้อมูล…'));
  try { await load(); } catch (e) {
    if (e.reply && e.reply.auth === false) return;
    root.replaceChildren(h('div', { class: 'boot' }, h('p', {}, e.message), button('ลองใหม่', { kind: 'primary', ic: 'refresh', onclick: start }), button('ออกจากระบบ', { kind: 'soft', onclick: () => reset() })));
  }
}
setExpired(reset);
P.setRedraw(draw);
addEventListener('hashchange', () => { if (!view) return; P.S.sel.clear(); view.open(false); draw(); scrollTo(0, 0); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && view) view.open(false); });
addEventListener('beforeunload', (e) => { if (P.anyDirty()) e.preventDefault(); });
if (config.apiUrl && token.get()) start(); else loginPage(root, start);
