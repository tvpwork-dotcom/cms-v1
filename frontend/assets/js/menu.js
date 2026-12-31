import { h, icon, tile, button, toast, confirmBox, lookPicker, grip, sortable } from './ui.js';
import { S, act, form, redraw, card } from './pages.js';

/* จัดการเมนูซ้าย: หมวด > เมนู > เมนูย่อย เมนูซ้ายแสดงฉบับที่กำลังแก้ทันที แต่คนอื่นเห็นหลังกดบันทึก */
let standard = [], pages = {};
export const setStandard = (menu, all) => { standard = menu; pages = all; };
const clone = (x) => JSON.parse(JSON.stringify(x));
export const currentMenu = () => S.menuDraft || S.data.menu || standard;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** แก้สำเนาแล้ววาดใหม่ */
function change(fn) {
  const next = clone(currentMenu()); fn(next);
  S.menuDraft = same(next, S.data.menu || standard) ? null : next; redraw();
}
const at = (menu, path) => path.reduce((o, i) => (Array.isArray(o) ? o[i] : o.items[i]), menu);
const listOf = (menu, path) => (path.length === 1 ? menu : at(menu, path.slice(0, -1)).items);
const used = (menu) => { const out = new Set(); const walk = (l) => l.forEach((m) => { if (m.page) out.add(m.page); if (m.items) walk(m.items); }); walk(menu); return out; };

function edit(title, m, isGroup, save) {
  const name = h('input', { value: m.name || '', required: true, maxlength: '60' }), url = h('input', { type: 'url', value: m.url || '', required: true, maxlength: '500', placeholder: 'https://', pattern: 'https://.*' }), look = !isGroup && lookPicker(m.icon, m.color);
  const f = h('form', { onsubmit: (e) => e.preventDefault() }, h('label', { class: 'field' }, h('span', {}, 'ชื่อที่แสดง'), name), m.type === 'link' && h('label', { class: 'field' }, h('span', {}, 'ลิงก์'), url), look && h('div', { class: 'field' }, h('span', {}, 'สีและไอคอน'), look.node));
  form(title, 'pen', 'pink', f, 'ตกลง', () => { if (!f.reportValidity()) return false; save({ name: name.value.trim(), ...(m.type === 'link' ? { url: url.value.trim() } : {}), ...(look ? look.value() : {}) }); return true; });
}
export function menuPage() {
  const menu = currentMenu(), root = h('div', { class: 'menu-edit', 'data-drop': 'root' });
  const tool = (ic, label, onclick, x) => h('button', { type: 'button', class: 'iconbtn', 'aria-label': label, title: label, onclick, ...x }, icon(ic));
  const tools = (m, path, isGroup) => {
    const key = m.page === 'menu', holds = m.items && used([m]).has('menu');
    return h('span', { class: 'row tools' }, tool('pen', 'แก้ไข ' + m.name, () => edit(isGroup ? 'แก้ไขหมวด' : 'แก้ไขเมนู', m, isGroup, (x) => change((n) => Object.assign(at(n, path), x)))),
      !key && !holds && tool(m.hidden ? 'eyeOff' : 'eye', (m.hidden ? 'แสดง ' : 'ซ่อน ') + m.name, () => change((n) => { const o = at(n, path); if (o.hidden) delete o.hidden; else o.hidden = true; }), { 'aria-pressed': String(!!m.hidden) }),
      !key && !holds && tool('trash', 'ลบ ' + m.name, async () => {
        const inside = m.items ? m.items.length : 0;
        if (inside && !await confirmBox({ title: `ลบ ${m.name}`, text: `จะลบเมนูข้างใน ${inside} รายการด้วย หน้าของระบบเพิ่มกลับได้จากส่วน "หน้าที่ไม่อยู่ในเมนู"`, yes: 'ลบ', danger: true })) return;
        change((n) => { listOf(n, path).splice(path[path.length - 1], 1); });
      }));
  };
  const row = (m, path) => {
    const e = h('div', { class: 'menu-row' + (m.hidden ? ' off' : ''), 'data-kind': m.type }, h('div', { class: 'menu-line' }, grip(m.name), tile(m.icon, m.color), h('div', { class: 'grow' }, h('b', {}, m.name), h('small', {}, m.type === 'page' ? 'หน้าของระบบ' + (pages[m.page] && pages[m.page].name !== m.name ? `: ${pages[m.page].name}` : '') : m.type === 'link' ? m.url : `เมนูย่อย ${m.items.length} รายการ`)), m.hidden && h('span', { class: 'chip c-gray' }, 'ซ่อนอยู่'), tools(m, path)),
      m.type === 'folder' && h('div', { class: 'menu-sub', 'data-drop': 'sub' }, m.items.map((x, i) => row(x, [...path, i]))));
    e.model = m; return e;
  };
  menu.forEach((g, i) => {
    const e = h('section', { class: 'card flat menu-group' + (g.hidden ? ' off' : ''), 'data-kind': 'group' }, h('div', { class: 'menu-line' }, grip(g.name), h('div', { class: 'grow' }, h('b', {}, g.name), h('small', {}, `หมวด · ${g.items.length} รายการ`)), g.hidden && h('span', { class: 'chip c-gray' }, 'ซ่อนอยู่'), tools(g, [i], true)),
      h('div', { class: 'menu-items', 'data-drop': 'items' }, g.items.map((m, j) => row(m, [i, j]))),
      h('div', { class: 'row wrap' }, button('เพิ่มลิงก์', { kind: 'ghost', ic: 'link', onclick: () => edit('เพิ่มลิงก์', { type: 'link', icon: 'link', color: 'teal' }, false, (x) => change((n) => n[i].items.push({ type: 'link', ...x }))) }), button('เพิ่มกลุ่มเมนูย่อย', { kind: 'ghost', ic: 'folder', onclick: () => edit('เพิ่มกลุ่มเมนูย่อย', { type: 'folder', icon: 'folder', color: 'amber' }, false, (x) => change((n) => n[i].items.push({ type: 'folder', ...x, items: [] }))) })));
    e.model = g; root.append(e);
  });
  sortable(root, () => {
    const read = (box) => [...box.children].map((e) => { const m = { ...e.model }, sub = e.querySelector(':scope > [data-drop]'); if (sub) m.items = read(sub); return m; });
    const next = read(root); change((n) => { n.splice(0, n.length, ...clone(next)); });
  }, (box, item) => { const k = item.dataset.kind, d = box.dataset.drop; return d === 'root' ? k === 'group' : k !== 'group' && !(d === 'sub' && k === 'folder'); });
  const free = Object.keys(pages).filter((p) => !used(menu).has(p)), dirty = !!S.menuDraft;
  const back = (p) => change((n) => { const home = n.find((g) => g.name === pages[p].group) || n[n.length - 1]; home.items.push({ type: 'page', page: p, name: pages[p].name, icon: pages[p].ic, color: pages[p].color }); });
  return [h('p', { class: 'note lead' }, 'ลากจุดหกจุดเพื่อสลับตำแหน่ง ย้ายข้ามหมวด หรือลากเข้าไปเป็นเมนูย่อย เมนูซ้ายจะแสดงตัวอย่างทันที'), root,
    h('div', { class: 'row wrap menu-more' }, button('เพิ่มหมวด', { kind: 'soft', ic: 'plus', onclick: () => edit('เพิ่มหมวด', {}, true, (x) => change((n) => n.push({ ...x, items: [] }))) }),
      S.data.menu && button('กลับเป็นเมนูมาตรฐาน', { kind: 'ghost', ic: 'undo', onclick: async () => { if (await confirmBox({ title: 'กลับเป็นเมนูมาตรฐาน', text: 'ชื่อ ลำดับ และลิงก์ที่เพิ่มไว้จะหายไปสำหรับทุกคน', yes: 'กลับเป็นมาตรฐาน', danger: true }) && await act('admin.menu.save', { menu: null, was: S.data.menu }, 'กลับเป็นเมนูมาตรฐานแล้ว')) { S.menuDraft = null; redraw(); } } })),
    free.length > 0 && card('eyeOff', 'gray', 'หน้าที่ไม่อยู่ในเมนู', h('div', { class: 'row wrap' }, free.map((p) => button(pages[p].name, { kind: 'soft', ic: 'plus', onclick: () => back(p) }))), h('p', { class: 'note' }, 'แตะเพื่อเพิ่มกลับเข้าเมนู')),
    h('div', { class: 'savebar' + (dirty ? ' dirty' : '') }, h('span', {}, icon(dirty ? 'warn' : 'ok'), dirty ? 'ยังไม่บันทึก ตอนนี้มีเฉพาะคุณที่เห็น' : 'ไม่มีการเปลี่ยนแปลง'), button('ยกเลิกที่แก้', { kind: 'soft', ic: 'undo', disabled: !dirty, onclick: () => { S.menuDraft = null; redraw(); } }),
      button('บันทึก', { kind: 'primary', ic: 'save', disabled: !dirty, onclick: async () => { if (await act('admin.menu.save', { menu: S.menuDraft, was: S.data.menu || null }, 'บันทึกเมนูแล้ว ทุกคนเห็นเมื่อโหลดใหม่')) { S.menuDraft = null; redraw(); } } })),
    h('p', { class: 'note' }, 'การซ่อนหรือลบเมนูเป็นการจัดหน้าจอ สิทธิ์การใช้งานยังเป็นไปตามระดับผู้ใช้')];
}
