import { h, icon, tile, button, toast, confirmBox } from './ui.js';
import { call, post, token, config, setExpired } from './api.js';
import { loginPage } from './login.js';
import * as P from './pages.js';
import * as W from './sites.js';
import { contentPage } from './content-page.js';
import { menuPage, setStandard, currentMenu } from './menu.js';

const root = document.getElementById('root');
if (window.top !== window.self) { root.textContent = 'เปิดหน้านี้ในหน้าต่างของตัวเอง'; throw new Error('framed'); }

/* เมนูมาตรฐาน (ผู้ดูแลจัดใหม่ได้ที่หน้าจัดการเมนู): หมวด > รายการ [เส้นทาง, ชื่อ, ไอคอน, สี, คำอธิบาย, ฟังก์ชันหน้า] */
const MENU = [
  ['ภาพรวม', [['overview', 'แดชบอร์ด', 'chart', 'blue', 'สรุปผู้ใช้ เว็บไซต์ และเหตุการณ์ล่าสุด', P.overview]]],
  ['ผู้ใช้และสิทธิ์', [['users', 'ผู้ใช้ทั้งหมด', 'users', 'violet', 'ค้นหา กำหนดเว็บที่ใช้ได้ และจัดการบัญชี', () => P.users(), 'users.view'], ['pending', 'รออนุมัติ', 'clock', 'orange', 'คำขอลงทะเบียนที่ยังไม่ได้ตรวจ', () => P.users('pending'), 'users.view'], ['staff', 'ระดับและสิทธิ์', 'shield', 'pink', 'ระดับผู้ใช้ 6 ระดับ และตารางว่าใครทำอะไรได้', P.staff, 'users.view']]],
  ['เว็บไซต์', [['hub', 'ศูนย์รวมเว็บ', 'grid', 'blue', 'เปิดและจัดการทุกเว็บที่ใช้หลังบ้านนี้ แยกตามหมวด', W.hub, 'sites.view'], ['sites', 'เปิด-ปิดเว็บ', 'globe', 'green', 'เปิด ปิดปรับปรุง และบังคับล็อกอินของแต่ละเว็บ', W.sites, 'sites.view'], ['tabs', 'สิทธิ์รายแท็บ', 'tabs', 'teal', 'ตั้งแต่ละแท็บเป็น สาธารณะ ต้อง log in หรือปิด', W.tabs, 'sites.view'], ['webs', 'ทะเบียนเว็บ', 'db', 'violet', 'เพิ่ม แก้ไข เรียงลำดับ และเอาโค้ดไปติดตั้งในเว็บใหม่', W.webs, 'sites.view'], ['content', 'เนื้อหาเว็บ', 'down', 'indigo', 'ไฟล์ดาวน์โหลด ลิงก์ ข่าว ข้อมูลหน่วยงาน และหมวดหมู่ของแต่ละเว็บ', contentPage, 'sites.view']]],
  ['นำเข้าข้อมูล', [['hc2570Url', 'HC2570', 'heart', 'red'], ['statementUrl', 'ชดเชย Statement', 'money', 'amber'], ['', 'เว็บอื่น', 'folder', 'blue', [['waittimeUrl', 'ระยะเวลารอคอย', 'clock', 'blue'], ['healthStatusUrl', 'สถานะสุขภาพ', 'chart', 'green'], ['popUrl', 'ประชากร HDC', 'users', 'violet'], ['ipucUrl', 'ผู้ป่วยใน UC', 'db', 'teal']]]]],
  ['ประวัติ', [['audit', 'ประวัติการใช้งาน', 'history', 'indigo', 'ใครทำอะไร เมื่อไร', P.audit]]],
  ['ตั้งค่า', [['security', 'ความปลอดภัย', 'lock', 'violet', 'นโยบาย 2 ชั้นและการพักบัญชี', P.security, 'users.view'], ['migrate', 'ย้ายและสำรองข้อมูล', 'move', 'orange', 'เทียบกับระบบเดิม นำเข้า สำรอง และขั้นตอนสลับ', P.migrate, 'system.manage'], ['menu', 'จัดการเมนู', 'menu', 'pink', 'จัดหมวด เมนูย่อย ชื่อ และลำดับของเมนูซ้าย', menuPage, 'menu.manage'], ['account', 'บัญชีของฉัน', 'me', 'blue', 'ข้อมูลบัญชีและรหัสผ่าน', P.account]]]
];
const PAGES = Object.fromEntries(MENU.flatMap(([g, items]) => items.filter((i) => i[5]).map((i) => [i[0], { group: g, name: i[1], ic: i[2], color: i[3], about: i[4], draw: i[5], perm: i[6] }])));
const entry = ([id, name, icon, color, sub, fn]) => (Array.isArray(sub) ? { type: 'folder', name, icon, color, items: usable(sub).map(entry) } : fn ? { type: 'page', page: id, name, icon, color } : { type: 'link', name, icon, color, url: config[id] });
const usable = (items) => items.filter((i) => i[5] || Array.isArray(i[4]) || /^https:\/\//.test(config[i[0]] || ''));
setStandard(MENU.map(([name, items]) => ({ name, items: usable(items).map(entry) })), PAGES);
const closed = new Set(JSON.parse(localStorage.getItem('cms-closed') || '["นำเข้าข้อมูล/เว็บอื่น"]')); // หมวดและกลุ่มที่ผู้ใช้พับไว้
const MODE = { parallel: ['โหมดคู่ขนาน', 'orange', 'flask', 'เว็บจริงยังใช้ระบบเดิม การแก้ที่นี่เป็นการทดลอง'], live: ['ใช้งานจริง', 'green', 'ok', ''], frozen: ['หยุดรับการแก้ไข', 'red', 'pause', 'กำลังย้ายระบบ แก้ไขอะไรไม่ได้ชั่วคราว'] };
let view = null;

const route = () => { const r = location.hash.replace(/^#\//, ''); return PAGES[r] && allowed(PAGES[r].perm) ? r : 'overview'; };
const allowed = (perm) => !perm || P.can(perm);
function shell() {
  const nav = h('nav', { 'aria-label': 'เมนูหลัก' }), content = h('main', { id: 'main', tabindex: '-1' }), head = h('div', { class: 'top-title' }), who = h('div', { class: 'top-side' });
  const side = h('aside', { class: 'side', id: 'side' }, h('a', { class: 'brand', href: '#/overview' }, h('img', { src: 'assets/icon.svg', alt: '' }), h('span', {}, h('b', {}, config.name), h('small', {}, config.tagline))), nav,
    h('button', { type: 'button', class: 'fold', onclick: () => { const on = document.body.classList.toggle('mini-side'); localStorage.setItem('cms-mini', on ? '1' : ''); fold.setAttribute('aria-label', on ? 'ขยายเมนู' : 'ย่อเมนู'); } }, icon('collapse'), h('span', {}, 'ย่อเมนู')));
  const fold = side.querySelector('.fold');
  const menuBtn = h('button', { type: 'button', class: 'iconbtn menu', 'aria-label': 'เปิดเมนู', 'aria-expanded': 'false', 'aria-controls': 'side', onclick: () => open(!document.body.classList.contains('side-open')) }, icon('menu'));
  const open = (on) => { document.body.classList.toggle('side-open', on); menuBtn.setAttribute('aria-expanded', String(on)); if (on) nav.querySelector('a').focus(); };
  root.replaceChildren(h('a', { class: 'skip', href: '#main', onclick: (e) => { e.preventDefault(); content.focus(); } }, 'ข้ามไปเนื้อหา'), side, h('div', { class: 'veil', onclick: () => open(false) }),
    h('div', { class: 'page' }, h('header', { class: 'top' }, menuBtn, head, who), content, h('footer', {}, `พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง · รุ่น ${P.S.data.version}`)));
  document.body.classList.toggle('mini-side', localStorage.getItem('cms-mini') === '1');
  view = { nav, content, head, who, open };
}
function draw() {
  if (!view || !P.S.data) return;
  const d = P.S.data, now = route(), page = PAGES[now], pending = d.users.filter((u) => u.status === 'PENDING').length;
  const here = drawNav(now, pending);
  const [mode, color, mic, about] = MODE[d.mode];
  view.head.replaceChildren(h('small', {}, here.group || page.group), h('strong', {}, here.name || page.name));
  view.who.replaceChildren(h('span', { class: 'chip c-' + color + ' mode', title: about || mode }, icon(mic), mode), h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'โหลดใหม่', title: 'โหลดใหม่', onclick: refresh }, icon('refresh')),
    h('a', { class: 'me', href: '#/account' }, h('span', { class: 'avatar' }, d.me.first.charAt(0)), h('span', {}, d.me.first)), h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'ออกจากระบบ', title: 'ออกจากระบบ', onclick: logout }, icon('out')));
  document.title = (here.name || page.name) + ' · ' + config.name;
  view.content.replaceChildren(h('div', { class: 'head' }, tile(page.ic, page.color), h('div', {}, h('h1', {}, here.name || page.name), h('p', {}, page.about))), about ? h('p', { class: 'alert' }, icon(mic), h('span', {}, h('b', {}, mode + ' '), about)) : '', h('div', { class: 'content' }, page.draw()));
}
/** วาดเมนูซ้าย คืนชื่อหมวดและชื่อเมนูของหน้าปัจจุบัน */
function drawNav(now, pending) {
  let here = {};
  const sees = (m) => !m.hidden && (m.type === 'link' || (m.type === 'page' ? !!PAGES[m.page] && allowed(PAGES[m.page].perm) : m.items.some(sees)));
  const isHere = (m) => m.page === now || (m.items || []).some((x) => sees(x) && isHere(x));
  const fold = (key) => { if (closed.has(key)) closed.delete(key); else closed.add(key); localStorage.setItem('cms-closed', JSON.stringify([...closed])); draw(); };
  const item = (m, group) => {
    if (m.type === 'folder') {
      const key = group + '/' + m.name, open = isHere(m) || !closed.has(key);
      return h('div', { class: 'nav-folder' }, h('button', { type: 'button', class: 'nav-item', 'aria-expanded': String(open), title: m.name, onclick: () => fold(key) }, tile(m.icon, m.color), h('span', {}, m.name), h('i', { class: 'arrow' }, icon('chevron'))), open && h('div', { class: 'nav-sub' }, m.items.filter(sees).map((x) => item(x, group))));
    }
    if (m.type === 'link') return h('a', { class: 'nav-item', href: m.url, target: '_blank', rel: 'noopener', title: m.name + ' (เปิดหน้าต่างใหม่)' }, tile(m.icon, m.color), h('span', {}, m.name), h('i', { class: 'ext' }, icon('link')));
    if (m.page === now) here = { group, name: m.name };
    return h('a', { class: 'nav-item', href: '#/' + m.page, title: m.name, 'aria-current': m.page === now ? 'page' : null }, tile(m.icon, m.color), h('span', {}, m.name), m.page === 'pending' && pending > 0 && h('b', { class: 'count' }, String(pending)));
  };
  const top = view.nav.scrollTop;
  view.nav.replaceChildren(...currentMenu().filter((g) => !g.hidden && g.items.some(sees)).map((g) => {
    const open = g.items.some((m) => sees(m) && isHere(m)) || !closed.has(g.name);
    return h('div', { class: 'nav-group' + (open ? '' : ' shut') }, h('h2', {}, h('button', { type: 'button', 'aria-expanded': String(open), onclick: () => fold(g.name) }, h('span', {}, g.name), h('i', { class: 'arrow' }, icon('chevron')))), open && g.items.filter(sees).map((m) => item(m, g.name)));
  }));
  view.nav.scrollTop = top;
  return here;
}
async function load() {
  P.S.data = await call('admin.boot');
  if (!view) shell();
  draw();
}
async function refresh(e) {
  if (W.anyDirty() && !await confirmBox({ title: 'โหลดใหม่', text: 'การแก้ไขเว็บที่ยังไม่บันทึกจะหายไป', yes: 'โหลดใหม่', danger: true })) return;
  const b = e.currentTarget || e.target.closest('button'); b && b.classList.add('spin');
  try { P.S.draft = {}; P.S.menuDraft = null; await load(); toast('โหลดข้อมูลล่าสุดแล้ว'); } catch (err) { toast(err.message, true); } finally { b && b.classList.remove('spin'); }
}
async function logout() {
  if (W.anyDirty() && !await confirmBox({ title: 'ออกจากระบบ', text: 'การแก้ไขเว็บที่ยังไม่บันทึกจะหายไป', yes: 'ออกจากระบบ', danger: true })) return;
  const t = token.get(); reset();
  try { await post({ action: 'logout', session: t }); } catch (e) { toast('ออกจากระบบในเครื่องนี้แล้ว แต่แจ้งเซิร์ฟเวอร์ไม่สำเร็จ', true); }
}
function reset(message, link) {
  token.set(''); view = null; Object.assign(P.S, { data: null, draft: {}, menuDraft: null, report: null, siteQ: '', siteCat: '', siteFilter: 'all', q: '', site: '', filter: 'all', level: 'all', auditQ: '' }); P.S.sel.clear(); P.S.siteSel.clear();
  document.querySelectorAll('dialog').forEach((d) => d.remove());
  document.body.classList.remove('side-open'); loginPage(root, start, message, link);
}
async function start() {
  root.replaceChildren(h('p', { class: 'boot' }, 'กำลังโหลดข้อมูล…'));
  try { await load(); } catch (e) {
    if (e.reply && e.reply.auth === false) return;
    root.replaceChildren(h('div', { class: 'boot' }, h('p', {}, e.message), button('ลองใหม่', { kind: 'primary', ic: 'refresh', onclick: start }), button('ออกจากระบบ', { kind: 'soft', onclick: () => reset() })));
  }
}
/* ลิงก์ตั้งรหัสใหม่จากอีเมล (#reset=) อ่านแล้วลบออกจากแถบที่อยู่ทันที */
function resetLink() {
  const m = /^#reset=([A-Za-z0-9]+)$/.exec(location.hash);
  if (m) history.replaceState(null, '', location.pathname + location.search);
  return m ? m[1] : '';
}
setExpired(reset);
P.setRedraw(draw);
addEventListener('hashchange', () => { const link = resetLink(); if (link) return reset('', link); if (!view) return; P.S.sel.clear(); P.S.siteSel.clear(); view.open(false); draw(); scrollTo(0, 0); });
addEventListener('keydown', (e) => { if (e.key === 'Escape' && view) view.open(false); });
addEventListener('beforeunload', (e) => { if (W.anyDirty()) e.preventDefault(); });
const link = resetLink();
if (link) reset('', link); else if (config.apiUrl && token.get()) start(); else loginPage(root, start);
