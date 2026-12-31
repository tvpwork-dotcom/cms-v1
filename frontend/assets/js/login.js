import { h, icon, tile, button, toast } from './ui.js';
import { post, token, config } from './api.js';

const RULE = 'ยาว 8 ตัวขึ้นไป มีตัวอักษรอังกฤษตัวใหญ่อย่างน้อย 1 ตัว ตัวเล็กอย่างน้อย 1 ตัว และตัวเลขอย่างน้อย 6 ตัว';
const PATTERN = '(?=.*[A-Z])(?=.*[a-z])(?=(?:[^0-9]*[0-9]){6})[A-Za-z0-9]{8,64}';
const field = (name, label, attrs) => h('label', { class: 'field' }, h('span', {}, label), h('input', { name, required: true, ...attrs }));
export const newPassword = (label) => [
  field('password', label, { type: 'password', maxlength: '64', pattern: PATTERN, autocomplete: 'new-password' }), h('small', { class: 'hint' }, RULE),
  field('again', 'ยืนยันรหัสผ่านใหม่', { type: 'password', maxlength: '64', autocomplete: 'new-password' })];
const code = () => field('code', 'รหัส 6 หลัก', { inputmode: 'numeric', pattern: '[0-9]{6}', maxlength: '6', autocomplete: 'one-time-code', class: 'code' });

export function loginPage(root, done, message, resetToken = '') {
  let pending = null, ticket = '';
  const card = h('div', { class: 'login-card' });
  const steps = {
    login: () => ['user', 'blue', 'เข้าสู่ระบบ', 'สำหรับผู้ดูแลระบบ ใช้บัญชีสมาชิกเดิม', [
      field('email', 'อีเมล', { type: 'email', maxlength: '254', autocomplete: 'username' }),
      field('password', 'รหัสผ่าน หรือรหัสชั่วคราวจากอีเมล', { type: 'password', maxlength: '64', autocomplete: 'current-password' })], 'เข้าสู่ระบบ', ['forgot', 'ลืมรหัสผ่าน']],
    totp: () => ['phone', 'violet', 'ยืนยันตัวตนขั้นที่ 2', 'เปิดแอป Google Authenticator แล้วกรอกรหัส 6 หลัก', [code()], 'ยืนยันรหัส', ['login', 'กลับไปเข้าสู่ระบบ']],
    setup: (r) => ['shield', 'teal', 'ตั้งค่า Google Authenticator', 'ผู้ดูแลทุกคนต้องใช้ 2 ชั้น สแกน QR ในแอป แล้วกรอกรหัส 6 หลัก', [qr(r), code()], 'ยืนยันรหัส', ['login', 'กลับไปเข้าสู่ระบบ']],
    newpassword: () => ['key', 'orange', 'ตั้งรหัสผ่านใหม่', 'ต้องตั้งรหัสใหม่ก่อนเข้าใช้', newPassword('รหัสผ่านใหม่'), 'บันทึกและเข้าใช้', ['login', 'กลับไปเข้าสู่ระบบ']],
    forgot: () => ['mail', 'pink', 'ลืมรหัสผ่าน', 'ระบบจะส่งลิงก์ตั้งรหัสใหม่ พร้อมรหัสชั่วคราว ไปที่อีเมลของบัญชี', [field('email', 'อีเมล', { type: 'email', maxlength: '254', autocomplete: 'username' })], 'ส่งลิงก์ทางอีเมล', ['login', 'กลับไปเข้าสู่ระบบ']],
    reset: () => ['key', 'orange', 'ตั้งรหัสผ่านใหม่', 'ลิงก์จากอีเมลใช้ได้ครั้งเดียว ภายใน 30 นาที', newPassword('รหัสผ่านใหม่'), 'บันทึกรหัสผ่านใหม่', ['forgot', 'ขอลิงก์ใหม่']]
  };
  /* QR วาดในเครื่อง ไม่ส่งรหัสลับออกไปที่อื่น */
  function qr(r) {
    const q = window.qrcode(0, 'M'); q.addData(r.uri); q.make();
    return h('div', { class: 'qr' }, h('img', { src: q.createDataURL(5, 8), alt: 'QR สำหรับ Google Authenticator' }),
      h('small', {}, 'สแกนไม่ได้ ให้พิมพ์รหัสตั้งค่านี้ในแอป'), h('code', {}, r.secret.replace(/(.{4})/g, '$1 ').trim()));
  }
  function show(name, text, good, reply) {
    if (name === 'login') pending = null;
    const [ic, color, title, sub, fields, go, link] = steps[name](reply);
    const msg = h('p', { class: 'msg' + (good ? ' good' : ''), role: 'alert' }, text || '');
    const btn = h('button', { type: 'submit', class: 'btn primary wide' }, h('span', {}, go));
    const form = h('form', { onsubmit: async (e) => {
      e.preventDefault();
      if (btn.disabled) return;
      const q = Object.fromEntries(new FormData(form));
      if ('again' in q) { if (q.again !== q.password) { msg.className = 'msg'; msg.textContent = 'รหัสผ่านทั้งสองช่องไม่ตรงกัน'; return; } delete q.again; }
      btn.disabled = true; btn.classList.add('busy');
      try { await submit(name, q, msg); } catch (err) { msg.className = 'msg'; msg.textContent = err.message; }
      btn.disabled = false; btn.classList.remove('busy');
    } }, fields, msg, btn);
    card.replaceChildren(tile(ic, color), h('h1', {}, title), h('p', { class: 'sub' }, sub), form, h('button', { type: 'button', class: 'linkish', onclick: () => show(link[0]) }, link[1]));
    card.querySelector('input').focus();
  }
  async function submit(name, q, msg) {
    if (name === 'forgot') { const r = await post({ action: 'forgot', mode: 'temp', site: 'cms', ...q }); return r.ok ? show('login', 'ถ้าอีเมลนี้มีบัญชีที่ใช้งานได้ ระบบส่งลิงก์ตั้งรหัสใหม่และรหัสชั่วคราวให้แล้ว ใช้ได้ 30 นาที', true) : (msg.textContent = r.message); }
    if (name === 'reset') { const r = await post({ action: 'reset', token: resetToken, ...q }); return r.ok ? show('login', r.message, true) : (msg.className = 'msg', msg.textContent = r.message); }
    const body = name === 'newpassword' ? { action: 'newpassword', ticket, site: 'cms', ...q } : { action: 'login', site: 'cms', ...pending, ...q };
    const r = await post(body);
    if (r.ok) { token.set(r.session); pending = null; return done(); }
    if (r.need === 'newpassword') { ticket = r.ticket; pending = null; return show('newpassword', '', true); }
    if (r.need === 'login') return show('login', r.message);
    if ((r.need === 'totp' || r.need === 'setup') && name === 'login') { pending = { email: q.email, password: q.password }; return show(r.need, '', true, r); }
    msg.className = 'msg'; msg.textContent = r.message;
  }
  const point = (ic, color, t) => h('li', {}, tile(ic, color), h('span', {}, t));
  document.title = config.name;
  root.replaceChildren(h('main', { class: 'login' },
    h('section', { class: 'login-art' }, h('div', { class: 'logo big' }, h('img', { src: 'assets/icon.svg', alt: '' })), h('h2', {}, config.name),
      h('p', {}, config.tagline),
      h('ul', {}, point('users', 'violet', 'ผู้ใช้และสิทธิ์เข้าเว็บ'), point('globe', 'green', 'เปิด-ปิดเว็บและแท็บ'), point('history', 'orange', 'ประวัติทุกการเปลี่ยนแปลง')),
      h('small', {}, 'พัฒนาโดย กลุ่มงานประกันสุขภาพยุทธศาสตร์ โรงพยาบาลแม่สะเรียง')),
    h('section', { class: 'login-side' }, card)));
  if (!config.apiUrl) return card.replaceChildren(tile('info', 'orange'), h('h1', {}, 'ยังไม่ได้เชื่อมต่อหลังบ้าน'), h('p', { class: 'sub' }, 'ใส่ URL ของ Apps Script ในไฟล์ config.js ช่อง apiUrl ตามคู่มือติดตั้ง'));
  show(resetToken ? 'reset' : 'login', message);
}
