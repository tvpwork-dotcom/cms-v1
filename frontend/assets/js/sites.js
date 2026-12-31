import { h, icon, tile, button, toast, confirmBox, thai, segment, toggle, lookPicker, grip, sortable } from './ui.js';
import { config } from './api.js';
import { S, can, act, card, chip, empty, form, tabsBar, redraw, siteOf, siteName, siteLook, liveSites, byCategory, allCats, siteOptions } from './pages.js';

/* ---------- เว็บไซต์ ---------- */
const FIELDS = ['open', 'message', 'login_required', 'hidden_tabs', 'login_tabs'];
const pickState = (st) => Object.fromEntries(FIELDS.map((k) => [k, Array.isArray(st[k]) ? [...st[k]].sort() : st[k]]));
const draftOf = (id) => S.draft[id] || pickState(S.data.statuses[id]);
const isDirty = (id) => !!S.draft[id] && JSON.stringify(S.draft[id]) !== JSON.stringify(pickState(S.data.statuses[id]));
export const anyDirty = () => !!S.data && (!!S.menuDraft || Object.keys(S.draft).some((id) => S.data.statuses[id] && isDirty(id)));
const setDraft = (id, x) => { S.draft[id] = { ...draftOf(id), ...x }; };
const level = (st, id) => (st.hidden_tabs.includes(id) ? 'off' : st.login_tabs.includes(id) ? 'login' : 'public');
function changes(id) {
  const a = pickState(S.data.statuses[id]), b = draftOf(id), s = S.data.sites.find((x) => x.id === id), out = [], word = { off: 'ปิด', login: 'ต้อง log in', public: 'สาธารณะ' };
  if (a.open !== b.open) out.push(b.open ? 'เปิดเว็บไซต์' : 'ปิดปรับปรุงทั้งเว็บ');
  if (a.message !== b.message) out.push('แก้ข้อความแจ้งผู้ใช้');
  if (a.login_required !== b.login_required) out.push(b.login_required ? 'บังคับล็อกอินทั้งเว็บ' : 'เลิกบังคับล็อกอินทั้งเว็บ');
  s.tabs.forEach(([t, name]) => { if (level(a, t) !== level(b, t)) out.push(`${name}: ${word[level(a, t)]} เป็น ${word[level(b, t)]}`); });
  return out;
}
async function saveSite(id, after) {
  const lines = changes(id), b = draftOf(id), test = S.data.mode !== 'live';
  const opens = S.data.statuses[id].login_required && !b.login_required;
  if (!await confirmBox({ title: `บันทึก ${siteName(id)}`, text: (test ? 'โหมดคู่ขนาน: บันทึกลงไฟล์ทดลอง เว็บจริงไม่เปลี่ยน' : 'เว็บจริงจะเปลี่ยนภายในประมาณ 1-2 นาที') + (opens ? ' แท็บที่ตั้งเป็นสาธารณะจะเปิดให้ทุกคนดูโดยไม่ต้องล็อกอิน' : ''), lines, yes: 'บันทึก', danger: !b.open && S.data.statuses[id].open, ic: 'save' })) return;
  const known = new Set(S.data.sites.find((s) => s.id === id).tabs.map((t) => t[0]));
  const r = await act('admin.site.save', { site: id, sha: S.data.statuses[id].sha, state: { ...b, hidden_tabs: b.hidden_tabs.filter((t) => known.has(t)), login_tabs: b.login_tabs.filter((t) => known.has(t)) } }, test ? 'บันทึกลงไฟล์ทดลองแล้ว' : 'บันทึกแล้ว เว็บจะเปลี่ยนใน 1-2 นาที');
  if (r) { S.data.statuses[id] = r.status; delete S.draft[id]; after(); }
}
function saveBar(id, after = redraw) {
  const bar = h('div', { class: 'savebar' });
  const paint = () => { const n = changes(id).length; bar.classList.toggle('dirty', n > 0); bar.replaceChildren(h('span', {}, icon(n ? 'warn' : 'ok'), n ? `ยังไม่บันทึก ${n} รายการ` : 'ไม่มีการเปลี่ยนแปลง'), button('ยกเลิกที่แก้', { kind: 'soft', ic: 'undo', disabled: !n, onclick: () => { delete S.draft[id]; after(); } }), button('บันทึก', { kind: 'primary', ic: 'save', disabled: !n, onclick: () => saveSite(id, after) })); };
  paint();
  return { node: bar, paint };
}
const statusProblem = () => (S.data.status_error ? h('section', { class: 'card b-orange' }, empty('warn', S.data.status_error), h('p', { class: 'note' }, 'ตรวจ GITHUB_TOKEN ใน Script Properties แล้วกดโหลดใหม่')) : null);
/** การ์ดตั้งค่าหนึ่งเว็บ after = วาดใหม่หลังบันทึก */
function siteCard(s, after = redraw) {
  const real = S.data.statuses[s.id], [ic, color] = siteLook(s);
  const head = h('h2', {}, tile(ic, color), h('span', {}, s.name, h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.url.replace(/^https:\/\/|\/$/g, ''))), siteChips(s, real));
  if (s.locked) return h('section', { class: 'card b-gray locked' }, head, h('p', { class: 'note' }, 'เว็บนี้ระงับการใช้งานอยู่ แก้จากหลังบ้านนี้ไม่ได้'));
  if (!real) return h('section', { class: 'card b-gray' }, head, empty('link', 'ลิงก์อย่างเดียว ยังไม่ต่อกับระบบเปิด-ปิด'), h('p', { class: 'note' }, 'ติดตั้งโค้ดของเว็บนี้ก่อน (ปุ่ม "โค้ดติดตั้ง" ในหน้าทะเบียนเว็บ) แล้วกดปุ่มด้านล่าง'), can('webs.manage') && button('เริ่มใช้เปิด-ปิด', { kind: 'primary', ic: 'plus', onclick: async () => { if (await act('admin.webs.init', { ids: [s.id] }, 'พร้อมตั้งเปิด-ปิดแล้ว')) after(); } }));
  const st = draftOf(s.id), edit = can('sites.manage'), bar = saveBar(s.id, after);
  const change = (x) => { setDraft(s.id, x); msg.hidden = draftOf(s.id).open; bar.paint(); };
  const msg = h('label', { class: 'field', hidden: st.open }, h('span', {}, 'ข้อความแจ้งผู้ใช้ขณะปิด (ไม่บังคับ)'), h('textarea', { rows: '2', maxlength: '300', disabled: !edit, oninput: (e) => change({ message: e.target.value }) }, st.message));
  return h('section', { class: 'card b-' + color }, head, real.sandbox && chip('กำลังแสดงไฟล์ทดลอง', 'orange', 'flask'),
    h('div', { class: 'setting' }, h('div', {}, h('b', {}, 'เปิดเว็บไซต์'), h('small', {}, 'ปิดแล้วผู้ใช้จะเห็นหน้าปิดปรับปรุง')), toggle('เปิดเว็บไซต์ ' + s.name, st.open, (v) => change({ open: v }), !edit)), msg,
    h('div', { class: 'setting' }, h('div', {}, h('b', {}, 'บังคับล็อกอินทั้งเว็บ'), h('small', {}, 'มีผลเหนือค่ารายแท็บ')), toggle('บังคับล็อกอิน ' + s.name, st.login_required, (v) => change({ login_required: v }), !edit)),
    h('div', { class: 'setting' }, h('div', { class: 'grow' }, h('b', {}, 'สิทธิ์รายแท็บ'), levelBar(s, st)), h('a', { class: 'btn soft', href: '#/tabs', onclick: () => { S.tabSite = s.id; } }, h('span', {}, 'ตั้งค่า'))),
    h('div', { class: 'row wrap site-foot' }, h('small', {}, icon('history'), ' เปลี่ยนล่าสุด ' + thai(real.updated_at)), can('sites.enter') && button('เข้าดูในฐานะผู้ดูแล', { kind: 'ghost', ic: 'eye', onclick: () => enter(s) })), edit && bar.node);
}
function drawerOf(title, draw) {
  const d = h('dialog', { class: 'drawer', 'aria-label': title }), inner = h('div', { class: 'body' });
  const paint = () => inner.replaceChildren(...[draw(() => { redraw(); paint(); })].flat());
  d.append(h('header', {}, h('h2', {}, title), h('button', { type: 'button', class: 'close', 'aria-label': 'ปิด', onclick: () => d.close() }, icon('x'))), inner);
  d.addEventListener('close', () => { d.remove(); redraw(); });
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  paint(); document.body.append(d); d.showModal();
}
const SITE_FILTER = {
  all: ['ทั้งหมด', () => true], open: ['เปิดอยู่', (s, st) => st && st.open], closed: ['ปิดปรับปรุง', (s, st) => st && !st.open],
  login: ['บังคับล็อกอิน', (s, st) => st && st.login_required], free: ['สาธารณะ', (s, st) => st && !st.login_required], none: ['ลิงก์อย่างเดียว', (s, st) => !st]
};
const match = (s) => { const q = S.siteQ.trim().toLowerCase(); return (!S.siteCat || s.category === S.siteCat) && (!q || [s.name, s.id, s.url, s.category].join(' ').toLowerCase().includes(q)); };
/** ช่องค้นหาและหมวด ใช้ร่วมกันสองหน้า */
function siteFilters(draw, ...more) {
  return h('div', { class: 'filters' }, h('label', { class: 'search' }, icon('search'), h('input', { type: 'search', placeholder: 'ค้นหาชื่อ รหัส หรือ URL', 'aria-label': 'ค้นหาเว็บ', value: S.siteQ, oninput: (e) => { S.siteQ = e.target.value; S.siteMax = 30; draw(); } })),
    h('select', { 'aria-label': 'กรองตามหมวด', onchange: (e) => { S.siteCat = e.target.value; S.siteMax = 30; draw(); } }, h('option', { value: '' }, 'ทุกหมวด'), byCategory(S.data.sites).map(([c, l]) => h('option', { value: c, selected: c === S.siteCat }, `${c} (${l.length})`))), more);
}
/* หมวด: ไอคอนและสีหัวหมวด ใช้ของเว็บแรกในหมวดเมื่อไม่รู้จัก */
const CATS = { 'ตรวจสุขภาพ': ['heart', 'pink'], 'การเงินและชดเชย': ['money', 'orange'], 'บริการโรงพยาบาล': ['hospital', 'teal'], 'สุขภาพประชาชน': ['users', 'violet'], 'ส่งเสริมป้องกัน (PPF)': ['shield', 'green'] };
const catLook = (name) => { const c = allCats().find((x) => x.name === name) || {}, first = S.data.sites.find((s) => s.category === name); return c.icon ? [c.icon, c.color] : CATS[name] || (first ? siteLook(first) : ['folder', 'blue']); };
const catHead = (name, list) => h('h2', { class: 'cat-head' }, tile(...catLook(name)), h('span', {}, name), h('b', {}, `${list.length} เว็บ`));
/** แถบสัดส่วนแท็บ สาธารณะ ต้อง log in ปิด */
const LEVEL_BAR = [['public', 'สาธารณะ', 'green'], ['login', 'ต้อง log in', 'blue'], ['off', 'ปิด', 'orange']];
function levelBar(s, st, legend = true) {
  if (!s.tabs.length) return h('p', { class: 'note level-none' }, 'ยังไม่มีรายการแท็บ');
  const n = count(s, st), text = LEVEL_BAR.map(([k, t]) => `${t} ${n[k]}`).join(' · ');
  return h('div', { class: 'levels-bar' }, h('span', { class: 'stack', role: 'img', 'aria-label': 'แท็บ: ' + text }, LEVEL_BAR.filter(([k]) => n[k]).map(([k, , c]) => h('i', { class: 't-' + c, style: { flex: String(n[k]) } }))),
    legend && h('span', { class: 'legend' }, LEVEL_BAR.map(([k, t, c]) => h('small', { class: 'l-' + c }, `${t} ${n[k]}`))));
}
/* หลังบ้านนำเข้าข้อมูลของแต่ละเว็บ */
const DATA_URL = { province: 'hc2570Url', v2: 'hc2570Url', statement: 'statementUrl', waittime: 'waittimeUrl', 'health-status': 'healthStatusUrl', 'person-hdc': 'popUrl', ipuc: 'ipucUrl' };
const out = (href, text, ic, kind = 'soft') => h('a', { class: 'btn ' + kind, href, target: '_blank', rel: 'noopener' }, icon(ic), h('span', {}, text));
/** ศูนย์รวมเว็บ: เปิดทุกเว็บที่ใช้หลังบ้านนี้ แยกตามหมวด */
export function hub() {
  const box = h('div'), stat = (s) => S.data.statuses[s.id];
  const tileCard = (s) => {
    const st = stat(s), data = config[DATA_URL[s.id]], [ic, color] = siteLook(s);
    return h('article', { class: 'app' }, h('a', { class: 'app-cover t-' + color, href: s.url, target: '_blank', rel: 'noopener', 'aria-label': `เปิดเว็บ ${s.name}` }, icon(ic), h('span', { class: 'app-go' }, 'เปิดเว็บ ', icon('link'))),
      h('div', { class: 'app-body' }, h('h3', {}, s.name), h('small', {}, s.url.replace(/^https:\/\/|\/$/g, '')), siteChips(s, st), st && !s.locked && levelBar(s, pickState(st)),
        !s.locked && h('div', { class: 'row wrap app-tools' }, st && button('เปิด-ปิด', { kind: 'soft', ic: 'gear', onclick: () => siteDrawer(s.id) }), s.tabs.length > 0 && st && h('a', { class: 'btn soft', href: '#/tabs', onclick: () => { S.tabSite = s.id; } }, icon('tabs'), h('span', {}, 'แท็บ')),
          can('sites.enter') && st && button('ดูแบบผู้ดูแล', { kind: 'soft', ic: 'eye', onclick: () => enter(s) }), /^https:/.test(data || '') && out(data, 'หลังบ้านข้อมูล', 'db'))));
  };
  const draw = () => { const list = liveSites().filter(match); box.replaceChildren(...(list.length ? byCategory(list).map(([c, l]) => h('section', { class: 'cat' }, catHead(c, l), h('div', { class: 'apps' }, l.map(tileCard)))) : [empty('search', 'ไม่พบเว็บตามเงื่อนไขนี้')])); };
  draw();
  return [h('section', { class: 'card flat slim' }, siteFilters(draw, can('webs.manage') && h('a', { class: 'btn primary', href: '#/webs', onclick: () => { S.webTab = 'live'; } }, icon('gear'), h('span', {}, 'เพิ่ม แก้ไข หรือลบลิงก์')), can('webs.manage') && h('a', { class: 'btn soft', href: '#/webs', onclick: () => { S.webTab = 'cats'; } }, icon('folder'), h('span', {}, 'จัดการหมวด')))), S.data.status_error ? h('p', { class: 'alert' }, icon('warn'), h('span', {}, S.data.status_error)) : '', box];
}
/** แถวปุ่มเปิดเว็บด่วนบนแดชบอร์ด */
export const launcher = () => h('nav', { class: 'launch', 'aria-label': 'เปิดเว็บไซต์' }, liveSites().slice(0, 24).map((s) => h('a', { href: s.url, target: '_blank', rel: 'noopener', title: s.name }, tile(...siteLook(s)), h('span', {}, s.name))), h('a', { href: '#/hub' }, tile('grid', 'indigo'), h('span', {}, 'ดูทั้งหมด')));
const viewMode = () => localStorage.getItem('cms-view') || (liveSites().length > 24 ? 'table' : 'card');
export function sites() {
  const bad = statusProblem(); if (bad) return bad;
  const out = h('div'), bulk = h('div', { class: 'bulk', hidden: true }), edit = can('sites.manage'), all = liveSites(), stat = (s) => S.data.statuses[s.id];
  if (!SITE_FILTER[S.siteFilter][1]) S.siteFilter = 'all';
  function draw() {
    const list = all.filter((s) => match(s) && SITE_FILTER[S.siteFilter][1](s, stat(s))), page = list.slice(0, S.siteMax), free = list.filter((s) => !s.locked && stat(s)), ids = new Set(free.map((s) => s.id));
    [...S.siteSel].forEach((k) => { if (!ids.has(k)) S.siteSel.delete(k); }); // ไม่สั่งเว็บที่ถูกกรองออก
    const box = (s) => h('input', { type: 'checkbox', 'aria-label': 'เลือก ' + s.name, checked: S.siteSel.has(s.id), disabled: s.locked || !stat(s), onchange: (e) => { S.siteSel[e.target.checked ? 'add' : 'delete'](s.id); draw(); } });
    const allBox = h('input', { type: 'checkbox', 'aria-label': `เลือกทั้งหมด ${free.length} เว็บ`, checked: free.length > 0 && S.siteSel.size === free.length, onchange: (e) => { S.siteSel = new Set(e.target.checked ? free.map((s) => s.id) : []); draw(); } });
    allBox.indeterminate = S.siteSel.size > 0 && S.siteSel.size < free.length;
    const table = () => h('section', { class: 'card flat' }, h('div', { class: 'table' }, h('table', {}, h('thead', {}, h('tr', {}, edit && h('th', { class: 'pick' }, allBox), ['เว็บไซต์', 'หมวด', 'สถานะ', 'แท็บ', 'เปลี่ยนล่าสุด', ''].map((x) => h('th', {}, x)))),
      h('tbody', {}, page.map((s) => { const st = stat(s), n = st && count(s, pickState(st)); return h('tr', { class: S.siteSel.has(s.id) ? 'on' : '' }, edit && h('td', { class: 'pick' }, box(s)),
        h('td', { class: 'who' }, tile(...siteLook(s)), h('div', {}, h('button', { type: 'button', class: 'name', onclick: () => siteDrawer(s.id) }, s.name), h('small', {}, s.url.replace(/^https:\/\/|\/$/g, '')))),
        h('td', { 'data-l': 'หมวด' }, s.category), h('td', { 'data-l': 'สถานะ' }, siteChips(s, st), isDirty(s.id) && chip('แก้ค้างอยู่', 'orange')),
        h('td', { 'data-l': 'แท็บ' }, n ? h('span', { class: 'chips' }, chip(n.public, 'green'), chip(n.login, 'blue'), chip(n.off, 'orange')) : 'N/A'), h('td', { 'data-l': 'เปลี่ยนล่าสุด' }, thai(st && st.updated_at)), h('td', { class: 'end' }, button('จัดการ', { kind: 'soft', onclick: () => siteDrawer(s.id) }))); })))), h('p', { class: 'note' }, 'ตัวเลขแท็บ: เขียว สาธารณะ, น้ำเงิน ต้อง log in, ส้ม ปิด'));
    out.replaceChildren(!list.length ? empty('search', 'ไม่พบเว็บตามเงื่อนไขนี้') : viewMode() === 'table' ? table() : h('div', {}, byCategory(page).map(([c, l]) => h('section', { class: 'cat' }, catHead(c, l), h('div', { class: 'site-cards' }, l.map((s) => siteCard(s)))))),
      list.length > page.length ? h('div', { class: 'row more-row' }, button(`แสดงเพิ่ม (เหลือ ${list.length - page.length})`, { kind: 'soft', ic: 'chevron', onclick: () => { S.siteMax += 30; draw(); } })) : '');
    bulk.hidden = !S.siteSel.size;
    bulk.replaceChildren(h('b', {}, `เลือก ${S.siteSel.size} เว็บ`), button('เปิดเว็บ', { kind: 'good', ic: 'play', onclick: () => bulkDo('open') }), button('ปิดปรับปรุง', { kind: 'soft red', ic: 'pause', onclick: () => bulkDo('close') }),
      button('บังคับล็อกอิน', { kind: 'soft', ic: 'lock', onclick: () => bulkDo('login_on') }), button('เลิกบังคับล็อกอิน', { kind: 'soft', ic: 'unlock', onclick: () => bulkDo('login_off') }), button('ยกเลิกการเลือก', { kind: 'ghost', onclick: () => { S.siteSel.clear(); draw(); } }));
  }
  draw();
  return [tabsBar('กรองสถานะเว็บ', Object.keys(SITE_FILTER).map((k) => [k, SITE_FILTER[k][0], all.filter((s) => !(k === 'none' && s.locked) && SITE_FILTER[k][1](s, stat(s))).length]), S.siteFilter, (k) => { S.siteFilter = k; S.siteMax = 30; redraw(); }),
    h('section', { class: 'card flat slim' }, siteFilters(draw, segment('view', 'รูปแบบ', [['card', 'การ์ด'], ['table', 'ตาราง']], viewMode(), (v) => { localStorage.setItem('cms-view', v); redraw(); }), can('webs.manage') && h('a', { class: 'btn primary', href: '#/webs' }, icon('plus'), h('span', {}, 'เพิ่มเว็บ')))), bulk, out];
}
const siteDrawer = (id) => drawerOf(siteName(id), (after) => siteCard(siteOf(id), after));
const BULK = { open: ['เปิดเว็บ', 'เปิดเว็บแล้ว'], close: ['ปิดปรับปรุง', 'ปิดปรับปรุงแล้ว'], login_on: ['บังคับล็อกอิน', 'บังคับล็อกอินแล้ว'], login_off: ['เลิกบังคับล็อกอิน', 'เลิกบังคับล็อกอินแล้ว'] };
async function bulkDo(what) {
  const list = [...S.siteSel], busy = list.filter(isDirty), msg = h('textarea', { rows: '2', maxlength: '300' });
  if (busy.length) return toast(`บันทึกหรือยกเลิกที่แก้ค้างอยู่ก่อน: ${busy.map(siteName).join(', ')}`, true);
  const text = S.data.mode !== 'live' ? 'โหมดคู่ขนาน: บันทึกลงไฟล์ทดลอง เว็บจริงไม่เปลี่ยน' : 'เว็บจริงจะเปลี่ยนภายในประมาณ 1-2 นาที';
  form(`${BULK[what][0]} ${list.length} เว็บ`, what === 'close' ? 'warn' : 'globe', what === 'close' ? 'red' : 'blue', h('div', {}, h('p', {}, text + (what === 'login_off' ? ' แท็บที่ตั้งเป็นสาธารณะจะเปิดให้ทุกคนดูโดยไม่ต้องล็อกอิน' : '')), h('ul', { class: 'lines' }, list.map((k) => h('li', {}, siteName(k)))),
    what === 'close' && h('label', { class: 'field' }, h('span', {}, 'ข้อความแจ้งผู้ใช้ (ว่าง = ใช้ข้อความเดิมของแต่ละเว็บ)'), msg)), BULK[what][0], async () => {
    const r = await act('admin.sites.bulk', { do: what, message: msg.value, items: list.map((k) => ({ site: k, sha: S.data.statuses[k].sha })) });
    if (!r) return false;
    toast(`${BULK[what][1]} ${r.changed} เว็บ` + (r.changed < list.length ? ` อีก ${list.length - r.changed} เว็บเป็นค่านี้อยู่แล้ว` : '')); S.siteSel.clear(); redraw(); return true;
  });
}
const count = (s, st) => { const n = { public: 0, login: 0, off: 0 }; s.tabs.forEach(([t]) => { n[level(st, t)]++; }); return n; };
export function siteChips(s, st) {
  if (s.locked) return chip('ระงับชั่วคราว', 'gray');
  if (!st) return chip('ลิงก์อย่างเดียว', 'gray');
  return h('span', { class: 'chips' }, st.open ? chip('เปิดอยู่', 'green') : chip('ปิดปรับปรุง', 'orange'), st.login_required ? chip('ต้องล็อกอิน', 'blue') : chip('สาธารณะ', 'teal'));
}
async function enter(s) {
  const r = await act('admin.enter', { site: s.id });
  if (!r) return;
  const d = h('dialog', { class: 'box', 'aria-label': 'เข้าดูเว็บ' }, tile('eye', 'blue'), h('h2', {}, s.name), h('p', {}, 'ลิงก์นี้ใช้ได้ครั้งเดียวภายใน 2 นาที ห้ามส่งต่อ'), h('div', { class: 'row end' }, button('ปิด', { kind: 'soft', onclick: () => d.close() }), h('a', { class: 'btn primary', href: r.url, target: '_blank', rel: 'noopener', onclick: () => d.close() }, h('span', {}, 'เปิดเว็บ'))));
  d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal();
}
/* หมวดของหน้าจังหวัด ตรงกับเมนูบนหน้าเว็บ */
const PROVINCE = [['ภาพรวมจังหวัด', ['exec', 'agex', 'agetype']], ['ภาพรวมเขต1', ['rexec']], ['Monitor ผลการดำเนินงาน', ['monitor', 'rmonitor']], ['แนวโน้มและช่วงอายุ', ['trend', 'age']], ['พื้นที่และหน่วยบริการ', ['district', 'facility', 'ranking', 'type']], ['วิเคราะห์เชิงลึก', ['gender', 'status', 'cross']], ['รายงานและข้อมูล', ['onepage', 'data', 'quality', 'exec2', 'region']], ['ลิงก์ภายนอก', ['population']]];
function groups(s) {
  const by = Object.fromEntries(s.tabs), used = new Set(), out = [];
  const add = (name, ids) => { ids = ids.filter((i) => by[i] && !used.has(i)); ids.forEach((i) => used.add(i)); if (ids.length) out.push([name, ids]); };
  if (s.id === 'province') PROVINCE.forEach(([n, ids]) => add(n, ids));
  else s.tabs.forEach(([id, name]) => { const subs = s.tabs.filter((t) => t[0].startsWith(id + '/')).map((t) => t[0]); if (subs.length) add(name, [id, ...subs]); });
  add(out.length ? 'เมนูอื่น' : 'แท็บของเว็บ', s.tabs.map((t) => t[0]));
  return { by, out };
}
const LEVELS = [['public', 'สาธารณะ', 'green'], ['login', 'ต้อง log in', 'blue'], ['off', 'ปิด', 'orange']], HUES = ['blue', 'teal', 'violet', 'pink', 'orange', 'green', 'red', 'indigo'];
export function tabs() {
  const bad = statusProblem(); if (bad) return bad;
  const list = liveSites().filter((s) => !s.locked && S.data.statuses[s.id]);
  if (!list.length) return empty('warn', 'ไม่พบไฟล์สถานะ');
  const s = list.find((x) => x.id === S.tabSite) || list[0], edit = can('sites.manage'), real = pickState(S.data.statuses[s.id]), { by, out } = groups(s), bar = saveBar(s.id), rows = [];
  const set = (ids, v) => {
    const st = draftOf(s.id), drop = (l) => l.filter((t) => !ids.includes(t));
    setDraft(s.id, { hidden_tabs: (v === 'off' ? [...drop(st.hidden_tabs), ...ids] : drop(st.hidden_tabs)).sort(), login_tabs: (v === 'login' ? [...drop(st.login_tabs), ...ids] : drop(st.login_tabs)).sort() });
    paint();
  };
  const bulk = (label, ids) => edit && h('div', { class: 'bulkset' }, h('small', {}, label), LEVELS.map(([v, t, c]) => h('button', { type: 'button', class: 'dotbtn c-' + c, onclick: () => set(ids, v) }, t)));
  function paint() {
    const st = draftOf(s.id);
    rows.forEach(({ id, row, note }) => {
      const v = level(st, id), parent = id.includes('/') ? level(st, id.split('/')[0]) : 'public';
      row.querySelectorAll('input').forEach((i) => { i.checked = i.value === v; });
      row.classList.toggle('changed', v !== level(real, id));
      note.textContent = parent === 'off' && v !== 'off' ? 'ปิดตามเมนูหลัก' : parent === 'login' && v === 'public' ? 'ต้อง log in ตามเมนูหลัก' : '';
    });
    bar.paint();
  }
  const pick = (k) => { S.tabSite = k; redraw(); };
  const node = h('div', {}, list.length > 12 ? h('section', { class: 'card flat slim' }, h('div', { class: 'filters' }, h('label', { class: 'pick-site' }, tile(...siteLook(s)), h('select', { 'aria-label': 'เลือกเว็บ', onchange: (e) => pick(e.target.value) }, siteOptions(list, s.id))), button('เว็บก่อนหน้า', { kind: 'soft', disabled: s === list[0], onclick: () => pick(list[list.indexOf(s) - 1].id) }), button('เว็บถัดไป', { kind: 'soft', disabled: s === list[list.length - 1], onclick: () => pick(list[list.indexOf(s) + 1].id) }))) : h('div', { class: 'site-tabs', role: 'tablist', 'aria-label': 'เลือกเว็บ' }, list.map((x) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(x === s), onclick: () => pick(x.id) }, tile(...siteLook(x)), h('span', {}, h('b', {}, x.name), h('small', {}, isDirty(x.id) ? 'แก้ค้างอยู่ ยังไม่บันทึก' : x.category)), levelBar(x, draftOf(x.id))))),
    !s.tabs.length && h('section', { class: 'card flat' }, empty('tabs', 'เว็บนี้ยังไม่มีรายการแท็บ เพิ่มได้ที่หน้า "ทะเบียนเว็บ"')),
    draftOf(s.id).login_required && h('p', { class: 'alert' }, icon('info'), h('span', {}, 'เว็บนี้บังคับล็อกอินทั้งเว็บอยู่ ทุกแท็บจึงต้อง log in ถ้าต้องการให้บางแท็บเป็นสาธารณะ ให้ปิดการบังคับที่หน้า "เปิด-ปิดเว็บ" ก่อน')),
    !draftOf(s.id).open && h('p', { class: 'alert' }, icon('info'), h('span', {}, 'เว็บนี้ปิดปรับปรุงอยู่ ค่าแท็บจะมีผลเมื่อเปิดเว็บ')),
    s.tabs.length > 0 && h('div', { class: 'toolbar' }, bulk('ตั้งทุกแท็บ', s.tabs.map((t) => t[0]))),
    h('div', { class: 'groups' }, out.map(([name, ids], i) => h('section', { class: 'card group b-' + HUES[i % HUES.length] }, h('header', {}, h('h2', {}, tile('tabs', HUES[i % HUES.length]), name), ids.length > 1 && bulk('ทั้งหมวด', ids)),
      ids.map((id) => { const note = h('small'), sub = id.includes('/'), row = h('div', { class: 'tabrow' + (sub ? ' sub' : '') }, h('div', {}, h('span', {}, sub ? by[id].split(' › ').pop() : by[id]), note), segment(s.id + ':' + id, by[id], LEVELS, '', (v) => set([id], v), !edit)); rows.push({ id, row, note }); return row; })))),
    edit && bar.node, h('p', { class: 'note' }, 'เป็นการกั้นที่หน้าจอ ไฟล์ข้อมูลสรุปที่เผยแพร่แล้วยังเปิดอ่านได้'));
  paint();
  return node;
}


/* ---------- ทะเบียนเว็บ ---------- */
export function webs() {
  if (S.webTab === 'cats') return [websTabs(), catsPage()];
  const out = h('div'), edit = can('webs.manage'), archived = S.webTab === 'box';
  const users = (id) => S.data.users.filter((u) => u.status === 'ACTIVE' && u.sites.includes(id)).length;
  function draw() {
    const list = S.data.sites.filter((s) => s.archived === archived && match(s));
    const rows = h('div', { class: 'webs', 'data-drop': 'webs' }, list.map((s) => h('div', { class: 'web', 'data-id': s.id }, edit && !archived && grip(s.name), tile(...siteLook(s)),
      h('div', { class: 'grow' }, h('b', {}, s.name), h('small', {}, `${s.id} · ${s.url.replace(/^https:\/\/|\/$/g, '')}`)), h('span', { class: 'chips' }, chip(s.category, 'violet'), chip(`${s.tabs.length} แท็บ`, 'teal'), can('users.view') && !archived && chip(`${users(s.id)} คน`, 'blue'), s.locked && chip('ระงับชั่วคราว', 'gray')),
      edit && !s.locked && h('span', { class: 'row wrap' }, archived
        ? [(!s.base || me()) && button('นำกลับมาใช้', { kind: 'soft', ic: 'undo', onclick: () => webState(s, 'restore') }), !s.base && button('ลบ', { kind: 'soft red', ic: 'trash', onclick: () => webState(s, 'delete') })]
        : [button('แก้ไข', { kind: 'soft', ic: 'pen', onclick: () => webForm(s) }), !s.base && button('โค้ดติดตั้ง', { kind: 'soft', ic: 'code', onclick: () => install(s) }), (!s.base || me()) && button('เก็บเข้าคลัง', { kind: 'soft', ic: 'box', onclick: () => webState(s, 'archive') }), !s.base && button('ลบ', { kind: 'soft red', ic: 'trash', onclick: () => webState(s, 'delete') })]))));
    out.replaceChildren(list.length ? rows : empty(archived ? 'box' : 'search', archived ? 'ไม่มีเว็บในคลัง' : 'ไม่พบเว็บตามเงื่อนไขนี้'));
    if (edit && !archived) sortable(rows, async () => {
      // วางลำดับใหม่ลงในช่องเดิมของเว็บที่แสดงอยู่ เว็บที่ถูกกรองออกจึงไม่ขยับ
      const shown = [...rows.children].map((e) => e.dataset.id), set = new Set(shown); let i = 0;
      const ids = S.data.sites.map((s) => (set.has(s.id) ? shown[i++] : s.id));
      await act('admin.webs.order', { ids }, 'บันทึกลำดับแล้ว'); redraw();
    });
  }
  draw();
  return [websTabs(),
    h('section', { class: 'card flat' }, siteFilters(draw, edit && [button('เพิ่มเว็บ', { kind: 'primary', ic: 'plus', onclick: () => webForm() }), button('เพิ่มหลายเว็บ', { kind: 'soft', ic: 'paste', onclick: manyWebs })]),
      edit && !archived && h('p', { class: 'note' }, 'ลากจุดหกจุดด้านซ้ายเพื่อสลับลำดับ ลำดับนี้ใช้ทุกหน้าใน CMS'), out)];
}
function websTabs() {
  const n = S.data.sites.filter((s) => s.archived).length;
  return tabsBar('ทะเบียนเว็บ', [['live', 'ใช้งานอยู่', S.data.sites.length - n, 'globe'], ['cats', 'หมวด', allCats().length, 'folder'], ['box', 'คลัง', n, 'box']], S.webTab, (k) => { S.webTab = k; redraw(); });
}
/** จัดการหมวดในที่เดียว: เพิ่ม เปลี่ยนชื่อ ไอคอน สี ลบ และลากสลับลำดับ */
const inCat = (name) => S.data.sites.filter((s) => s.category === name);
function catsPage() {
  const edit = can('webs.manage'), rows = h('div', { class: 'webs', 'data-drop': 'cats' }, allCats().map((c) => {
    const list = inCat(c.name), text = list.map((s) => s.name + (s.archived ? ' (ในคลัง)' : '')).join(', ');
    return h('div', { class: 'web', 'data-id': c.name }, edit && grip(c.name), tile(...catLook(c.name)), h('div', { class: 'grow' }, h('b', {}, c.name), h('small', {}, text || 'ยังไม่มีเว็บในหมวดนี้')), chip(`${list.length} เว็บ`, list.length ? 'blue' : 'gray'),
      edit && h('span', { class: 'row wrap' }, button('แก้ไข', { kind: 'soft', ic: 'pen', onclick: () => catForm(c) }), button('ลบ', { kind: 'soft red', ic: 'trash', onclick: () => catDelete(c) })));
  }));
  if (edit) sortable(rows, async () => { await act('admin.webs.cats', { do: 'order', names: [...rows.children].map((e) => e.dataset.id) }, 'บันทึกลำดับหมวดแล้ว'); redraw(); });
  return h('section', { class: 'card flat' }, h('div', { class: 'filters' }, h('p', { class: 'note grow' }, 'ลำดับ ไอคอน และสีของหมวด ใช้ในศูนย์รวมเว็บและทุกหน้าที่แบ่งตามหมวด' + (edit ? ' ลากจุดหกจุดเพื่อสลับลำดับ' : '')), edit && button('เพิ่มหมวด', { kind: 'primary', ic: 'plus', onclick: () => catForm() })), rows);
}
function catForm(c) {
  const name = h('input', { name: 'cat', value: c ? c.name : '', required: true, maxlength: '60', autocomplete: 'off' }), look = lookPicker(...(c ? catLook(c.name) : ['folder', 'blue'])), n = c ? inCat(c.name).length : 0;
  const f = h('form', { onsubmit: (e) => e.preventDefault() }, field('ชื่อหมวด', name, n > 0 && `เปลี่ยนชื่อแล้ว เว็บทั้ง ${n} เว็บในหมวดนี้จะเปลี่ยนตาม`), h('div', { class: 'field' }, h('span', {}, 'สีและไอคอน'), look.node));
  form(c ? `แก้ไขหมวด ${c.name}` : 'เพิ่มหมวด', c ? 'pen' : 'plus', 'green', f, 'บันทึก', async () => {
    if (!f.reportValidity()) return false;
    const r = await act('admin.webs.cats', { do: c ? 'edit' : 'add', was: c && c.name, name: name.value, ...look.value() }, c ? 'บันทึกหมวดแล้ว' : 'เพิ่มหมวดแล้ว');
    if (r) { S.siteCat = ''; redraw(); } return r;
  }, true);
}
async function catDelete(c) {
  const list = inCat(c.name), done = (r) => { if (r) { S.siteCat = ''; redraw(); } return r; };
  if (!list.length) return await confirmBox({ title: `ลบหมวด ${c.name}`, text: 'หมวดนี้ยังไม่มีเว็บ', yes: 'ลบหมวด', danger: true }) && done(await act('admin.webs.cats', { do: 'delete', name: c.name }, 'ลบหมวดแล้ว'));
  const others = allCats().filter((x) => x.name !== c.name);
  if (!others.length) return toast('เพิ่มหมวดอื่นก่อน แล้วจึงย้ายเว็บและลบหมวดนี้ได้', true);
  const to = h('select', { name: 'to' }, others.map((x) => h('option', { value: x.name }, x.name)));
  form(`ลบหมวด ${c.name}`, 'trash', 'red', h('div', {}, h('p', {}, `มี ${list.length} เว็บในหมวดนี้ ตัวเว็บไม่ถูกลบ แค่ย้ายไปหมวดที่เลือก`), h('ul', { class: 'lines' }, list.map((s) => h('li', {}, s.name))), field('ย้ายเว็บไปหมวด', to)), 'ย้ายเว็บและลบหมวด', async () => done(await act('admin.webs.cats', { do: 'delete', name: c.name, to: to.value }, 'ย้ายเว็บและลบหมวดแล้ว')));
}
async function webState(s, what) {
  const t = { archive: ['เก็บเข้าคลัง', 'เว็บจะหายจากหน้าจัดการและล็อกอินไม่ได้ ค่าและสิทธิ์ยังอยู่ นำกลับมาได้ หน้าเว็บที่เผยแพร่แล้วไม่ถูกปิด', 'เก็บเข้าคลังแล้ว'], restore: ['นำกลับมาใช้', 'ผู้ที่เคยมีสิทธิ์จะเข้าได้เหมือนเดิม', 'นำกลับมาแล้ว'], delete: ['ลบออกจากระบบ', 'ลิงก์ รายการแท็บ และสิทธิ์ของทุกคนในเว็บนี้จะถูกลบ เรียกคืนไม่ได้ ต้องเพิ่มใหม่ ตัวเว็บจริงไม่ถูกลบและยังเปิดได้ตามเดิม ถ้าอาจใช้อีกให้เลือก "เก็บเข้าคลัง"', 'ลบออกจากระบบแล้ว'] }[what];
  if (!await confirmBox({ title: `${t[0]}: ${s.name}`, text: (s.base && what === 'archive' ? 'สมาชิกจะล็อกอินเว็บนี้ไม่ได้ทันที ' : '') + t[1], yes: t[0], danger: what !== 'restore', ic: what === 'delete' ? 'trash' : 'box' })) return;
  if (await act('admin.webs.state', { ids: [s.id], do: what }, t[2])) { delete S.draft[s.id]; redraw(); }
}
const field = (label, input, hint) => h('label', { class: 'field' }, h('span', {}, label), input, hint && h('small', { class: 'under' }, hint));
const catList = () => h('datalist', { id: 'cats' }, allCats().map((c) => h('option', { value: c.name })));
const START = [['login', 'บังคับล็อกอิน', 'blue'], ['open', 'เปิดสาธารณะ', 'green'], ['link', 'ลิงก์อย่างเดียว', 'violet']];
/** เว็บเดิมที่มีหลังบ้านของตัวเอง ใส่ให้พร้อมเพิ่มในครั้งเดียว */
const OLD_WEBS = [['waittime', 'ระยะเวลารอคอย OPD-ER แม่สะเรียง', 'https://mrh-svc1.datamindsets.net/', 'บริการโรงพยาบาล', 'clock', 'teal'], ['health-status', 'สถานะสุขภาพ อำเภอแม่สะเรียง', 'https://health-status.datamindsets.net/', 'สุขภาพประชาชน', 'chart', 'violet'], ['person-hdc', 'ประชากรกลุ่มเป้าหมาย ฐาน HDC', 'https://person-hdc-mhs1.datamindsets.net/', 'สุขภาพประชาชน', 'users', 'indigo'], ['ipuc', 'ผลงานผู้ป่วยใน สิทธิ UC', 'https://tvpwork-dotcom.github.io/ipuc-dashboard/', 'การเงินและชดเชย', 'steth', 'pink']];
/** เว็บอื่นของหน่วยงานที่ยังไม่ต่อกับระบบเปิด-ปิด เก็บเป็นลิงก์ */
const PPF = 'ส่งเสริมป้องกัน (PPF)', MONEY = 'การเงินและชดเชย', LINK_WEBS = [
  ['bp', 'BP Tracker บันทึกและติดตามความดันโลหิต', 'สุขภาพประชาชน', 'heart', 'red'], ['dashboard-claimmrh', 'Dashboard รายได้ โรงพยาบาลแม่สะเรียง', MONEY, 'money', 'green'],
  ['iptime', 'ความทันเวลาการส่งข้อมูลผู้ป่วยใน', MONEY, 'clock', 'blue'], ['nhsobjmrh', 'การโอนเงินกองทุน NHSO Budget แม่สะเรียง', MONEY, 'chart', 'indigo'], ['nhso-claim', 'หลักเกณฑ์กองทุน สปสช. ปี 2569', MONEY, 'folder', 'amber'],
  ['ppf-dashboard', 'PPF Claim Revenue จังหวัดแม่ฮ่องสอน', PPF, 'chart', 'violet'], ['ppfmhs1', 'ผลงาน PP Fee Schedule 2569 จังหวัดแม่ฮ่องสอน', PPF, 'map', 'teal'], ['mrhsppf2569', 'วิเคราะห์ PP Fee Schedule 2569 รพ.สต.แม่สะเรียง', PPF, 'chart', 'blue'],
  ['smarthospital', 'Smart Hospital 2569', 'บริการโรงพยาบาล', 'hospital', 'pink']].map(([id, name, cat, ic, color]) => [id, name, `https://${id}.datamindsets.net/`, cat, ic, color]);
const GRANT = [['none', 'ให้สิทธิ์เองทีหลัง', 'blue'], ['all', 'ทุกบัญชีที่ใช้งานได้', 'orange']];
/** รายการแท็บ: ลากสลับ เพิ่ม ลบ หรือวางหลายบรรทัด */
function tabsEditor(list) {
  const rows = h('div', { class: 'tab-edit', 'data-drop': 'tabs' });
  const add = (id = '', name = '') => { const row = h('div', { class: 'tab-line' }, grip(name || 'แท็บ'), h('input', { value: id, placeholder: 'รหัส', 'aria-label': 'รหัสแท็บ', maxlength: '81' }), h('input', { value: name, placeholder: 'ชื่อแท็บ', 'aria-label': 'ชื่อแท็บ', maxlength: '150' }), h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'ลบแท็บนี้', onclick: () => row.remove() }, icon('x'))); rows.append(row); return row; };
  list.forEach(([id, name]) => add(id, name)); sortable(rows, (item) => item.querySelector('.grip').focus());
  const text = h('textarea', { rows: '4', placeholder: 'home | หน้าแรก\nreport | รายงาน\nreport/month | รายเดือน' }), paste = h('div', { hidden: true }, text, button('เพิ่มจากข้อความ', { kind: 'soft', onclick: () => { text.value.split('\n').filter((l) => l.trim()).forEach((l) => { const [id, ...name] = l.split('|'); add(id.trim(), name.join('|').trim()); }); text.value = ''; paste.hidden = true; } }));
  return { value: () => [...rows.children].map((r) => [...r.querySelectorAll('input')].map((i) => i.value.trim())).filter((t) => t[0] || t[1]),
    node: h('div', {}, rows, h('div', { class: 'row wrap' }, button('เพิ่มแท็บ', { kind: 'soft', ic: 'plus', onclick: () => add().querySelector('input').focus() }), button('วางหลายบรรทัด', { kind: 'ghost', ic: 'paste', onclick: () => { paste.hidden = !paste.hidden; if (!paste.hidden) text.focus(); } })), paste, h('small', { class: 'under' }, 'รหัสต้องตรงกับที่เว็บใช้ แท็บย่อยเขียนแบบ แม่/ลูก')) };
}
function webForm(s) {
  const inp = (name, value, x) => h('input', { name, value: value || '', required: true, autocomplete: 'off', ...x });
  const id = inp('id', s && s.id, { disabled: !!s, pattern: '[a-z][a-z0-9\\-]{1,30}', maxlength: '31', title: 'a-z 0-9 และ - ขึ้นต้นด้วยตัวอักษร' }); let typed = !!s, grant = 'none', start = 'login';
  id.addEventListener('input', () => { typed = true; });
  const url = inp('url', s && s.url, { type: 'url', maxlength: '200', placeholder: 'https://', oninput: () => { if (!typed) id.value = (/^https:\/\/([a-z][a-z0-9-]{1,30})\./.exec(url.value) || [])[1] || ''; } });
  const look = lookPicker(...(s ? [s.icon, s.color] : ['chart', 'blue'])), tabsBox = tabsEditor(s ? s.tabs : []);
  const f = h('form', { onsubmit: (e) => e.preventDefault() }, field('ชื่อเว็บ', inp('name', s && s.name, { maxlength: '100' })), field('URL', url, me() ? '' : `ผู้ดูแลระบบใช้ได้เฉพาะโดเมน ${S.data.site_domains}`), h('div', { class: 'two' }, field('รหัสเว็บ', id, s ? 'เปลี่ยนไม่ได้' : 'ใช้อ้างอิงในโค้ด เปลี่ยนทีหลังไม่ได้'), field('หมวด', inp('category', s && s.category, { list: 'cats', maxlength: '60' }), 'พิมพ์ใหม่หรือเลือกของเดิม')), catList(),
    h('div', { class: 'field' }, h('span', {}, 'สีและไอคอน'), look.node), h('div', { class: 'field' }, h('span', {}, 'แท็บของเว็บ'), tabsBox.node),
    s ? h('p', { class: 'note' }, 'ลำดับแท็บที่นี่ใช้ในหน้า CMS ลำดับบนหน้าเว็บจริงกำหนดในโค้ดของเว็บนั้น') : h('div', {}, h('div', { class: 'field' }, h('span', {}, 'เริ่มต้นแบบ'), segment('start', 'เริ่มต้นแบบ', START, start, (v) => { start = v; })), h('div', { class: 'field' }, h('span', {}, 'ใครเข้าเว็บนี้ได้'), segment('grant', 'ใครเข้าได้', GRANT, grant, (v) => { grant = v; }), h('p', { class: 'note' }, 'ผู้ที่ตั้ง "รวมเว็บใหม่ที่จะเพิ่มภายหลัง" ไว้เข้าได้เสมอ'))));
  form(s ? `แก้ไข ${s.name}` : 'เพิ่มเว็บ', s ? 'pen' : 'plus', 'green', f, 'บันทึก', async () => {
    if (!f.reportValidity()) return false;
    const q = { ...Object.fromEntries(new FormData(f)), ...look.value(), id: id.value, tabs: tabsBox.value() };
    const r = await (s ? act('admin.webs.edit', q, 'บันทึกแล้ว') : act('admin.webs.add', { webs: [q], grant, start }));
    if (!r) return false;
    if (!s) { toast(r.warning || { open: 'เพิ่มเว็บแล้ว เริ่มแบบเปิดสาธารณะ', login: 'เพิ่มเว็บแล้ว เริ่มแบบบังคับล็อกอิน', link: 'เพิ่มลิงก์แล้ว' }[start], !!r.warning); if (start !== 'link') setTimeout(() => install(siteOf(q.id))); }
    redraw(); return true;
  }, true);
}
const me = () => S.data.me.role === 'owner';
function manyWebs() {
  let grant = 'none', start = 'login'; const text = h('textarea', { rows: '9', class: 'mono', placeholder: 'bp | ติดตามความดันโลหิต | https://bp.datamindsets.net/ | โรคเรื้อรัง\nanc | ฝากครรภ์ | https://anc.datamindsets.net/ | แม่และเด็ก' });
  const startBox = h('div'), drawStart = () => startBox.replaceChildren(segment('start', 'เริ่มต้นแบบ', START, start, (v) => { start = v; })); drawStart();
  const preset = (webs, label, begin) => { const missing = webs.filter(([id, , url]) => !siteOf(id) && !S.data.sites.some((s) => s.url === url)); return missing.length > 0 && button(`${label} ${missing.length} เว็บ`, { kind: 'soft', ic: 'plus', onclick: () => { text.value = missing.map((w) => w.slice(0, 4).join(' | ')).join('\n'); start = begin; drawStart(); } }); };
  form('เพิ่มหลายเว็บ', 'paste', 'green', h('div', {}, field('หนึ่งบรรทัดต่อหนึ่งเว็บ: รหัส | ชื่อ | URL | หมวด', text, 'คัดลอกจาก Excel มาวางได้ ครั้งละไม่เกิน 100 เว็บ ผิดบรรทัดใดระบบจะบอกและยังไม่เพิ่มเลย'), h('div', { class: 'row wrap' }, preset(OLD_WEBS, 'ใส่เว็บเดิมที่เคยสร้างไว้', 'open'), preset(LINK_WEBS, 'ใส่ลิงก์เว็บอื่นที่ยังไม่มี', 'link')), h('div', { class: 'field' }, h('span', {}, 'เริ่มต้นแบบ'), startBox), h('div', { class: 'field' }, h('span', {}, 'ใครเข้าเว็บเหล่านี้ได้'), segment('grant', 'ใครเข้าได้', GRANT, grant, (v) => { grant = v; }))), 'เพิ่มทั้งหมด', async () => {
    const list = text.value.split('\n').filter((l) => l.trim()).map((l, i) => { const [id, name, url, category] = l.split(/\t|\|/).map((x) => x.trim()); const known = [...OLD_WEBS, ...LINK_WEBS].find((w) => w[0] === id) || []; return { id, name, url, category, icon: known[4] || 'globe', color: known[5] || ['blue', 'green', 'violet', 'orange', 'pink', 'teal', 'indigo', 'red'][i % 8], tabs: [] }; });
    if (!list.length) { toast('วางรายการเว็บก่อน', true); return false; }
    const r = await act('admin.webs.add', { webs: list, grant, start }); if (!r) return false;
    toast(r.warning || `เพิ่ม ${list.length} เว็บแล้ว`, !!r.warning); redraw(); return true;
  }, true);
}
/** โค้ดบรรทัดเดียวและคำสั่ง ChatGPT สำหรับต่อเว็บเข้ากับ CMS กรอกค่าของเว็บนี้ให้แล้ว */
function install(s) {
  const a = (v) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const code = `<script src="${location.origin}/connect.js" data-site="${s.id}" data-title="${a(s.name)}"></script>`;
  const csp = `script-src ${location.origin}\nconnect-src https://health-checkup-mhs70.datamindsets.net https://raw.githubusercontent.com https://script.google.com https://script.googleusercontent.com\nimg-src data:\nstyle-src 'unsafe-inline'`;
  const prompt = `ปรับเว็บนี้ให้ใช้หลังบ้าน CMS กลางที่มีอยู่แล้ว ห้ามสร้างระบบล็อกอิน ฐานข้อมูลผู้ใช้ หรือหน้าแอดมินใหม่\n\n1. วางบรรทัดนี้ใน <head> ของทุกหน้า ก่อนสคริปต์อื่น ห้ามใส่ defer หรือ async และห้ามคัดลอกไฟล์ไปเก็บเอง\n\n${code}\n\n2. มี element class="toolbar" ที่หัวเว็บ ไว้แสดงปุ่มเข้าสู่ระบบ ชื่อผู้ใช้ และปุ่มออกจากระบบ\n3. โหลด Font Awesome 6 และฟอนต์ Noto Sans Thai\n4. ใช้รหัสแท็บตามนี้เท่านั้น:\n${s.tabs.map(([i, n]) => `   - ${i} = ${n}`).join('\n') || '   - (ยังไม่มีรายการแท็บ ให้ข้ามข้อ 4 และ 5)'}\n5. ก่อนวาดเมนู เรียก const needLogin = await CMS.tabs({ รหัสแท็บ: elementปุ่มเมนู })\n   - แท็บที่ปิดจะถูกซ่อนให้เอง\n   - แท็บที่รหัสอยู่ใน needLogin: ไม่แสดงเนื้อหา ให้แสดงปุ่มเข้าสู่ระบบที่เรียก CMS.login() แทน\n6. ถ้าเว็บมี Content-Security-Policy ให้เพิ่มค่าเหล่านี้เข้ากับของเดิม:\n${csp}\n7. ห้ามใส่รหัสผ่าน API key หรือข้อมูลส่วนบุคคลในโค้ด\n8. ส่งไฟล์ครบทุกไฟล์ พร้อมวิธีทดสอบ`;
  const copy = (label, v) => button(label, { kind: 'primary', ic: 'copy', onclick: async () => { try { await navigator.clipboard.writeText(v); toast('คัดลอกแล้ว'); } catch (e) { toast('คัดลอกอัตโนมัติไม่ได้ เลือกข้อความแล้วกด Ctrl+C', true); } } });
  const d = h('dialog', { class: 'box wide', 'aria-label': 'โค้ดติดตั้ง' }, tile('code', 'violet'), h('h2', {}, 'ต่อเว็บเข้ากับ CMS: ' + s.name),
    S.data.mode !== 'live' && h('p', { class: 'alert' }, icon('info'), h('span', {}, 'โหมดคู่ขนาน: เว็บจริงยังอ่านไฟล์สถานะนี้ไม่พบ จนกว่าจะสลับระบบและกดสร้างไฟล์สถานะ')),
    h('ol', { class: 'steps' }, h('li', {}, h('span', { class: 'num' }, '1'), h('div', { class: 'grow' }, h('b', {}, 'วางบรรทัดนี้ใน <head> ของเว็บ'), h('small', {}, 'ไม่ต้องดาวน์โหลดไฟล์ ได้ทั้งเปิด-ปิดเว็บ ล็อกอิน 2 ชั้น และสิทธิ์รายแท็บ'), h('pre', { tabindex: '0' }, code), copy('คัดลอกโค้ด', code))),
      h('li', {}, h('span', { class: 'num' }, '2'), h('div', { class: 'grow' }, h('b', {}, 'หรือให้ ChatGPT ทำให้'), h('small', {}, 'คำสั่งนี้กรอกรหัสเว็บและรายการแท็บไว้แล้ว'), copy('คัดลอกคำสั่งสำหรับ ChatGPT', prompt))),
      h('li', {}, h('span', { class: 'num' }, '3'), h('div', { class: 'grow' }, h('b', {}, 'ทดสอบ'), h('small', {}, 'เปิดเว็บในหน้าต่างไม่ระบุตัวตน แล้วลองปิดและเปิดเว็บจากหน้า เปิด-ปิดเว็บ')))),
    h('div', { class: 'row end' }, button('ปิด', { kind: 'soft', onclick: () => d.close() })));
  d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal();
}
