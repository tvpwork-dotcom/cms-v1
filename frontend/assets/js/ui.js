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
  menu: 'f0c9', crown: 'f521', pen: 'f304', userAdd: 'f234', refresh: 'f2f1', out: 'f2f5', link: 'f35d', check: 'f00c', x: 'f00d', trash: 'f2ed', key: 'f084', phone: 'f3cf', unlock: 'f09c', search: 'f002', eye: 'f06e', warn: 'f071', info: 'f05a',
  ok: 'f058', user: 'f007', userOk: 'f4fc', userLock: 'f502', ban: 'f05e', save: 'f0c7', undo: 'f0e2', down: 'f019', collapse: 'f100', mail: 'f0e0', scale: 'f24e', db: 'f1c0', play: 'f04b', pause: 'f04c', hospital: 'f0f8', map: 'f279', file: 'f570', next: 'f054', flask: 'f0c3', copy: 'f0c5', compare: 'f0ec', list: 'f03a' };
export const icon = (name) => h('i', { class: 'fa', 'aria-hidden': 'true' }, String.fromCharCode(parseInt(FA[name], 16)));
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
  document.getElementById('toasts').append(t);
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
