import { ICON_GROUPS } from './icons.js';
/* ชิ้นส่วนหน้าจอ: สร้างด้วย textContent เท่านั้น ข้อมูลผู้ใช้จึงแทรก HTML ไม่ได้ */
export function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'style') for (const [p, x] of Object.entries(v)) e.style.setProperty(p, x);
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(3).filter((x) => x !== null && x !== undefined && x !== false));
  return e;
}
/* ไอคอน Font Awesome Solid (รหัสอักขระ) */
const FA = { chart: 'f200', users: 'f0c0', clock: 'f4fd', shield: 'f505', globe: 'f0ac', tabs: 'f0db', heart: 'f21e', money: 'f571', history: 'f1da', lock: 'f3ed', move: 'f362', me: 'f2bd',
  menu: 'f0c9', grip: 'f58e', plus: '2b', chevron: 'f078', eyeOff: 'f070', folder: 'f07b', code: 'f121', box: 'f187', grid: 'f009', table: 'f0ce', paste: 'f0ea', star: 'f005', book: 'f02d', flag: 'f024', calendar: 'f133', line: 'f201', bars: 'f080', clipboard: 'f328', gear: 'f013', steth: 'f0f1', pills: 'f484', syringe: 'f48e', baby: 'f77c', tooth: 'f5c9', ambulance: 'f0f9', building: 'f1ad', home: 'f015', bell: 'f0f3', comment: 'f075', video: 'f03d', school: 'f549', laptop: 'f109', crown: 'f521', pen: 'f304', userAdd: 'f234', refresh: 'f2f1', out: 'f2f5', link: 'f35d', check: 'f00c', x: 'f00d', trash: 'f2ed', key: 'f084', phone: 'f3cf', unlock: 'f09c', search: 'f002', eye: 'f06e', warn: 'f071', info: 'f05a',
  ok: 'f058', user: 'f007', userOk: 'f4fc', userLock: 'f502', ban: 'f05e', save: 'f0c7', undo: 'f0e2', down: 'f019', collapse: 'f100', mail: 'f0e0', scale: 'f24e', db: 'f1c0', play: 'f04b', pause: 'f04c', hospital: 'f0f8', map: 'f279', file: 'f570', next: 'f054', flask: 'f0c3', copy: 'f0c5', compare: 'f0ec', list: 'f03a' };
for (const [, , list] of ICON_GROUPS) for (const [n, code] of list) FA[n] = code;
export const icon = (name) => h('i', { class: 'fa', 'aria-hidden': 'true' }, String.fromCharCode(parseInt(FA[name] || FA.list, 16)));
export const tile = (name, color) => h('span', { class: 'tile t-' + color }, icon(name));

export function button(label, opts = {}) {
  const { kind = '', ic, onclick, ...rest } = opts;
  const b = h('button', { type: 'button', class: 'btn ' + kind, ...rest }, ic && icon(ic), h('span', {}, label));
  // กันกดซ้ำระหว่างรอเซิร์ฟเวอร์
  if (onclick) b.addEventListener('click', async (e) => {
    if (b.classList.contains('busy')) return;
    b.classList.add('busy'); b.setAttribute('aria-busy', 'true');
    try { await onclick(e); } finally { b.classList.remove('busy'); b.removeAttribute('aria-busy'); }
  });
  return b;
}
export function toast(text, bad) {
  const t = h('div', { class: 'toast' + (bad ? ' bad' : '') }, icon(bad ? 'warn' : 'ok'), h('span', {}, text));
  const box = document.getElementById('toasts'); box.append(t); while (box.children.length > 3) box.firstChild.remove(); // ไม่ให้บังหน้าจอ
  setTimeout(() => t.remove(), bad ? 8000 : 4500);
}
/** กล่องยืนยัน คืน true เมื่อกดยืนยัน */
export function confirmBox({ title, text, lines = [], yes = 'ยืนยัน', danger, ic = 'info' }) {
  return new Promise((resolve) => {
    const d = h('dialog', { class: 'box', 'aria-label': title },
      tile(danger ? 'warn' : ic, danger ? 'red' : 'blue'), h('h2', {}, title), text && h('p', {}, text),
      lines.length > 0 && h('ul', { class: 'lines' }, lines.slice(0, 12).map((l) => h('li', {}, l)), lines.length > 12 && h('li', {}, `และอีก ${lines.length - 12} รายการ`)),
      h('div', { class: 'row end' }, button('ยกเลิก', { kind: 'soft', onclick: () => d.close() }), button(yes, { kind: danger ? 'danger' : 'primary', onclick: () => d.close('yes') })));
    d.addEventListener('close', () => { resolve(d.returnValue === 'yes'); d.remove(); });
    document.body.append(d); d.showModal();
  });
}
const MONTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
/** เวลาไทยจากเซิร์ฟเวอร์ (yyyy-MM-dd HH:mm:ss หรือ ISO +07:00) เป็น วัน เดือน ปี พ.ศ. */
export function thai(v) {
  const m = /^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d:\d\d))?/.exec(v || '');
  return m ? `${+m[3]} ${MONTH[m[2] - 1]} ${+m[1] + 543}${m[4] ? ' ' + m[4] + ' น.' : ''}` : 'N/A';
}
export function csv(name, rows) {
  const cell = (v) => { v = String(v ?? ''); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; };
  const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }));
  h('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
/** ปุ่มเลือกหนึ่งค่าแบบแถบ */
export function segment(name, label, options, value, onchange, disabled) {
  return h('span', { class: 'seg', role: 'radiogroup', 'aria-label': label }, options.map(([v, text, color]) =>
    h('label', { class: 'o-' + (color || 'blue') }, h('input', { type: 'radio', name, value: v, checked: v === value, disabled: !!disabled, onchange: () => onchange(v) }), h('span', {}, text))));
}
export function toggle(label, checked, onchange, disabled) {
  return h('label', { class: 'switch' }, h('input', { type: 'checkbox', role: 'switch', checked, disabled: !!disabled, 'aria-label': label, onchange: (e) => onchange(e.target.checked) }), h('span', {}));
}

/* ไอคอนและสีที่เลือกใช้กับเว็บและเมนูได้ */
export const COLORS = ['blue', 'indigo', 'violet', 'pink', 'red', 'orange', 'amber', 'green', 'teal', 'gray'];
/** ตัวเลือกไอคอนและสี คืน {node, value()} */
const iconLabel = (name) => { for (const [, , list] of ICON_GROUPS) for (const [n, , th] of list) if (n === name) return th; return name; };
/** เลือกสีและไอคอน: ไอคอนแบ่งเป็นหมวด กดหมวดเพื่อดูเฉพาะหมวดนั้น หรือพิมพ์ค้นหาไทย/อังกฤษ */
export function lookPicker(ic, color) {
  let now = [ic, color], group = '';
  const swatches = COLORS.map((c) => h('button', { type: 'button', class: 'swatch t-' + c, 'data-v': c, 'aria-label': 'สี ' + c, onclick: () => { now[1] = c; mark(); } }));
  const show = h('div', { class: 'look-now' }), box = h('div', { class: 'icon-box', tabindex: '0', role: 'group', 'aria-label': 'ไอคอน' });
  const find = h('input', { type: 'search', 'aria-label': 'ค้นหาไอคอน', placeholder: 'ค้นหาไอคอน เช่น เงิน วัคซีน รถ', autocomplete: 'off', oninput: () => { group = ''; draw(); }, onkeydown: (e) => { if (e.key === 'Enter') e.preventDefault(); } });
  const groups = [['', 'ทั้งหมด', 'grid'], ...ICON_GROUPS.map(([t, face]) => [t, t, face])].map(([v, t, face]) => h('button', { type: 'button', 'data-v': v, onclick: () => { group = v; find.value = ''; draw(); } }, icon(face), h('span', {}, t)));
  const press = (b, on) => b.setAttribute('aria-pressed', String(on));
  const mark = () => {
    swatches.forEach((b) => press(b, b.dataset.v === now[1]));
    box.querySelectorAll('button').forEach((b) => { const on = b.dataset.v === now[0]; press(b, on); b.firstChild.className = 'tile t-' + (on ? now[1] : 'gray'); });
    show.replaceChildren(tile(...now), h('span', {}, h('small', {}, 'ที่เลือกไว้'), h('b', {}, iconLabel(now[0]))));
  };
  const draw = () => {
    const q = find.value.trim().toLowerCase();
    const list = ICON_GROUPS.filter(([t]) => !group || t === group).map(([t, , l]) => [t, l.filter(([n, , th]) => !q || (n + ' ' + th + ' ' + t).toLowerCase().includes(q))]).filter(([, l]) => l.length);
    groups.forEach((b) => press(b, b.dataset.v === group));
    box.replaceChildren(...(list.length ? list.flatMap(([t, l]) => [h('h4', {}, t), h('div', { class: 'icons' }, l.map(([n, , th]) => h('button', { type: 'button', 'data-v': n, title: th, 'aria-label': 'ไอคอน ' + th, onclick: () => { now[0] = n; mark(); } }, tile(n, 'gray'))))]) : [h('p', { class: 'note' }, 'ไม่พบไอคอนที่ค้นหา ลองคำอื่น')]));
    box.scrollTop = 0; mark();
  };
  const node = h('div', { class: 'look' }, h('div', { class: 'look-top' }, show, h('div', { class: 'swatches', role: 'group', 'aria-label': 'สี' }, swatches)), find, h('div', { class: 'icon-groups', role: 'group', 'aria-label': 'หมวดไอคอน' }, groups), box);
  draw();
  return { node, value: () => ({ icon: now[0], color: now[1] }) };
}
export const grip = (label) => h('button', { type: 'button', class: 'grip', 'aria-label': `ลากเพื่อย้าย ${label} หรือกดลูกศรขึ้นลง`, title: 'ลากเพื่อย้าย' }, icon('grip'));
/** ลากสลับตำแหน่งด้วยเมาส์หรือนิ้ว และปุ่มลูกศร
 * root มีกล่องรับ [data-drop] ลูกตรงของกล่องคือรายการที่มี .grip; accept(กล่อง, รายการ) บอกว่าวางได้ไหม; done() ถูกเรียกเมื่อตำแหน่งเปลี่ยน */
export function sortable(root, done, accept = () => true) {
  const drops = (item) => [root, ...root.querySelectorAll('[data-drop]')].filter((d) => d.hasAttribute('data-drop') && !item.contains(d) && accept(d, item));
  const itemOf = (g) => { let e = g; while (e && !(e.parentElement && e.parentElement.hasAttribute('data-drop'))) e = e.parentElement; return e; };
  root.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('.grip'); if (!g || e.button) return;
    const item = itemOf(g), from = item.parentElement, next = item.nextSibling, ok = drops(item); let last = e, moving = true;
    e.preventDefault(); item.classList.add('dragging'); document.body.classList.add('is-dragging');
    const place = () => {
      const at = document.elementFromPoint(last.clientX, last.clientY); let box = at && at.closest('[data-drop]');
      while (box && !ok.includes(box)) box = box.parentElement && box.parentElement.closest('[data-drop]');
      if (!box || !root.contains(box)) return;
      const over = [...box.children].find((c) => c !== item && c.contains(at));
      if (!over) { if (!box.children.length || (item.parentElement !== box && !box.contains(item))) box.append(item); return; }
      const r = over.getBoundingClientRect(), flow = getComputedStyle(box).display === 'grid' && r.width < box.clientWidth * .7;
      const after = flow ? last.clientX > r.left + r.width / 2 : last.clientY > r.top + r.height / 2, ref = after ? over.nextSibling : over;
      if (ref !== item && !(ref === item.nextSibling && item.parentElement === box)) box.insertBefore(item, ref);
    };
    const roll = () => { if (!moving) return; const y = last.clientY, d = y < 90 ? -12 : y > innerHeight - 60 ? 12 : 0; if (d) { const sc = root.closest('dialog') || window; sc.scrollBy(0, d); place(); } requestAnimationFrame(roll); };
    const move = (x) => { last = x; place(); };
    const end = (cancel) => {
      moving = false; removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', stop); removeEventListener('keydown', esc, true);
      item.classList.remove('dragging'); document.body.classList.remove('is-dragging');
      if (cancel) from.insertBefore(item, next); else if (item.parentElement !== from || item.nextSibling !== next) done(item);
    };
    const up = () => end(false), stop = () => end(true), esc = (k) => { if (k.key === 'Escape') { k.preventDefault(); k.stopPropagation(); end(true); } };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', stop); addEventListener('keydown', esc, true); requestAnimationFrame(roll);
  });
  root.addEventListener('keydown', (e) => {
    const g = e.target.closest('.grip'), dir = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!g || !dir) return;
    e.preventDefault();
    const item = itemOf(g), box = item.parentElement, near = dir < 0 ? item.previousElementSibling : item.nextElementSibling;
    if (near) box.insertBefore(item, dir < 0 ? near : near.nextSibling);
    else { const all = drops(item), to = all[all.indexOf(box) + dir]; if (!to) return; if (dir < 0) to.append(item); else to.prepend(item); }
    done(item); 
  });
}
