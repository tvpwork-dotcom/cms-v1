import { h, icon, tile, button, toast, confirmBox, thai, csv, segment, toggle } from './ui.js';
import { call, config, token } from './api.js';
import { newPassword } from './login.js';

/* ---------- ค่ากลาง ---------- */
export const S = { data: null, sel: new Set(), q: '', site: '', filter: 'all', level: 'all', auditTab: 'all', auditQ: '', tabSite: 'province', draft: {}, report: null };
/* ระดับผู้ใช้และสิทธิ์มาจากเซิร์ฟเวอร์ที่เดียว หน้าเว็บใช้เพื่อซ่อนปุ่มเท่านั้น เซิร์ฟเวอร์ตรวจซ้ำทุกคำสั่ง */
const LOOK = { owner: ['crown', 'pink'], admin: ['shield', 'violet'], user_admin: ['users', 'blue'], site_admin: ['globe', 'green'], auditor: ['eye', 'teal'], '': ['user', 'gray'] };
const roleName = (r) => (S.data.levels[r] || { name: 'สมาชิก' }).name;
const roleChip = (r) => chip(roleName(r), LOOK[r][1], LOOK[r][0]);
const STATUS = { ACTIVE: ['ใช้งานได้', 'green'], PENDING: ['รออนุมัติ', 'orange'], DISABLED: ['ปิดใช้งาน', 'gray'] };
const MODES = [['', 'ตามค่ารวม', 'blue'], ['on', 'บังคับ', 'green'], ['off', 'ไม่ต้องใช้', 'orange']];
const SITE_LOOK = { province: ['map', 'blue'], v2: ['hospital', 'green'], statement: ['money', 'orange'], v1: ['pause', 'gray'] };
export const can = (perm) => S.data.levels[S.data.me.role].can.includes(perm);
const chip = (text, color, ic) => h('span', { class: 'chip c-' + color }, ic && icon(ic), text);
const full = (u) => (u.first + ' ' + u.last).trim();
const siteName = (id) => (S.data.sites.find((s) => s.id === id) || {}).name || (id === 'cms' ? 'หลังบ้าน CMS' : id);
let redraw = () => {};
export const setRedraw = (fn) => { redraw = fn; };
const card = (ic, color, title, ...body) => h('section', { class: 'card b-' + color }, h('h2', {}, tile(ic, color), title), ...body);
const empty = (ic, text) => h('div', { class: 'empty' }, icon(ic), h('p', {}, text));
const tabsBar = (label, list, now, pick) => h('div', { class: 'tabs', role: 'tablist', 'aria-label': label }, list.map(([id, text, n, ic]) =>
  h('button', { type: 'button', role: 'tab', 'aria-selected': String(id === now), onclick: () => pick(id) }, ic && icon(ic), text, n !== undefined && n !== null && h('b', {}, String(n)))));
/** เรียกเซิร์ฟเวอร์ แล้วรับรายชื่อหรือค่าล่าสุดกลับมาแสดง */
async function act(action, extra, done) {
  try {
    const r = await call(action, extra);
    for (const k of ['users', 'policy', 'audit']) if (r[k]) S.data[k] = r[k];
    if (done) toast(done);
    return r;
  } catch (e) { toast(e.message, true); return null; }
}

/* ---------- ภาพรวม ---------- */
export function overview() {
  const d = S.data, u = d.users, active = u.filter((x) => x.status === 'ACTIVE'), pend = u.filter((x) => x.status === 'PENDING');
  const with2 = active.filter((x) => x.totp).length, sites = d.sites.filter((s) => !s.locked), open = sites.filter((s) => (d.statuses[s.id] || {}).open).length;
  const kpi = (ic, color, title, value, unit, href, ring) => h('a', { class: 'kpi k-' + color, href }, h('span', { class: 'k-ic' }, icon(ic)), h('span', { class: 'k-t' }, title), h('b', {}, value), h('small', {}, unit),
    ring !== undefined && h('span', { class: 'k-bar' }, h('i', { style: { width: ring + '%' } })));
  const pct = active.length ? Math.round(with2 / active.length * 100) : 0;
  const seeU = can('users.view'), seeS = can('sites.view');
  return [
    h('div', { class: 'kpis' },
      seeU && kpi('users', 'blue', 'ผู้ใช้ทั้งหมด', String(u.length), `ใช้งานได้ ${active.length} บัญชี`, '#/users'),
      seeU && kpi('clock', 'orange', 'รออนุมัติ', String(pend.length), pend.length ? 'แตะเพื่อตรวจคำขอ' : 'ไม่มีคำขอค้าง', '#/pending'),
      seeU && kpi('shield', 'green', 'ตั้ง 2 ชั้นแล้ว', active.length ? pct + '%' : 'N/A', `${with2} จาก ${active.length} บัญชีที่ใช้งานได้`, '#/users', pct),
      seeU && kpi('userLock', 'red', 'ถูกพักตอนนี้', String(u.filter((x) => x.blocked).length), 'ใส่รหัสผิดเกินกำหนด', '#/users'),
      seeS && kpi('globe', 'violet', 'เว็บที่เปิดอยู่', d.status_error ? 'N/A' : `${open}/${sites.length}`, d.status_error || 'ไม่นับเว็บที่ระงับ', '#/sites')),
    h('div', { class: 'grid' },
      seeU && h('div', { class: 'span7' }, card('clock', 'orange', 'คำขอรออนุมัติ', pend.length ? h('ul', { class: 'people' }, pend.slice(0, 6).map(personRow)) : empty('ok', 'ไม่มีคำขอค้าง'),
        pend.length > 6 && h('a', { class: 'more', href: '#/pending' }, `ดูทั้งหมด ${pend.length} คำขอ`))),
      seeS && h('div', { class: 'span5' }, card('globe', 'green', 'สถานะเว็บไซต์', d.status_error ? empty('warn', d.status_error) : h('ul', { class: 'mini' }, d.sites.map((s) => {
        const st = d.statuses[s.id];
        return h('li', {}, tile(...SITE_LOOK[s.id]), h('div', {}, h('b', {}, s.name), h('small', {}, st ? 'เปลี่ยนล่าสุด ' + thai(st.updated_at) : 'ไม่พบไฟล์สถานะ')), siteChips(s, st));
      })))),
      seeU && h('div', { class: 'span5' }, card('scale', 'teal', 'ผู้มีสิทธิ์เข้าแต่ละเว็บ', h('ul', { class: 'bars' }, d.sites.map((s) => {
        const n = active.filter((x) => x.sites.includes(s.id)).length;
        return h('li', {}, h('span', {}, s.name), h('b', {}, `${n} คน`), h('i', {}, h('em', { class: 'f-' + SITE_LOOK[s.id][1], style: { width: (active.length ? n / active.length * 100 : 0) + '%' } })));
      })), h('p', { class: 'note' }, 'นับเฉพาะบัญชีที่ใช้งานได้'))),
      h('div', { class: 'span7' }, card('history', 'pink', 'เหตุการณ์ล่าสุด', auditList(d.audit.slice(0, 7)), h('a', { class: 'more', href: '#/audit' }, 'ดูประวัติทั้งหมด'))))
  ];
}
function siteChips(s, st) {
  if (s.locked) return chip('ระงับชั่วคราว', 'gray');
  if (!st) return chip('N/A', 'gray');
  return h('span', { class: 'chips' }, st.open ? chip('เปิดอยู่', 'green') : chip('ปิดปรับปรุง', 'orange'), st.login_required ? chip('ต้องล็อกอิน', 'blue') : chip('สาธารณะ', 'teal'));
}
function personRow(u) {
  return h('li', {}, h('span', { class: 'avatar' }, u.first.charAt(0) || '?'), h('div', {}, h('b', {}, full(u)), h('small', {}, `${u.position} · ${u.org}`), h('small', {}, `${u.email} · ขอเมื่อ ${thai(u.created_at)}`)),
    can('users.manage') && h('span', { class: 'row' }, button('อนุมัติ', { kind: 'good', ic: 'check', onclick: () => userAction([u], 'approve') }), button('ปฏิเสธ', { kind: 'soft red', ic: 'x', onclick: () => userAction([u], 'delete', 'ปฏิเสธและลบคำขอ') })));
}

/* ---------- ผู้ใช้ ---------- */
const ACT = {
  approve: ['อนุมัติ', 'อนุมัติแล้ว'], disable: ['ปิดใช้งาน', 'ปิดใช้งานแล้ว และตัดการเข้าใช้ทุกเครื่อง'], delete: ['ลบบัญชี', 'ลบแล้ว'], unlock: ['ปลดล็อก', 'ปลดล็อกแล้ว'],
  signout: ['ออกจากระบบทุกเครื่อง', 'ตัดการเข้าใช้ทุกเครื่องแล้ว'],
  reset2fa: ['รีเซ็ต 2 ชั้น', 'รีเซ็ตแล้ว ผู้ใช้ต้องสแกน QR ใหม่'], temppass: ['ส่งรหัสชั่วคราว', 'ส่งรหัสชั่วคราวไปที่อีเมลแล้ว รหัสเดิมใช้ไม่ได้']
};
const WARN = { signout: 'บัญชียังใช้ได้ ผู้ใช้ต้องเข้าสู่ระบบใหม่', disable: 'ผู้ใช้จะเข้าไม่ได้ทันที เปิดกลับได้ด้วยการอนุมัติอีกครั้ง', delete: 'ลบแล้วเรียกคืนไม่ได้ ผู้ใช้ต้องลงทะเบียนใหม่', reset2fa: 'ทำเมื่อยืนยันแล้วว่าเป็นเจ้าของบัญชีจริง ผู้ใช้จะหลุดจากระบบและต้องตั้งแอปใหม่', temppass: 'รหัสผ่านเดิมจะใช้ไม่ได้ และผู้ใช้หลุดจากระบบทุกเครื่อง' };
async function userAction(list, what, title) {
  const [label, done] = ACT[what];
  if (!await confirmBox({ title: `${title || label} ${list.length > 1 ? list.length + ' บัญชี' : full(list[0])}`, text: WARN[what], lines: list.map((u) => u.email), yes: title ? 'ยืนยัน' : label, danger: ['delete', 'disable'].includes(what) })) return false;
  const r = await act('admin.users.action', { emails: list.map((u) => u.email), do: what }, title ? 'ปฏิเสธคำขอแล้ว' : done);
  if (r) { if (what === 'delete') list.forEach((u) => S.sel.delete(u.email)); redraw(); }
  return !!r;
}
const FILTERS = { all: () => true, ACTIVE: (u) => u.status === 'ACTIVE', DISABLED: (u) => u.status === 'DISABLED', no2: (u) => u.status === 'ACTIVE' && !u.totp, blocked: (u) => u.blocked, idle: (u) => u.status === 'ACTIVE' && idle(u) };
/** ไม่ได้เข้าใช้เกิน 90 วัน (ไม่เคยเข้า นับจากวันอนุมัติ) ใช้ทบทวนสิทธิ์ */
const idle = (u) => { const t = Date.parse(String(u.last_login || u.approved_at || u.created_at).replace(' ', 'T') + '+07:00'); return t > 0 && Date.now() - t > 90 * 86400000; };
export function users(fixed) {
  const base = S.data.users.filter(fixed === 'pending' ? (u) => u.status === 'PENDING' : (u) => u.status !== 'PENDING');
  const out = h('div'), bulk = h('div', { class: 'bulk', hidden: true });
  const rows = () => {
    const q = S.q.trim().toLowerCase();
    return base.filter((u) => (fixed || FILTERS[S.filter](u)) && (!S.site || u.sites.includes(S.site)) && (S.level === 'all' || u.role === S.level) && (!q || [full(u), u.email, u.org, u.position].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => full(a).localeCompare(full(b), 'th'));
  };
  const picked = () => S.data.users.filter((u) => S.sel.has(u.email));
  function draw() {
    const list = rows(), shown = new Set(list.map((u) => u.email));
    [...S.sel].forEach((e) => { if (!shown.has(e)) S.sel.delete(e); }); // ไม่ทำกับคนที่มองไม่เห็นบนจอ
    const all = h('input', { type: 'checkbox', 'aria-label': 'เลือกทุกคนที่แสดง', checked: list.length > 0 && S.sel.size === list.length, onchange: (e) => { S.sel = new Set(e.target.checked ? list.map((u) => u.email) : []); draw(); } });
    all.indeterminate = S.sel.size > 0 && S.sel.size < list.length;
    out.replaceChildren(list.length ? h('div', { class: 'table' }, h('table', {}, h('thead', {}, h('tr', {}, can('users.manage') && h('th', { class: 'pick' }, all), ['ผู้ใช้', 'หน่วยงาน', 'สถานะและระดับ', '2 ชั้น', 'เว็บที่ใช้ได้', fixed ? 'ขอเมื่อ' : 'เข้าใช้ล่าสุด', ''].map((x) => h('th', {}, x)))),
      h('tbody', {}, list.map((u) => h('tr', { class: S.sel.has(u.email) ? 'on' : '' },
        can('users.manage') && h('td', { class: 'pick' }, h('input', { type: 'checkbox', checked: S.sel.has(u.email), 'aria-label': 'เลือก ' + full(u), onchange: (e) => { S.sel[e.target.checked ? 'add' : 'delete'](u.email); draw(); } })),
        h('td', { class: 'who' }, h('span', { class: 'avatar' }, u.first.charAt(0) || '?'), h('div', {}, h('button', { type: 'button', class: 'name', onclick: () => drawer(u.email) }, full(u)), h('small', {}, u.email))),
        h('td', { 'data-l': 'หน่วยงาน' }, h('div', {}, u.org, h('small', {}, u.position))),
        h('td', { 'data-l': 'สถานะและระดับ' }, h('span', { class: 'chips' }, chip(...STATUS[u.status] || [u.status, 'gray']), u.blocked && chip('ถูกพัก', 'red', 'userLock'), u.role && roleChip(u.role))),
        h('td', { 'data-l': '2 ชั้น' }, u.totp ? chip('ตั้งแล้ว', 'green', 'shield') : chip('ยังไม่ตั้ง', 'gray')),
        h('td', { 'data-l': 'เว็บที่ใช้ได้' }, u.sites.length === S.data.sites.length ? 'ทุกเว็บ' : h('span', { class: 'chips' }, u.sites.map((k) => chip(siteName(k), SITE_LOOK[k] ? SITE_LOOK[k][1] : 'gray')))),
        h('td', { 'data-l': fixed ? 'ขอเมื่อ' : 'เข้าใช้ล่าสุด' }, fixed ? thai(u.created_at) : thai(u.last_login)),
        h('td', { class: 'end' }, fixed && can('users.manage') ? button('อนุมัติ', { kind: 'good', ic: 'check', onclick: () => userAction([u], 'approve') }) : button('จัดการ', { kind: 'soft', onclick: () => drawer(u.email) }))))))
    ) : empty(fixed ? 'ok' : 'search', fixed ? 'ไม่มีคำขอค้าง' : 'ไม่พบผู้ใช้ตามเงื่อนไขนี้'));
    bulk.hidden = !S.sel.size;
    if (S.sel.size) bulk.replaceChildren(h('b', {}, `เลือก ${S.sel.size} คน`), ...(fixed ? [button('อนุมัติ', { kind: 'good', ic: 'check', onclick: () => userAction(picked(), 'approve') }), button('ปฏิเสธ', { kind: 'soft red', ic: 'x', onclick: () => userAction(picked(), 'delete', 'ปฏิเสธและลบคำขอ') })]
      : [button('ตั้งเว็บที่ใช้ได้', { kind: 'primary', ic: 'globe', onclick: () => bulkSites(picked()) }), button('ตั้ง 2 ชั้น', { kind: 'soft', ic: 'shield', onclick: () => bulkTotp(picked()) }), button('ออกจากระบบทุกเครื่อง', { kind: 'soft', ic: 'out', onclick: () => userAction(picked(), 'signout') }), button('ปิดใช้งาน', { kind: 'soft red', ic: 'ban', onclick: () => userAction(picked(), 'disable') })]),
      button('ยกเลิกการเลือก', { kind: 'ghost', onclick: () => { S.sel.clear(); draw(); } }));
  }
  draw();
  const count = (k) => base.filter(FILTERS[k]).length;
  return [
    !fixed && tabsBar('กรองผู้ใช้', [['all', 'ทั้งหมด', count('all')], ['ACTIVE', 'ใช้งานได้', count('ACTIVE')], ['DISABLED', 'ปิดใช้งาน', count('DISABLED')], ['no2', 'ยังไม่ตั้ง 2 ชั้น', count('no2')], ['blocked', 'ถูกพัก', count('blocked')], ['idle', 'ไม่เข้าใช้เกิน 90 วัน', count('idle')]], S.filter, (k) => { S.filter = k; redraw(); }),
    h('section', { class: 'card flat' }, h('div', { class: 'filters' },
      h('label', { class: 'search' }, icon('search'), h('input', { type: 'search', placeholder: 'ค้นหาชื่อ อีเมล หน่วยงาน ตำแหน่ง', 'aria-label': 'ค้นหาผู้ใช้', value: S.q, oninput: (e) => { S.q = e.target.value; draw(); } })),
      h('select', { 'aria-label': 'กรองตามเว็บ', onchange: (e) => { S.site = e.target.value; draw(); } }, h('option', { value: '' }, 'ทุกเว็บ'), S.data.sites.map((s) => h('option', { value: s.id, selected: s.id === S.site }, s.name))),
      !fixed && h('select', { 'aria-label': 'กรองตามระดับ', onchange: (e) => { S.level = e.target.value; draw(); } }, [['all', 'ทุกระดับ'], ...Object.keys(S.data.levels).map((k) => [k, roleName(k)]), ['', 'สมาชิก']].map(([v, t]) => h('option', { value: v, selected: v === S.level }, t))),
      !fixed && can('users.manage') && button('เพิ่มผู้ใช้', { kind: 'primary', ic: 'userAdd', onclick: () => profile() }),
      button('ส่งออก CSV', { kind: 'soft', ic: 'down', onclick: () => csv('users.csv', [['ชื่อ สกุล', 'อีเมล', 'ตำแหน่ง', 'หน่วยงาน', 'สถานะ', 'ระดับ', '2 ชั้น', 'เว็บที่ใช้ได้', 'ลงทะเบียนเมื่อ', 'เข้าใช้ล่าสุด']].concat(rows().map((u) => [full(u), u.email, u.position, u.org, (STATUS[u.status] || [u.status])[0], roleName(u.role), u.totp ? 'ตั้งแล้ว' : 'ยังไม่ตั้ง', u.sites.map(siteName).join(', '), thai(u.created_at), thai(u.last_login)]))) })), bulk, out)
  ];
}
function siteChecks(on) {
  const boxes = S.data.sites.map((s) => h('input', { type: 'checkbox', value: s.id, checked: on.includes(s.id) }));
  return { values: () => boxes.filter((b) => b.checked).map((b) => b.value), node: h('div', { class: 'checks' }, S.data.sites.map((s, i) => h('label', {}, boxes[i], tile(...SITE_LOOK[s.id]), h('span', {}, s.name, s.locked && h('small', {}, 'ระงับชั่วคราว'))))) };
}
/** กล่องตั้งค่าหลายคน: fn คืน true เมื่อสำเร็จ */
function form(title, ic, color, body, yes, fn) {
  const d = h('dialog', { class: 'box', 'aria-label': title }, tile(ic, color), h('h2', {}, title), body, h('div', { class: 'row end' }, button('ยกเลิก', { kind: 'soft', onclick: () => d.close() }), button(yes, { kind: 'primary', onclick: async () => { if (await fn()) d.close(); } })));
  d.addEventListener('close', () => d.remove());
  document.body.append(d); d.showModal();
}
function bulkSites(list) {
  const c = siteChecks(S.data.sites.map((s) => s.id));
  form(`ตั้งเว็บที่ใช้ได้ของ ${list.length} คน`, 'globe', 'green', h('div', {}, h('p', {}, 'ค่าที่เลือกจะแทนค่าเดิมของทุกคนที่เลือก'), c.node), 'บันทึก', async () => {
    if (!c.values().length) { toast('เลือกอย่างน้อยหนึ่งเว็บ ถ้าไม่ให้เข้าเลยให้ปิดใช้งานแทน', true); return false; }
    const r = await act('admin.users.sites', { emails: list.map((u) => u.email), sites: c.values() }, 'บันทึกสิทธิ์เว็บแล้ว'); if (r) redraw(); return r;
  });
}
function bulkTotp(list) {
  let mode = '';
  form(`ตั้งการใช้ 2 ชั้นของ ${list.length} คน`, 'shield', 'violet', h('div', {}, segment('bulk2', 'การใช้ 2 ชั้น', MODES, mode, (v) => { mode = v; }), h('p', { class: 'note' }, '"ไม่ต้องใช้" คือเข้าด้วยรหัสผ่านอย่างเดียว ใช้กับบัญชีผู้ดูแลไม่ได้')), 'บันทึก', async () => {
    const r = await act('admin.users.totp', { emails: list.map((u) => u.email), mode }, 'บันทึกแล้ว'); if (r) redraw(); return r;
  });
}
/** เพิ่มผู้ใช้ หรือแก้ข้อมูลผู้ใช้ */
function profile(u, after) {
  const input = (k, label, type = 'text') => h('label', { class: 'field' }, h('span', {}, label), h('input', { name: k, type, required: true, maxlength: type === 'email' ? '254' : '100', value: u ? u[k] : '', disabled: !!u && k === 'email', autocomplete: 'off' }));
  const sites = u ? null : siteChecks([]), f = h('form', { onsubmit: (e) => e.preventDefault() }, input('email', 'อีเมล', 'email'), h('div', { class: 'two' }, input('first', 'ชื่อ'), input('last', 'สกุล')), input('position', 'ตำแหน่ง'), input('org', 'หน่วยงาน'),
    sites && [h('b', {}, 'เว็บที่ใช้ได้'), sites.node, h('p', { class: 'note' }, S.data.mode === 'live' ? 'บัญชีใช้ได้ทันที ระบบส่งรหัสชั่วคราว (อายุ 30 นาที) ไปที่อีเมลนี้ ถ้าหมดอายุให้ผู้ใช้กด "ลืมรหัสผ่าน"' : 'โหมดคู่ขนานเป็นการทดลอง ไม่ส่งอีเมล และเว็บเดิมจะไม่เห็นบัญชีนี้')]);
  form(u ? 'แก้ไขข้อมูลผู้ใช้' : 'เพิ่มผู้ใช้', u ? 'pen' : 'userAdd', 'blue', f, 'บันทึก', async () => {
    if (!f.reportValidity()) return false;
    const q = Object.fromEntries(new FormData(f));
    if (u) q.email = u.email; else if (!(q.sites = sites.values()).length) { toast('เลือกอย่างน้อยหนึ่งเว็บ', true); return false; }
    const x = await act(u ? 'admin.users.edit' : 'admin.users.create', q);
    if (!x) return false;
    toast(u ? 'บันทึกข้อมูลแล้ว' : x.sent ? 'เพิ่มผู้ใช้แล้ว ส่งรหัสชั่วคราวไปที่อีเมลแล้ว' : 'เพิ่มผู้ใช้แล้ว ยังไม่ได้ส่งรหัสทางอีเมล');
    redraw(); if (after) after(); return true;
  });
}
/** แผงรายละเอียดผู้ใช้ */
function drawer(email) {
  const d = h('dialog', { class: 'drawer', 'aria-label': 'รายละเอียดผู้ใช้' });
  const me = S.data.me;
  function draw() {
    const u = S.data.users.find((x) => x.email === email);
    if (!u) return d.close();
    const self = u.email === me.email, edit = can('users.manage') && (!u.role || self || can('roles.manage')), strong = edit && !self;
    const c = siteChecks(u.sites);
    c.node.querySelectorAll('input').forEach((x) => { x.disabled = !edit; });
    const run = (what) => async () => { if (await userAction([u], what)) draw(); };
    d.replaceChildren(h('header', {}, h('span', { class: 'avatar big' }, u.first.charAt(0) || '?'), h('div', {}, h('h2', {}, full(u)), h('small', {}, u.email)), h('button', { type: 'button', class: 'close', 'aria-label': 'ปิด', onclick: () => d.close() }, icon('x'))),
      h('div', { class: 'body' },
        h('div', { class: 'chips' }, chip(...STATUS[u.status] || [u.status, 'gray']), u.blocked && chip('ถูกพัก', 'red', 'userLock'), roleChip(u.role), u.totp ? chip('ตั้ง 2 ชั้นแล้ว', 'green', 'shield') : chip('ยังไม่ตั้ง 2 ชั้น', 'gray')),
        !edit && h('p', { class: 'note' }, can('users.manage') ? 'เฉพาะเจ้าของระบบแก้บัญชีผู้ดูแลได้' : 'ระดับของคุณดูได้อย่างเดียว'),
        h('dl', {}, [['ตำแหน่ง', u.position], ['หน่วยงาน', u.org], ['ลงทะเบียน', thai(u.created_at)], ['อนุมัติ', thai(u.approved_at)], ['เข้าใช้ล่าสุด', thai(u.last_login)]].flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v || 'N/A')])),
        edit && button('แก้ไขข้อมูล', { kind: 'soft', ic: 'pen', onclick: () => profile(u, draw) }),
        h('h3', {}, 'เว็บที่ใช้ได้'), c.node,
        edit && button('บันทึกสิทธิ์เว็บ', { kind: 'primary', ic: 'save', onclick: async () => { if (await act('admin.users.sites', { emails: [email], sites: c.values() }, 'บันทึกสิทธิ์เว็บแล้ว')) { draw(); redraw(); } } }),
        h('h3', {}, 'การใช้ 2 ชั้น'), u.role ? h('p', { class: 'note' }, 'ผู้ดูแลทุกคนต้องใช้ 2 ชั้นเสมอ') : segment('mode', 'การใช้ 2 ชั้น', MODES, u.mode, async (v) => { await act('admin.users.totp', { emails: [email], mode: v }, 'บันทึกแล้ว'); draw(); redraw(); }, !edit),
        can('roles.manage') && [h('h3', {}, 'ระดับผู้ใช้'), self ? h('p', { class: 'note' }, 'เปลี่ยนระดับของตัวเองไม่ได้') : [segment('role', 'ระดับผู้ใช้', [['', 'สมาชิก'], ...Object.keys(S.data.levels).reverse().map((k) => [k, roleName(k), LOOK[k][1]])], u.role, async (v) => {
          if (await confirmBox({ title: `เปลี่ยน ${full(u)} เป็น${roleName(v)}`, text: 'ผู้ใช้จะหลุดจากระบบ และระดับใหม่มีผลเมื่อเข้าสู่ระบบอีกครั้ง', ic: 'shield' })) await act('admin.users.role', { email, role: v }, 'เปลี่ยนระดับแล้ว');
          draw(); redraw(); }), h('p', { class: 'note' }, 'ต้องตั้งแอป 2 ชั้นแล้วจึงให้ระดับผู้ดูแลได้')]],
        strong && [h('h3', {}, 'จัดการบัญชี'), h('div', { class: 'row wrap' },
          u.status !== 'ACTIVE' && button('อนุมัติ', { kind: 'good', ic: 'userOk', onclick: run('approve') }),
          u.blocked && button('ปลดล็อก', { kind: 'primary', ic: 'unlock', onclick: run('unlock') }),
          u.status === 'ACTIVE' && button('ส่งรหัสชั่วคราว', { kind: 'soft', ic: 'mail', onclick: run('temppass') }),
          u.status === 'ACTIVE' && button('ออกจากระบบทุกเครื่อง', { kind: 'soft', ic: 'out', onclick: run('signout') }),
          u.totp && button('รีเซ็ต 2 ชั้น', { kind: 'soft', ic: 'phone', onclick: run('reset2fa') }),
          u.status === 'ACTIVE' && button('ปิดใช้งาน', { kind: 'soft red', ic: 'ban', onclick: run('disable') }),
          button('ลบบัญชี', { kind: 'danger', ic: 'trash', onclick: run('delete') }))],
        can('audit.view') && [h('h3', {}, 'ประวัติล่าสุดของบัญชีนี้'), auditList(S.data.audit.filter((r) => r[1] === email || String(r[3]).split(', ').includes(email)).slice(0, 8))]));
  }
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
  draw(); document.body.append(d); d.showModal();
}
export function staff() {
  const L = S.data.levels, ids = Object.keys(L), perms = Object.entries(S.data.perms), of = (r) => S.data.users.filter((u) => u.role === r && u.status === 'ACTIVE');
  const yes = (on) => h('span', { class: on ? 'yes' : 'no', role: 'img', 'aria-label': on ? 'ทำได้' : 'ทำไม่ได้' }, on ? icon('check') : '–');
  return [h('div', { class: 'levels' }, [...ids, ''].map((r) => h('section', { class: 'card b-' + LOOK[r][1] }, h('h2', {}, tile(...LOOK[r]), h('span', {}, roleName(r)), h('b', { class: 'n' }, of(r).length + ' คน')), h('p', {}, r ? L[r].about : 'เข้าเว็บ Dashboard ตามสิทธิ์รายเว็บ เข้าหลังบ้านไม่ได้'),
    r && h('ul', { class: 'people' }, of(r).map((u) => h('li', {}, h('span', { class: 'avatar' }, u.first.charAt(0)), h('div', {}, h('b', {}, full(u)), h('small', {}, u.email)), button('จัดการ', { kind: 'soft', onclick: () => drawer(u.email) }))))))),
  card('list', 'indigo', 'ตารางสิทธิ์ของแต่ละระดับ', h('div', { class: 'table matrix', tabindex: '0', role: 'region', 'aria-label': 'ตารางสิทธิ์' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'สิทธิ์'), [...ids, ''].map((r) => h('th', {}, tile(...LOOK[r]), h('span', {}, roleName(r)))))),
    h('tbody', {}, perms.map(([p, name]) => h('tr', {}, h('th', { scope: 'row' }, name), ids.map((r) => h('td', {}, yes(L[r].can.includes(p)))), h('td', {}, yes(false)))),
      h('tr', {}, h('th', { scope: 'row' }, 'เข้าเว็บ Dashboard ตามสิทธิ์รายเว็บ'), [...ids, ''].map(() => h('td', {}, yes(true)))))))),
  h('ul', { class: 'rules' }, ['ผู้ดูแลทุกระดับต้องใช้ 2 ชั้นเสมอ', 'เปลี่ยนระดับ ปิด หรือลบบัญชีของตัวเองไม่ได้', 'เฉพาะเจ้าของระบบกำหนดระดับ และจัดการบัญชีของผู้ดูแลได้', 'เปลี่ยนระดับแล้วผู้ใช้ต้องเข้าสู่ระบบใหม่ และมีบันทึกในประวัติ'].map((t) => h('li', {}, icon('ok'), t))),
  can('roles.manage') && h('p', { class: 'note' }, 'กำหนดระดับ: ไปที่ "ผู้ใช้ทั้งหมด" กด "จัดการ" ที่ชื่อผู้ใช้ แล้วเลือกระดับ')];
}

/* ---------- เว็บไซต์ ---------- */
const FIELDS = ['open', 'message', 'login_required', 'hidden_tabs', 'login_tabs'];
const pickState = (st) => Object.fromEntries(FIELDS.map((k) => [k, Array.isArray(st[k]) ? [...st[k]].sort() : st[k]]));
const draftOf = (id) => S.draft[id] || pickState(S.data.statuses[id]);
const isDirty = (id) => !!S.draft[id] && JSON.stringify(S.draft[id]) !== JSON.stringify(pickState(S.data.statuses[id]));
export const anyDirty = () => !!S.data && Object.keys(S.draft).some((id) => S.data.statuses[id] && isDirty(id));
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
async function saveSite(id) {
  const lines = changes(id), b = draftOf(id), test = S.data.mode !== 'live';
  const opens = S.data.statuses[id].login_required && !b.login_required;
  if (!await confirmBox({ title: `บันทึก ${siteName(id)}`, text: (test ? 'โหมดคู่ขนาน: บันทึกลงไฟล์ทดลอง เว็บจริงไม่เปลี่ยน' : 'เว็บจริงจะเปลี่ยนภายในประมาณ 1-2 นาที') + (opens ? ' แท็บที่ตั้งเป็นสาธารณะจะเปิดให้ทุกคนดูโดยไม่ต้องล็อกอิน' : ''), lines, yes: 'บันทึก', danger: !b.open && S.data.statuses[id].open, ic: 'save' })) return;
  const known = new Set(S.data.sites.find((s) => s.id === id).tabs.map((t) => t[0]));
  const r = await act('admin.site.save', { site: id, sha: S.data.statuses[id].sha, state: { ...b, hidden_tabs: b.hidden_tabs.filter((t) => known.has(t)), login_tabs: b.login_tabs.filter((t) => known.has(t)) } }, test ? 'บันทึกลงไฟล์ทดลองแล้ว' : 'บันทึกแล้ว เว็บจะเปลี่ยนใน 1-2 นาที');
  if (r) { S.data.statuses[id] = r.status; delete S.draft[id]; redraw(); }
}
function saveBar(id) {
  const bar = h('div', { class: 'savebar' });
  const paint = () => { const n = changes(id).length; bar.classList.toggle('dirty', n > 0); bar.replaceChildren(h('span', {}, icon(n ? 'warn' : 'ok'), n ? `ยังไม่บันทึก ${n} รายการ` : 'ไม่มีการเปลี่ยนแปลง'), button('ยกเลิกที่แก้', { kind: 'soft', ic: 'undo', disabled: !n, onclick: () => { delete S.draft[id]; redraw(); } }), button('บันทึก', { kind: 'primary', ic: 'save', disabled: !n, onclick: () => saveSite(id) })); };
  paint();
  return { node: bar, paint };
}
const statusProblem = () => (S.data.status_error ? h('section', { class: 'card b-orange' }, empty('warn', S.data.status_error), h('p', { class: 'note' }, 'ตรวจ GITHUB_TOKEN ใน Script Properties แล้วกดโหลดใหม่')) : null);
export function sites() {
  return statusProblem() || h('div', { class: 'site-cards' }, S.data.sites.map((s) => {
    const real = S.data.statuses[s.id], [ic, color] = SITE_LOOK[s.id];
    const head = h('h2', {}, tile(ic, color), h('span', {}, s.name, h('a', { href: s.url, target: '_blank', rel: 'noopener' }, s.url.replace(/^https:\/\/|\/$/g, ''))), siteChips(s, real));
    if (!real) return h('section', { class: 'card b-gray' }, head, empty('warn', 'ไม่พบไฟล์สถานะของเว็บนี้'));
    if (s.locked) return h('section', { class: 'card b-gray locked' }, head, h('p', { class: 'note' }, 'เว็บนี้ระงับการใช้งานอยู่ แก้จากหลังบ้านนี้ไม่ได้'));
    const st = draftOf(s.id), edit = can('sites.manage'), bar = saveBar(s.id), n = { public: 0, login: 0, off: 0 };
    s.tabs.forEach(([t]) => { n[level(st, t)]++; });
    const change = (x) => { setDraft(s.id, x); msg.hidden = draftOf(s.id).open; bar.paint(); };
    const msg = h('label', { class: 'field', hidden: st.open }, h('span', {}, 'ข้อความแจ้งผู้ใช้ขณะปิด (ไม่บังคับ)'), h('textarea', { rows: '2', maxlength: '300', disabled: !edit, oninput: (e) => change({ message: e.target.value }) }, st.message));
    return h('section', { class: 'card b-' + color }, head, real.sandbox && chip('กำลังแสดงไฟล์ทดลอง', 'orange', 'flask'),
      h('div', { class: 'setting' }, h('div', {}, h('b', {}, 'เปิดเว็บไซต์'), h('small', {}, 'ปิดแล้วผู้ใช้จะเห็นหน้าปิดปรับปรุง')), toggle('เปิดเว็บไซต์ ' + s.name, st.open, (v) => change({ open: v }), !edit)), msg,
      h('div', { class: 'setting' }, h('div', {}, h('b', {}, 'บังคับล็อกอินทั้งเว็บ'), h('small', {}, 'มีผลเหนือค่ารายแท็บ')), toggle('บังคับล็อกอิน ' + s.name, st.login_required, (v) => change({ login_required: v }), !edit)),
      h('div', { class: 'setting' }, h('div', {}, h('b', {}, 'สิทธิ์รายแท็บ'), h('span', { class: 'chips' }, chip('สาธารณะ ' + n.public, 'green'), chip('ต้อง log in ' + n.login, 'blue'), chip('ปิด ' + n.off, 'orange'))), h('a', { class: 'btn soft', href: '#/tabs', onclick: () => { S.tabSite = s.id; } }, h('span', {}, 'ตั้งค่า'))),
      can('sites.enter') && h('div', { class: 'row' }, button('เข้าดูในฐานะผู้ดูแล', { kind: 'ghost', ic: 'eye', onclick: () => enter(s) })), edit && bar.node);
  }));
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
const LEVELS = [['public', 'สาธารณะ', 'green'], ['login', 'ต้อง log in', 'blue'], ['off', 'ปิด', 'orange']], COLORS = ['blue', 'teal', 'violet', 'pink', 'orange', 'green', 'red', 'indigo'];
export function tabs() {
  const bad = statusProblem(); if (bad) return bad;
  const list = S.data.sites.filter((s) => !s.locked && S.data.statuses[s.id]);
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
  const node = h('div', {}, tabsBar('เลือกเว็บ', list.map((x) => [x.id, x.name, isDirty(x.id) ? 'แก้อยู่' : null, SITE_LOOK[x.id][0]]), s.id, (k) => { S.tabSite = k; redraw(); }),
    draftOf(s.id).login_required && h('p', { class: 'alert' }, icon('info'), h('span', {}, 'เว็บนี้บังคับล็อกอินทั้งเว็บอยู่ ทุกแท็บจึงต้อง log in ถ้าต้องการให้บางแท็บเป็นสาธารณะ ให้ปิดการบังคับที่หน้า "เปิด-ปิดเว็บ" ก่อน')),
    !draftOf(s.id).open && h('p', { class: 'alert' }, icon('info'), h('span', {}, 'เว็บนี้ปิดปรับปรุงอยู่ ค่าแท็บจะมีผลเมื่อเปิดเว็บ')),
    h('div', { class: 'toolbar' }, bulk('ตั้งทุกแท็บ', s.tabs.map((t) => t[0]))),
    h('div', { class: 'groups' }, out.map(([name, ids], i) => h('section', { class: 'card group b-' + COLORS[i % COLORS.length] }, h('header', {}, h('h2', {}, tile('tabs', COLORS[i % COLORS.length]), name), ids.length > 1 && bulk('ทั้งหมวด', ids)),
      ids.map((id) => { const note = h('small'), sub = id.includes('/'), row = h('div', { class: 'tabrow' + (sub ? ' sub' : '') }, h('div', {}, h('span', {}, sub ? by[id].split(' › ').pop() : by[id]), note), segment(s.id + ':' + id, by[id], LEVELS, '', (v) => set([id], v), !edit)); rows.push({ id, row, note }); return row; })))),
    edit && bar.node, h('p', { class: 'note' }, 'เป็นการกั้นที่หน้าจอ ไฟล์ข้อมูลสรุปที่เผยแพร่แล้วยังเปิดอ่านได้'));
  paint();
  return node;
}

/* ---------- ประวัติ ---------- */
const EVENT = {
  login: ['เข้าสู่ระบบ', 'user', 'green', 'access'], denied: ['ไม่มีสิทธิ์เข้าเว็บ', 'ban', 'red', 'access'], lock: ['พักบัญชี', 'userLock', 'red', 'access'], enter: ['เข้าดูเว็บในฐานะผู้ดูแล', 'eye', 'indigo', 'access'], forgot: ['ขอรหัสผ่านใหม่', 'mail', 'orange', 'access'], password: ['เปลี่ยนรหัสผ่าน', 'key', 'orange', 'access'], totp_on: ['เปิด 2 ชั้น', 'shield', 'green', 'access'], totp_off: ['ปิด 2 ชั้น', 'shield', 'orange', 'access'],
  register: ['ลงทะเบียน', 'user', 'blue', 'users'], approve: ['อนุมัติ', 'userOk', 'green', 'users'], disable: ['ปิดใช้งานบัญชี', 'ban', 'orange', 'users'], delete: ['ลบบัญชี', 'trash', 'red', 'users'], unlock: ['ปลดล็อก', 'unlock', 'teal', 'users'], reset2fa: ['รีเซ็ต 2 ชั้น', 'phone', 'violet', 'users'], temppass: ['ส่งรหัสชั่วคราว', 'mail', 'orange', 'users'], sites: ['ตั้งสิทธิ์เว็บ', 'globe', 'green', 'users'], totp_mode: ['ตั้ง 2 ชั้นรายคน', 'shield', 'violet', 'users'], role: ['เปลี่ยนระดับผู้ใช้', 'shield', 'pink', 'users'],
  create: ['เพิ่มผู้ใช้', 'userAdd', 'blue', 'users'], edit: ['แก้ไขข้อมูลผู้ใช้', 'pen', 'teal', 'users'], signout: ['ออกจากระบบทุกเครื่อง', 'out', 'orange', 'users'],
  site: ['แก้สถานะเว็บ', 'globe', 'teal', 'sites'],
  policy: ['แก้นโยบาย', 'lock', 'violet', 'system'], import: ['นำเข้าจากระบบเดิม', 'move', 'blue', 'system'], backup: ['สำรองข้อมูล', 'copy', 'teal', 'system'], golive: ['สลับมาใช้ CMS', 'play', 'green', 'system'], rollback: ['ย้อนกลับระบบเดิม', 'undo', 'red', 'system'], parallel: ['กลับโหมดคู่ขนาน', 'flask', 'orange', 'system']
};
const ev = (a) => EVENT[a] || [a, 'info', 'gray', 'system'];
function auditList(rows) {
  if (!rows.length) return empty('history', 'ยังไม่มีประวัติ');
  return h('ul', { class: 'events' }, rows.map(([at, actor, action, target, site, detail]) => { const [name, ic, color] = ev(action); return h('li', {}, tile(ic, color), h('div', {}, h('b', {}, name, site && chip(siteName(site), 'gray')), target && target !== actor && h('span', {}, target), detail && h('span', { class: 'detail' }, detail), h('small', {}, `${actor} · ${thai(at)}`))); }));
}
export function audit() {
  const out = h('div'), rows = () => S.data.audit.filter((r) => (S.auditTab === 'all' || ev(r[2])[3] === S.auditTab) && (!S.auditQ || [...r, ev(r[2])[0], siteName(r[4])].join(' ').toLowerCase().includes(S.auditQ.toLowerCase())));
  const draw = () => out.replaceChildren(auditList(rows()));
  const count = (k) => S.data.audit.filter((r) => ev(r[2])[3] === k).length;
  draw();
  return [tabsBar('หมวดประวัติ', [['all', 'ทั้งหมด', S.data.audit.length, 'list'], ['users', 'ผู้ใช้', count('users'), 'users'], ['access', 'การเข้าใช้', count('access'), 'key'], ['sites', 'เว็บไซต์', count('sites'), 'globe'], ['system', 'ระบบ', count('system'), 'db']], S.auditTab, (k) => { S.auditTab = k; redraw(); }),
    h('section', { class: 'card flat' }, h('div', { class: 'filters' }, h('label', { class: 'search' }, icon('search'), h('input', { type: 'search', placeholder: 'ค้นหาผู้ทำ บัญชี เว็บ หรือรายละเอียด', 'aria-label': 'ค้นหาประวัติ', value: S.auditQ, oninput: (e) => { S.auditQ = e.target.value; draw(); } })),
      button('ส่งออก CSV', { kind: 'soft', ic: 'down', onclick: () => csv('audit.csv', [['เวลา', 'ผู้ทำ', 'เหตุการณ์', 'บัญชี', 'เว็บ', 'รายละเอียด']].concat(rows().map((r) => [r[0], r[1], ev(r[2])[0], r[3], r[4] && siteName(r[4]), r[5]]))) })), out, h('p', { class: 'note' }, 'แสดง 300 รายการล่าสุด ดูย้อนหลังมากกว่านี้ได้ในแท็บ AUDIT ของ Google Sheet'))];
}

/* ---------- ตั้งค่า ---------- */
export function security() {
  const p = { ...S.data.policy }, edit = can('policy.manage');
  const num = (key, label, min, max, unit) => h('label', { class: 'field small' }, h('span', {}, label), h('span', { class: 'unit' }, h('input', { type: 'number', min: String(min), max: String(max), value: String(p[key]), disabled: !edit, oninput: (e) => { p[key] = Number(e.target.value); } }), unit), h('small', { class: 'hint' }, `ตั้งได้ ${min} ถึง ${max}`));
  return [h('div', { class: 'cards2' },
    card('shield', 'violet', 'ยืนยันตัวตน 2 ชั้นของสมาชิก', segment('totp', 'ค่ารวม 2 ชั้น', [[false, 'ให้เลือกเอง', 'orange'], [true, 'บังคับทุกคน', 'green']], p.totp_required, (v) => { p.totp_required = v; }, !edit), h('p', { class: 'note' }, 'เปลี่ยนค่านี้แล้วค่ารายคนทั้งหมดจะกลับเป็น "ตามค่ารวม" ส่วนผู้ดูแลทุกคนบังคับ 2 ชั้นเสมอ')),
    card('userLock', 'red', 'การพักบัญชีเมื่อใส่รหัสผิด', h('div', { class: 'row wrap' }, num('lock_max', 'ผิดได้', 3, 10, 'ครั้ง'), num('lock_minutes', 'พักนาน', 3, 60, 'นาที')))),
  edit ? h('div', { class: 'row end' }, button('บันทึกนโยบาย', { kind: 'primary', ic: 'save', onclick: async () => {
    const flip = p.totp_required !== S.data.policy.totp_required;
    if (!await confirmBox({ title: 'บันทึกนโยบายความปลอดภัย', text: flip ? 'ค่า 2 ชั้นรายคนทั้งหมดจะถูกล้าง' + (p.totp_required ? ' และสมาชิกที่ยังไม่ตั้งแอปจะต้องเข้าสู่ระบบใหม่' : '') : '', ic: 'lock' })) return;
    if (await act('admin.policy.save', p, 'บันทึกนโยบายแล้ว')) redraw();
  } })) : h('p', { class: 'note' }, 'เฉพาะเจ้าของระบบแก้นโยบายได้'),
  S.data.mode !== 'live' && h('p', { class: 'alert' }, icon('info'), h('span', {}, 'ตอนสลับระบบ ค่านโยบายจากระบบสมาชิกเดิมจะแทนค่าในหน้านี้'))];
}
export function migrate() {
  if (!can('system.manage')) return empty('lock', 'เฉพาะเจ้าของระบบเปิดหน้านี้ได้');
  const d = S.data, live = d.mode === 'live', r = S.report;
  const step = (n, t, x) => h('li', {}, h('span', { class: 'num' }, String(n)), h('div', {}, h('b', {}, t), h('small', {}, x)));
  return [h('div', { class: 'cards2' },
    card('compare', 'blue', 'เทียบกับระบบสมาชิกเดิม', h('p', {}, live ? 'ใช้ CMS เป็นระบบจริงแล้ว ใช้ดูว่าต่างจากชีตเดิมเท่าใดก่อนย้อนกลับ' : 'นำเข้าจะแทนข้อมูลบัญชีใน CMS ด้วยค่าจากระบบเดิม ชีตเดิมถูกอ่านอย่างเดียว'),
      !d.ready.legacy && h('p', { class: 'alert' }, icon('warn'), h('span', {}, 'ยังไม่ได้ใส่ LEGACY_SHEET_ID ใน Script Properties')),
      h('div', { class: 'row wrap' }, button('เทียบข้อมูล', { kind: 'primary', ic: 'compare', disabled: !d.ready.legacy, onclick: async () => { const x = await act('admin.legacy.compare'); if (x) { S.report = x.report; redraw(); } } }),
        !live && button('นำเข้าบัญชีเดิม', { kind: 'soft', ic: 'move', disabled: !d.ready.legacy, onclick: async () => {
          if (!await confirmBox({ title: 'นำเข้าบัญชีจากระบบเดิม', text: 'การแก้ไขบัญชีที่ทดลองใน CMS จะถูกแทนด้วยค่าจากระบบเดิม บทบาทผู้ดูแลยังคงอยู่', ic: 'move' })) return;
          const x = await act('admin.legacy.import', {}, 'นำเข้าแล้ว'); if (x) { S.report = x.report; redraw(); } } })),
      r && h('div', { class: 'report' }, h('div', { class: 'chips' }, chip(`ระบบเดิม ${r.legacy}`, 'blue'), chip(`ตรงกัน ${r.same}`, 'green'), chip(`ต่างกัน ${r.diff.length}`, r.diff.length ? 'red' : 'gray'), chip(`ขาดใน CMS ${r.missing.length}`, r.missing.length ? 'red' : 'gray'), chip(`มีเฉพาะใน CMS ${r.only_cms.length}`, r.only_cms.length ? 'orange' : 'gray')),
        h('ul', { class: 'lines' }, r.diff.map((x) => h('li', {}, `${x.email} ต่างที่ ${x.fields.join(', ')}`)), r.missing.map((x) => h('li', {}, `${x} ยังไม่มีใน CMS`)), r.only_cms.map((x) => h('li', {}, `${x} มีเฉพาะใน CMS`))), h('small', {}, 'ตรวจเมื่อ ' + thai(r.at)))),
    card('copy', 'teal', 'สำรองข้อมูล', h('p', {}, 'ทำสำเนา Google Sheet ของ CMS ไว้ใน Google Drive ของเจ้าของระบบ'), button('สำรองตอนนี้', { kind: 'primary', ic: 'copy', onclick: async () => { const x = await act('admin.backup', {}, 'สำรองแล้ว'); if (x) window.open(x.url, '_blank', 'noopener'); } }), h('p', { class: 'note' }, 'สำเนามีข้อมูลสมาชิก ห้ามแชร์'))),
  card('move', 'orange', live ? 'ขั้นตอนย้อนกลับระบบเดิม' : 'ขั้นตอนสลับระบบจริง', h('ol', { class: 'steps' }, live ? [
    step(1, 'CMS: รัน rollbackExport()', 'หยุดรับการแก้ไข สำรอง แล้วส่งบัญชีล่าสุดกลับชีตเดิม'), step(2, 'ระบบสมาชิกเดิม: รัน cmsBack()', 'ล็อกอินกลับไปใช้ระบบเดิม'), step(3, 'หลังบ้านข้อมูลเดิม: รัน cmsSitesOn()', 'อ่านสถานะเว็บล่าสุด แล้วเปิดหน้าเปิด-ปิดเว็บเดิม'), step(4, 'CMS: รัน backToParallel()', 'CMS กลับเป็นโหมดคู่ขนาน')]
    : [step(1, 'หลังบ้านข้อมูลเดิม: รัน cmsSitesOff()', 'ปิดหน้าเปิด-ปิดเว็บเดิม ไม่ให้เขียนค่าทับกัน'), step(2, 'ระบบสมาชิกเดิม: รัน cmsFreeze()', 'หยุดรับการแก้ไขชั่วคราว'), step(3, 'CMS: รัน goLive()', 'ตรวจ PEPPER สำรอง นำเข้ารอบสุดท้าย และเทียบทุกบัญชี ไม่ผ่านจะหยุดเอง'), step(4, 'ระบบสมาชิกเดิม: รัน cmsForward()', 'ส่งต่อล็อกอินมา CMS โดยเว็บเดิมใช้ URL เดิม')]), h('p', { class: 'note' }, 'ทุกขั้นรันจากตัวแก้ไข Apps Script โดยเจ้าของสคริปต์ รายละเอียดอยู่ในคู่มือสลับระบบ'))];
}
export function account() {
  const me = S.data.me, msg = h('p', { class: 'msg', role: 'alert' });
  const f = h('form', { onsubmit: (e) => { e.preventDefault(); save.click(); } }, h('label', { class: 'field' }, h('span', {}, 'รหัสผ่านเดิม'), h('input', { type: 'password', name: 'oldPassword', required: true, maxlength: '64', autocomplete: 'current-password' })), newPassword('รหัสผ่านใหม่'), msg);
  const save = button('เปลี่ยนรหัสผ่าน', { kind: 'primary', ic: 'key', onclick: async () => {
    if (!f.reportValidity()) return;
    const q = Object.fromEntries(new FormData(f)); msg.className = 'msg';
    if (q.again !== q.password) { msg.textContent = 'รหัสผ่านทั้งสองช่องไม่ตรงกัน'; return; }
    try { const r = await call('change', { oldPassword: q.oldPassword, password: q.password }); f.reset(); msg.className = 'msg good'; msg.textContent = r.message + ' เครื่องอื่นออกจากระบบแล้ว'; } catch (e) { msg.textContent = e.message; }
  } });
  f.append(save);
  return h('div', { class: 'cards2' }, card('me', 'blue', full(me), h('dl', {}, [['อีเมล', me.email], ['ระดับ', roleName(me.role)], ['ตำแหน่ง', me.position], ['หน่วยงาน', me.org], ['2 ชั้น', 'เปิดอยู่ (บังคับสำหรับผู้ดูแล)'], ['เข้าใช้ล่าสุด', thai(me.last_login)]].flatMap(([k, v]) => [h('dt', {}, k), h('dd', {}, v || 'N/A')])), h('p', { class: 'note' }, 'การเข้าใช้หมดอายุใน 8 ชั่วโมง หรือเมื่อปิดแท็บ')), card('key', 'orange', 'เปลี่ยนรหัสผ่าน', h('p', {}, 'รหัสนี้ใช้กับทุกเว็บที่ใช้บัญชีเดียวกัน'), f));
}
