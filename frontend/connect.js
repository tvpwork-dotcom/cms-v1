/* CMS-v1 connect: เชื่อมเว็บกับหลังบ้านกลางด้วยบรรทัดเดียว วางใน <head> ห้ามใช้ defer หรือ async
 *   <script src="https://cms-v1.datamindsets.net/connect.js" data-site="รหัสเว็บ" data-title="ชื่อเว็บ"></script>
 * ไฟล์นี้สร้างจาก tools/build-connect.js ห้ามแก้ตรงนี้ */
(function () {
'use strict';
var real = document.currentScript, base = real.src.replace(/connect\.js.*$/, ''), id = real.getAttribute('data-site') || '';
var API = 'https://script.google.com/macros/s/AKfycbyP-rOvNGORNplWKsaZxvxJO315iZZmKGcVoM4Yp-CLninEzX86a5AGq6FEBW-6L2BN/exec';
if (!API) { console.error('CMS connect: หลังบ้านยังไม่ได้ตั้งค่า'); return; }
if (!/^[a-z][a-z0-9-]{1,30}$/.test(id)) { console.error('CMS connect: ต้องใส่ data-site'); return; }
var FILES = { v2: 'maesariang-v2', v1: 'maesariang' }, file = 'site-status-' + (FILES[id] || id) + '.json';
// เปิดการเชื่อมต่อไว้ล่วงหน้า หน้าล็อกอินจึงตอบเร็วขึ้น
['https://script.google.com', 'https://script.googleusercontent.com', 'https://health-checkup-mhs70.datamindsets.net'].forEach(function (u) { var l = document.createElement('link'); l.rel = 'preconnect'; l.href = u; l.crossOrigin = ''; document.head.appendChild(l); });
var DEF = { status: 'https://health-checkup-mhs70.datamindsets.net/data/' + file + '|https://raw.githubusercontent.com/tvpwork-dotcom/health-checkup-2570/main/docs/data/' + file,
  auth: API, members: base, admin: base, toolbar: '.toolbar', auto: '' };
// ปุ่มมีหน้าตาพื้นฐานแม้เว็บไม่มีคลาส .btn (:where ไม่ทับสไตล์ของเว็บ)
var look = document.createElement('style'); look.textContent = ':where(#au-in,#au-out,#au-change){display:inline-flex;align-items:center;gap:7px;padding:9px 14px;border:1px solid #E2E8F0;border-radius:9px;background:#fff;color:#1E40AF;font:700 .88rem "Noto Sans Thai",sans-serif;cursor:pointer}'; document.head.appendChild(look);
var CMS_TAG = {
  src: base + 'assets/js/auth.js',
  getAttribute: function (n) { var v = real.getAttribute(n), k = n.replace(/^data-/, ''); return v !== null ? v : Object.prototype.hasOwnProperty.call(DEF, k) ? DEF[k] : null; },
  hasAttribute: function (n) { return n === 'data-auto' ? !real.hasAttribute('data-manual') : real.hasAttribute(n); }
};
/* ประตูปิดปรับปรุงเว็บไซต์ (ไฟล์เดียวกันใช้ได้ทั้งหน้าจังหวัดและหน้าอำเภอ)
 *
 * ใส่ใน <head> โดยไม่ใช้ defer:
 *   <script src="assets/js/site-gate.js"
 *           data-status="URL ไฟล์สถานะ|URL สำรอง" data-admin="URL หน้าผู้ดูแล"
 *           data-title="ชื่อระบบ" data-credit="ข้อความผู้พัฒนา"
 *           data-auth="URL ระบบสมาชิก (เว็บแอปชุด Anyone)" data-members="URL หน้าสมาชิกของผู้ดูแล"></script>
 *
 * ผู้ดูแล: เปิดเว็บจากปุ่มในหน้าสมาชิก (#admin=รหัสใช้ครั้งเดียว) แล้วดูได้แม้ปิดปรับปรุง
 * ทุกครั้งถามเซิร์ฟเวอร์ (whoami) ว่าโทเคนยังเป็นผู้ดูแล ถามไม่ได้ = ปิดตามปกติ
 *
 * ไฟล์สถานะ: {"open": true|false, "message": "...", "updated_at": "..."}
 * แท็บที่ต้อง log in: ฟิลด์ "login_tabs" (รหัสแบบเดียวกับ hidden_tabs) สมาชิกที่เข้าสู่ระบบแล้วเห็นได้ เป็นการกั้นหน้าจอเท่านั้น
 * บังคับล็อกอิน: ฟิลด์ "login_required": true ในไฟล์เดียวกัน (auth.js อ่านผ่าน window.MSStatus) ไม่มีฟิลด์ = ไม่บังคับ
 * ปิดเฉพาะเมื่อ open === false; อ่านไฟล์ไม่ได้และไม่เคยรู้ว่าปิด = แสดงเว็บตามปกติ
 * เป็นการซ่อนหน้าจอเท่านั้น ไม่ได้ปกป้องข้อมูล สิทธิ์เปิด/ปิดตรวจที่หลังบ้าน (GAS) ฝั่งเซิร์ฟเวอร์
 */
(function () {
  'use strict';
  var me = CMS_TAG;
  var attr = function (n) { return me.getAttribute('data-' + n) || ''; };
  var urls = (attr('status') || 'data/site-status.json').split('|');
  var admin = attr('admin'), title = attr('title'), credit = attr('credit');
  var KEY = 'hc-site-gate:' + urls[0];
  var EVERY = 60000, TIMEOUT = 4000;
  var root = document.documentElement, shown = false, latest = null;
  var auth = attr('auth'), members = attr('members'), TOKEN = 'ms-v2-session';

  function token(v) {
    try {
      if (v === undefined) return localStorage.getItem(TOKEN) || '';
      if (v) localStorage.setItem(TOKEN, v); else localStorage.removeItem(TOKEN);
    } catch (e) { return ''; }
  }
  function ask(body) {
    var stop = window.AbortController ? new AbortController() : null;
    var timer = stop && setTimeout(function () { stop.abort(); }, 20000);
    // text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง preflight ซึ่ง Apps Script ไม่รองรับ
    return fetch(auth, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: stop ? stop.signal : undefined })
      .then(function (r) { return r.json(); }).then(function (r) { clearTimeout(timer); return r; });
  }
  /* ผู้ใช้ที่เข้าสู่ระบบอยู่ (เซิร์ฟเวอร์ยืนยัน) หรือ null */
  function who() {
    var t = token();
    if (!auth || !t) return Promise.resolve(null);
    return ask({ action: 'whoami', session: t }).then(function (r) { return r && r.ok ? r : null; }).catch(function () { return null; });
  }
  function isAdmin() { return who().then(function (r) { return !!(r && r.admin === true); }); }
  /* ลิงก์จากหน้าสมาชิก: แลกรหัสใช้ครั้งเดียวเป็นโทเคน แล้วลบออกจากแถบที่อยู่ */
  var entry = /^#admin=([A-Za-z0-9]+)$/.exec(location.hash);
  if (auth && entry) {
    history.replaceState(null, '', location.pathname + location.search);
    window.MSEntry = ask({ action: 'enter', code: entry[1] }).then(function (r) { if (r.ok) token(r.session); }).catch(function () { /* เข้าไม่ได้ก็ใช้หน้าเว็บตามปกติ */ });
  }
  function badge() {
    if (document.getElementById('sg-badge')) return;
    var bar = document.createElement('div'); bar.id = 'sg-badge';
    bar.textContent = 'เว็บไซต์ปิดปรับปรุงอยู่ คุณเห็นเพราะเข้าในฐานะผู้ดูแล ';
    var out = document.createElement('button'); out.type = 'button'; out.textContent = 'ออกจากโหมดผู้ดูแล';
    out.onclick = function () { ask({ action: 'logout', session: token() }).catch(function () {}).then(function () { token(''); location.reload(); }); };
    bar.appendChild(out); document.body.appendChild(bar);
  }

  var css = 'html.sg-wait body{visibility:hidden}' +
    'html.sg-closed body>*:not(#sg){display:none!important}' +
    'html.sg-closed body{margin:0;padding:0;background:#EEF6FB}' +
    '#sg{position:fixed;inset:0;z-index:99999;overflow:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:28px 16px;box-sizing:border-box;' +
    'background:radial-gradient(circle at 12% 12%,#DBEAFE 0,transparent 42%),radial-gradient(circle at 88% 86%,#CCFBF1 0,transparent 46%),#F5F9FD;font-family:"Noto Sans Thai",sans-serif;text-align:center}' +
    '#sg .sg-card{width:min(640px,100%);box-sizing:border-box;background:#fff;border-radius:24px;border:1px solid #E2E8F0;box-shadow:0 24px 60px rgba(30,58,138,.14);padding:30px 28px 26px;margin:auto 0 0;position:relative;overflow:hidden}' +
    '#sg .sg-card::before{content:"";position:absolute;left:0;right:0;top:0;height:7px;background:linear-gradient(90deg,#2563EB,#06B6D4,#14B8A6)}' +
    '#sg svg{width:min(360px,100%);height:auto;display:block;margin:0 auto 8px}' +
    '#sg h1{margin:6px 0 8px;font-size:clamp(1.35rem,4.6vw,1.9rem);line-height:1.45;color:#1E3A8A;font-weight:800}' +
    '#sg p{margin:6px 0;color:#475569;font-size:1rem;line-height:1.7}' +
    '#sg .sg-name{font-weight:700;color:#0F766E}' +
    '#sg .sg-msg{margin:14px auto 4px;padding:10px 16px;border-radius:12px;background:#FFF7ED;border:1px solid #FED7AA;color:#9A3412;white-space:pre-line;overflow-wrap:anywhere}' +
    '#sg .sg-admin{display:inline-block;margin-top:18px;padding:11px 24px;border-radius:12px;background:linear-gradient(135deg,#2563EB,#0891B2);color:#fff;font-weight:700;text-decoration:none;box-shadow:0 8px 20px rgba(37,99,235,.28)}' +
    '#sg .sg-admin:hover{filter:brightness(1.08)}#sg .sg-admin:focus-visible{outline:3px solid #F59E0B;outline-offset:3px}' +
    '#sg .sg-members{display:block;margin-top:14px;font-size:.9rem;font-weight:700;color:#2563EB}' +
    '#sg-badge{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:99998;width:max-content;max-width:94vw;padding:8px 14px;border-radius:999px;background:#9A3412;color:#fff;font:600 .85rem "Noto Sans Thai",sans-serif;text-align:center;box-shadow:0 8px 20px rgba(0,0,0,.25)}' +
    '#sg-badge button{margin-left:6px;border:0;border-radius:999px;padding:3px 10px;cursor:pointer;font:inherit;background:#fff;color:#9A3412}' +
    '#sg .sg-foot{margin:0 0 auto;font-size:.82rem;color:#64748B;max-width:640px}' +
    '#sg .g1{transform-origin:86px 70px;animation:sg-spin 9s linear infinite}#sg .g2{transform-origin:286px 176px;animation:sg-spin 7s linear infinite reverse}' +
    '#sg .bar{transform-origin:118px 0;animation:sg-load 2.8s ease-in-out infinite}' +
    '@keyframes sg-spin{to{transform:rotate(360deg)}}@keyframes sg-load{0%{transform:scaleX(.08)}70%,100%{transform:scaleX(1)}}' +
    '@media (prefers-reduced-motion:reduce){#sg .g1,#sg .g2,#sg .bar{animation:none}}';

  function gear(cls, cx, cy, r, color) {
    var teeth = '';
    for (var a = 0; a < 360; a += 45) teeth += '<rect x="' + (cx - r * .2) + '" y="' + (cy - r * 1.32) + '" width="' + (r * .4) + '" height="' + (r * .5) + '" rx="3" transform="rotate(' + a + ' ' + cx + ' ' + cy + ')"/>';
    return '<g class="' + cls + '" fill="' + color + '">' + teeth + '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '"/><circle cx="' + cx + '" cy="' + cy + '" r="' + (r * .42) + '" fill="#fff"/></g>';
  }
  var ART = '<svg viewBox="0 0 360 230" role="img" aria-label="ภาพประกอบ: กำลังปรับปรุงระบบ">' +
    '<defs><linearGradient id="sgG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563EB"/><stop offset="1" stop-color="#14B8A6"/></linearGradient></defs>' +
    '<ellipse cx="180" cy="212" rx="150" ry="11" fill="#E2E8F0"/>' +
    gear('g1', 86, 70, 30, '#FBBF24') + gear('g2', 286, 176, 22, '#06B6D4') +
    '<rect x="92" y="48" width="180" height="122" rx="14" fill="url(#sgG)"/><rect x="102" y="58" width="160" height="102" rx="8" fill="#fff"/>' +
    '<circle cx="114" cy="69" r="3" fill="#F87171"/><circle cx="124" cy="69" r="3" fill="#FBBF24"/><circle cx="134" cy="69" r="3" fill="#34D399"/>' +
    '<rect x="118" y="112" width="16" height="22" rx="3" fill="#93C5FD"/><rect x="140" y="96" width="16" height="38" rx="3" fill="#60A5FA"/><rect x="162" y="104" width="16" height="30" rx="3" fill="#2DD4BF"/><rect x="184" y="84" width="16" height="50" rx="3" fill="#2563EB"/>' +
    '<rect x="118" y="143" width="128" height="8" rx="4" fill="#E2E8F0"/><rect class="bar" x="118" y="143" width="128" height="8" rx="4" fill="#14B8A6"/>' +
    '<path d="M160 170h44l8 30h-60z" fill="#94A3B8"/><rect x="132" y="198" width="100" height="11" rx="5.5" fill="#64748B"/>' +
    '<g transform="translate(236 92) rotate(38)"><rect x="-8" y="6" width="16" height="66" rx="8" fill="#F97316"/><path d="M-6-22a22 22 0 0 0-8 39l14 4 14-4a22 22 0 0 0-8-39v17l-6 6-6-6z" fill="#F97316"/></g>' +
    '<path d="M46 150l8 0 5-14 8 26 6-12 9 0" fill="none" stroke="#EC4899" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';

  function add(parent, tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text) e.textContent = text;
    parent.appendChild(e);
    return e;
  }
  function draw(state) {
    var old = document.getElementById('sg');
    if (old) old.parentNode.removeChild(old);
    var box = document.createElement('main'); box.id = 'sg';
    var card = add(box, 'div', 'sg-card');
    card.insertAdjacentHTML('beforeend', ART); // ข้อความคงที่ในไฟล์นี้เท่านั้น
    add(card, 'h1', '', 'ขออภัย เว็บไซต์อยู่ระหว่างปรับปรุง');
    if (title) add(card, 'p', 'sg-name', title);
    add(card, 'p', '', 'เรากำลังปรับปรุงระบบ กรุณากลับมาใหม่อีกครั้ง หน้านี้จะเปิดเองเมื่อพร้อมใช้งาน');
    if (state.message) add(card, 'p', 'sg-msg', String(state.message).slice(0, 300));
    if (/^https:\/\//.test(members)) {
      var m = add(card, 'a', 'sg-members', 'ผู้ดูแล: ล็อกอิน Gmail เพื่อดูเว็บระหว่างปรับปรุง');
      m.href = members; m.target = '_blank'; m.rel = 'noopener';
    }
    if (/^https:\/\//.test(admin)) {
      var a = add(card, 'a', 'sg-admin', 'สำหรับผู้ดูแลระบบ: เปิดหลังบ้าน');
      a.href = admin; a.target = '_blank'; a.rel = 'noopener';
    }
    add(box, 'p', 'sg-foot', credit);
    document.body.appendChild(box);
  }

  function ready(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
  function remember(state) { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* ใช้ต่อได้แม้เก็บไม่ได้ */ } }
  function recall() { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }

  function get(url) {
    var stop = window.AbortController ? new AbortController() : null;
    var timer = stop && setTimeout(function () { stop.abort(); }, TIMEOUT);
    return fetch(url + (url.indexOf('?') < 0 ? '?' : '&') + 't=' + Date.now(), { cache: 'no-store', signal: stop ? stop.signal : undefined })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (s) { clearTimeout(timer); if (!s || typeof s.open !== 'boolean') throw new Error('format'); return s; });
  }
  function read(i) {
    if (i >= urls.length) return Promise.resolve(null);
    return get(urls[i]).catch(function () { return read(i + 1); });
  }

  var answer, required, tabs;
  window.MSStatus = new Promise(function (ok) { answer = ok; });
  /* ปิดทีละแท็บ: "hidden_tabs" ในไฟล์สถานะ (ดู SPEC-tabs.md) ผู้ดูแลเห็นครบทุกแท็บ */
  function ids(v) { return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }) : []; }
  function hiddenTabs(s) { return ids(s && s.hidden_tabs); }
  function loginTabs(s) { return ids(s && s.login_tabs); }
  function inList(list, id) { return list.indexOf(id) >= 0 || list.indexOf(String(id).split('/')[0]) >= 0; }
  /* preview/loginPreview = สิ่งที่คนทั่วไปเจอ ใช้ติดป้ายให้ผู้ดูแล; member = บัญชีที่เข้าสู่ระบบอยู่ */
  function tabAnswer(list, lock, user) {
    var adminUser = !!(user && user.admin === true), hidden = adminUser ? [] : list, locked = user ? [] : lock;
    return { hidden: hidden, locked: locked, admin: adminUser, member: user, preview: adminUser ? list : [], loginPreview: adminUser ? lock : [],
      has: function (id) { return inList(hidden, id); }, needsLogin: function (id) { return inList(locked, id); } };
  }
  window.MSTabs = window.MSStatus.then(function (s) {
    var list = hiddenTabs(s), lock = loginTabs(s);
    if (!list.length && !lock.length) return tabAnswer([], [], null);
    return Promise.resolve(window.MSEntry).then(who).then(function (user) { return tabAnswer(list, lock, user); });
  });
  function apply(state, cached) {
    // ค่าบังคับล็อกอินเปลี่ยนระหว่างเปิดหน้าอยู่: โหลดใหม่ให้มีผล
    var need = !!(state && state.login_required === true);
    if (required !== undefined && state && need !== required) { location.reload(); return; }
    if (state) required = need;
    // รายการแท็บที่ปิดเปลี่ยนระหว่างเปิดหน้าอยู่: โหลดใหม่เช่นกัน
    var now = JSON.stringify([hiddenTabs(state), loginTabs(state)]);
    if (!cached && tabs !== undefined && state && now !== tabs) { location.reload(); return; }
    if (!cached && state) tabs = now;
    // ค่าที่จำไว้ไม่ใช้ตอบเรื่องบังคับล็อกอิน (อาจเก่า) รอค่าล่าสุดจาก check()
    if (!cached) answer(state);
    latest = state;
    if (state && state.open === false) {
      ready(function () {
        Promise.resolve(window.MSEntry).then(isAdmin).then(function (ok) {
          if (latest !== state) return; // มีสถานะใหม่กว่าเข้ามาระหว่างรอ
          if (ok) { if (shown) { location.reload(); return; } root.classList.remove('sg-wait'); badge(); return; }
          root.classList.add('sg-closed'); root.classList.remove('sg-wait');
          draw(state); shown = true;
        });
      });
    } else if (shown) {
      location.reload(); // เปิดเว็บแล้ว: โหลดใหม่ให้กราฟวาดตามขนาดจริง
    } else {
      root.classList.remove('sg-wait');
      var b = document.getElementById('sg-badge');
      if (b) b.parentNode.removeChild(b);
    }
  }
  function check() {
    read(0).then(function (state) {
      if (state) { remember(state); apply(state); }
      else if (!shown) apply(recall()); // อ่านไม่ได้: ใช้สถานะล่าสุดที่เคยรู้
    });
  }

  var style = document.createElement('style'); style.textContent = css; document.head.appendChild(style);
  root.classList.add('sg-wait');
  var last = recall();
  if (last && last.open === false) { apply(last, true); required = undefined; }
  check();
  // เครือข่ายช้า ไม่ให้หน้าว่างค้าง แต่ถ้ารู้แล้วว่าปิดอยู่ ต้องรอผลตรวจผู้ดูแล ไม่เผยหน้าเว็บก่อน
  setTimeout(function () { if (!shown && !(latest && latest.open === false)) root.classList.remove('sg-wait'); }, TIMEOUT + 1000);
  setInterval(check, EVERY);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });
})();

/* ล็อกอิน ลงทะเบียน ลืม/เปลี่ยนรหัสผ่าน: ไฟล์กลางใช้ร่วมกันทุกเว็บ (หลังบ้านอยู่ใน backend/ ของ Version2)
 * แสดงเมื่อไฟล์สถานะมี "login_required": true (อ่านโดย site-gate.js) หรือเปิดด้วย ?login=test
 * ยืนยันตัวตน 2 ชั้น (Google Authenticator) ต้องมี qrcode.js อยู่โฟลเดอร์เดียวกับไฟล์นี้
 * สิทธิ์ตรวจที่เซิร์ฟเวอร์ หน้านี้เก็บเฉพาะโทเคนการเข้าใช้ เป็นการกั้นหน้าจอ ไม่ได้ปกป้องไฟล์ข้อมูลสาธารณะ
 *
 * เว็บอื่นใส่หลัง site-gate.js:
 *   <script src="assets/js/auth.js" data-auto data-site="v1|province"
 *           data-auth="URL เว็บแอปชุด Anyone" data-members="URL หน้าสมาชิก"
 *           data-title="ชื่อระบบ" data-credit="ข้อความผู้พัฒนา" data-toolbar=".toolbar"></script>
 *   data-auto = กั้นหน้าเองโดยไม่ต้องแก้โค้ดเว็บ; ไม่ใส่ = เว็บเรียก MSAuth.required() / MSAuth.data() เอง
 */
window.MSAuth = (function () {
  'use strict';
  var me = CMS_TAG;
  var attr = function (n) { return (me && me.getAttribute('data-' + n)) || ''; };
  var cfg = window.DASHBOARD_CONFIG || {}, KEY = 'ms-v2-session', memory = '';
  var API = attr('auth') || cfg.authUrl, SITE_ID = attr('site') || 'v2';
  var TEST = /[?&]login=test\b/.test(location.search);
  if (!API) return null;
  function info(k) { return attr(k) || (window.SITE || {})[k] || ''; }
  if (location.protocol === 'http:' && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) location.replace('https:' + location.href.slice(5));
  function token(v) {
    try {
      if (v === undefined) return localStorage.getItem(KEY) || memory;
      if (v) localStorage.setItem(KEY, v); else localStorage.removeItem(KEY);
    } catch (e) { /* โหมดส่วนตัว */ }
    if (v === undefined) return memory;
    memory = v;
  }
  async function post(body) {
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 45000);
    try {
      // text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง preflight ซึ่ง Apps Script ไม่รองรับ
      var res = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl.signal });
      if (!res.ok) throw new Error('auth ' + res.status);
      return await res.json();
    } finally { clearTimeout(timer); }
  }

  var css = '#au{position:fixed;inset:0;z-index:9000;overflow:auto;display:flex;padding:20px 14px;box-sizing:border-box;font-family:"Noto Sans Thai",sans-serif;' +
    'background:radial-gradient(circle at 12% 12%,#DBEAFE 0,transparent 42%),radial-gradient(circle at 88% 86%,#CCFBF1 0,transparent 46%),#F5F9FD}' +
    '#au.over{background:rgba(15,23,42,.55)}' +
    '#au .au-card{width:min(440px,100%);margin:auto;background:#fff;border-radius:22px;border:1px solid #E2E8F0;box-shadow:0 24px 60px rgba(30,58,138,.18);overflow:hidden}' +
    '#au .au-head{background:linear-gradient(135deg,#2563EB,#0EA5E9 55%,#14B8A6);color:#fff;text-align:center;padding:22px 22px 18px}' +
    '#au .au-head i{font-size:1.6rem;width:56px;height:56px;border-radius:16px;background:rgba(255,255,255,.18);display:inline-grid;place-items:center}' +
    '#au h2{margin:10px 0 2px;font-size:1.2rem;line-height:1.45}#au .au-head small{display:block;opacity:.92;font-size:.82rem}' +
    '#au form{padding:18px 24px 6px}#au label{display:block;font-size:.85rem;font-weight:700;color:#334155;margin-bottom:10px}' +
    '#au input{display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:10px 12px;border:1px solid #CBD5E1;border-radius:10px;font:inherit;font-weight:400}' +
    '#au input:focus{outline:3px solid #BFDBFE;border-color:#3B82F6}' +
    '#au .au-go{width:100%;border:0;border-radius:11px;padding:12px;margin-top:4px;cursor:pointer;font:700 1rem "Noto Sans Thai",sans-serif;color:#fff;background:linear-gradient(90deg,#2563EB,#14B8A6)}' +
    '#au .au-go:disabled{opacity:.6;cursor:wait}#au .au-hint{font-size:.78rem;color:#64748B;margin:-4px 0 10px}' +
    '#au .au-msg{margin:0 24px;padding:9px 12px;border-radius:10px;font-size:.86rem;background:#FEF2F2;color:#B91C1C;border:1px solid #FECACA}' +
    '#au .au-msg.good{background:#ECFDF5;color:#047857;border-color:#A7F3D0}#au .au-msg:empty{display:none}' +
    '#au .au-links{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 18px;padding:12px 20px}' +
    '#au .au-links button,#au .au-links a{background:none;border:0;padding:4px;cursor:pointer;font:600 .86rem "Noto Sans Thai",sans-serif;color:#2563EB;text-decoration:underline}' +
    '#au .au-qr{text-align:center;margin:0 0 8px}#au .au-qr img{width:190px;height:190px;image-rendering:pixelated;border:1px solid #E2E8F0;border-radius:10px}' +
    '#au .au-secret{font-size:.9rem;font-weight:700;color:#0F172A;overflow-wrap:anywhere}#au .au-open{color:#2563EB}' +
    '#au .au-apps{margin:0 24px 12px;padding:10px 12px;border:1px dashed #99F6E4;border-radius:12px;background:#F0FDFA;text-align:center;font-size:.8rem;color:#0F766E}' +
    '#au .au-apps div{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;margin-top:8px}' +
    '#au .au-apps a{display:inline-flex;align-items:center;gap:6px;padding:7px 12px;border-radius:9px;background:#0F172A;color:#fff;text-decoration:none;font-weight:700}' +
    '#au .au-foot{margin:0;padding:11px 18px;border-top:1px solid #EEF2F7;background:#F8FAFC;text-align:center;font-size:.76rem;color:#64748B}';

  var RULE = 'ยาว 8 ตัวขึ้นไป มีตัวอักษรอังกฤษตัวใหญ่อย่างน้อย 1 ตัว ตัวเล็กอย่างน้อย 1 ตัว และตัวเลขอย่างน้อย 6 ตัว';
  var PASS = 'type="password" minlength="8" maxlength="64" required pattern="(?=.*[A-Z])(?=.*[a-z])(?=(?:[^0-9]*[0-9]){6})[A-Za-z0-9]{8,64}"';
  function input(name, label, attrs) { return '<label>' + label + '<input name="' + name + '" ' + attrs + '></label>'; }
  var newPass = function (label) { return input('password', label, PASS + ' autocomplete="new-password"') + '<div class="au-hint">' + RULE + '</div>' + input('again', 'ยืนยันรหัสผ่าน', PASS + ' autocomplete="new-password"'); };
  var email = input('email', 'อีเมล', 'type="email" maxlength="254" required autocomplete="username"');
  var CODE = input('code', 'รหัส 6 หลัก', 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required autocomplete="one-time-code"');
  var PASSWORD = input('password', 'รหัสผ่าน', 'type="password" maxlength="64" required autocomplete="current-password"');
  /* ลิงก์หน้าแอปของ Google LLC บน Google Play และ App Store */
  var APPS = [['fa-google-play', 'Google Play (Android)', 'https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2'],
    ['fa-apple', 'App Store (iPhone)', 'https://apps.apple.com/app/google-authenticator/id388497605']];
  var VIEWS = {
    login: { title: 'เข้าสู่ระบบ', go: 'เข้าสู่ระบบ', fields: email + input('password', 'รหัสผ่าน หรือรหัสชั่วคราวจากอีเมล', 'type="password" maxlength="64" required autocomplete="current-password"'), links: [['register', 'ลงทะเบียน'], ['forgot', 'ลืมรหัสผ่าน']] },
    register: { title: 'ลงทะเบียน', go: 'ส่งคำขอลงทะเบียน', links: [['login', 'กลับไปเข้าสู่ระบบ']],
      fields: input('first', 'ชื่อ', 'maxlength="100" required autocomplete="given-name"') + input('last', 'สกุล', 'maxlength="100" required autocomplete="family-name"') +
        input('position', 'ตำแหน่ง', 'maxlength="100" required') + input('org', 'หน่วยงาน', 'maxlength="100" required') + email + newPass('รหัสผ่าน') +
        '<div class="au-hint">ผู้ดูแลต้องอนุมัติก่อนจึงเข้าใช้ได้ ข้อมูลนี้ใช้เพื่อยืนยันสิทธิ์การเข้าใช้เท่านั้น</div>' },
    forgot: { title: 'ลืมรหัสผ่าน', go: 'ส่งลิงก์ตั้งรหัสใหม่ทางอีเมล', fields: email, links: [['login', 'กลับไปเข้าสู่ระบบ']] },
    newpass: { title: 'ตั้งรหัสผ่านใหม่', go: 'บันทึกและเข้าใช้', fields: newPass('รหัสผ่านใหม่'), links: [['login', 'กลับไปเข้าสู่ระบบ']] },
    reset: { title: 'ตั้งรหัสผ่านใหม่', go: 'บันทึกรหัสผ่านใหม่', fields: newPass('รหัสผ่านใหม่'), links: [['login', 'กลับไปเข้าสู่ระบบ']] },
    change: { title: 'เปลี่ยนรหัสผ่าน', go: 'เปลี่ยนรหัสผ่าน', links: [['close', 'ปิดหน้าต่าง']],
      fields: input('oldPassword', 'รหัสผ่านเดิม', 'type="password" maxlength="64" required autocomplete="current-password"') + newPass('รหัสผ่านใหม่') },
    totp: { title: 'ยืนยันตัวตนขั้นที่ 2', go: 'ยืนยันรหัส', fields: CODE + '<div class="au-hint">ทำมือถือหาย ให้ติดต่อผู้ดูแลระบบเพื่อรีเซ็ต</div>', links: [['login', 'กลับไปเข้าสู่ระบบ']] },
    setup: { title: 'ตั้งค่า Google Authenticator', go: 'ยืนยันรหัส', links: [['login', 'กลับไปเข้าสู่ระบบ']],
      fields: '<div class="au-hint">1. เปิดแอป Google Authenticator กด + แล้วสแกน QR นี้<br>2. กรอกรหัส 6 หลักที่แอปแสดง</div>' +
        '<div class="au-qr"></div><div class="au-hint">สแกนไม่ได้ ให้พิมพ์รหัสตั้งค่านี้ในแอป (แบบตามเวลา)<br><code class="au-secret"></code><br><a class="au-open">หรือแตะเพื่อเปิดในแอปบนมือถือเครื่องนี้</a></div>' + CODE }
  };

  var box = null, waiting = null, resetToken = '', ticket = '', entry = null, pending = null, optional = false;
  var LOGGED_IN = { change: 1 };
  var here = (me && me.src) || '';
  /** QR วาดในเครื่อง ไม่ส่งรหัสลับออกไปบริการภายนอก */
  function drawQr(uri) {
    var spot = box && box.querySelector('.au-qr');
    if (!spot) return;
    function draw() {
      var q = window.qrcode(0, 'M'); q.addData(uri); q.make();
      var img = document.createElement('img'); img.src = q.createDataURL(5, 8); img.alt = 'QR สำหรับ Google Authenticator';
      spot.textContent = ''; spot.appendChild(img);
    }
    if (window.qrcode) return draw();
    var tag = document.createElement('script');
    tag.src = here.replace(/auth\.js(\?.*)?$/, 'qrcode.js$1'); tag.onload = draw;
    tag.onerror = function () { spot.textContent = 'โหลด QR ไม่ได้ ใช้รหัสตั้งค่าด้านล่างแทน'; };
    document.head.appendChild(tag);
  }
  function close() { if (box) { box.remove(); box = null; } }
  function show(name, message, good, setup) {
    var v = VIEWS[name];
    if (!document.getElementById('au-css')) { var st = document.createElement('style'); st.id = 'au-css'; st.textContent = css; document.head.appendChild(st); }
    close();
    box = document.createElement('div'); box.id = 'au'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', v.title);
    if (name === 'login') pending = null;
    var over = LOGGED_IN[name];
    if (over) box.className = 'over';
    box.innerHTML = '<div class="au-card"><div class="au-head"><i class="fa-solid fa-heart-pulse"></i><h2>' + v.title + '</h2><small class="au-sys"></small></div>' +
      '<form>' + v.fields + '<button class="au-go" type="submit">' + v.go + '</button></form><p class="au-msg" role="status"></p><div class="au-links"></div><p class="au-foot"></p></div>';
    box.querySelector('.au-sys').textContent = info('title');
    box.querySelector('.au-foot').textContent = info('credit');
    var links = box.querySelector('.au-links');
    (over ? [['close', 'ปิดหน้าต่าง']] : optional ? v.links.concat([['close', 'ปิดหน้าต่าง']]) : v.links).forEach(function (l) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = l[1]; b.dataset.go = l[0];
      b.onclick = function () { if (l[0] === 'close') close(); else show(l[0]); };
      links.appendChild(b);
    });
    var members = attr('members') || cfg.adminUrl || '';
    if (name === 'login' && /^https:\/\//.test(members)) {
      var a = document.createElement('a'); a.href = members; a.textContent = 'ผู้ดูแลระบบเข้าด้วย Gmail'; a.rel = 'noopener'; links.appendChild(a);
    }
    say(message, good);
    if (name === 'login' || name === 'setup') box.querySelector('.au-foot').insertAdjacentHTML('beforebegin', '<div class="au-apps">ยังไม่มีแอป Google Authenticator? ดาวน์โหลดก่อนเข้าสู่ระบบ<div>' +
      APPS.map(function (a) { return '<a href="' + a[2] + '" target="_blank" rel="noopener noreferrer"><i class="fa-brands ' + a[0] + '" aria-hidden="true"></i>' + a[1] + '</a>'; }).join('') + '</div></div>');
    if (setup) {
      box.querySelector('.au-secret').textContent = setup.secret.replace(/(.{4})/g, '$1 ').trim();
      if (/^otpauth:\/\//.test(setup.uri)) box.querySelector('.au-open').href = setup.uri;
      drawQr(setup.uri);
    }
    box.querySelector('form').onsubmit = function (e) { e.preventDefault(); submit(name, e.target); };
    document.body.appendChild(box);
    var first = box.querySelector('input'); if (first) first.focus();
  }
  function say(message, good) { var p = box.querySelector('.au-msg'); p.textContent = message || ''; p.className = 'au-msg' + (good ? ' good' : ''); }

  async function submit(name, form) {
    var q = { action: name, site: SITE_ID }, btn = form.querySelector('.au-go');
    new FormData(form).forEach(function (v, k) { q[k] = v; });
    if ('again' in q) { if (q.again !== q.password) return say('รหัสผ่านทั้งสองช่องไม่ตรงกัน'); delete q.again; }
    if (name === 'reset') q.token = resetToken;
    if (name === 'forgot') q.mode = 'temp';
    if (name === 'newpass') { q.action = 'newpassword'; q.ticket = ticket; }
    if ((name === 'totp' || name === 'setup') && pending) { q.action = 'login'; q.email = pending.email; q.password = pending.password; }
    if (LOGGED_IN[name]) q.session = token();
    btn.disabled = true; say('กำลังดำเนินการ…', true);
    var r;
    try { r = await post(q); } catch (e) { btn.disabled = false; return say('ติดต่อระบบสมาชิกไม่ได้ กรุณาลองใหม่'); }
    btn.disabled = false;
    if (q.session && r.auth === false) { token(''); location.reload(); return; }
    if (q.action === 'login' || q.action === 'newpassword') {
      if (r.need === 'newpassword') { pending = null; ticket = r.ticket; return show('newpass', r.message, true); }
      if (r.need === 'login') return show('login', r.message);
      var step = r.need === 'setup' ? 'setup' : r.need === 'totp' ? 'totp' : '';
      if (step) {
        if (name === step) return say(r.message, !q.code);
        pending = { email: q.email, password: q.password };
        return show(step, r.message, !q.code, step === 'setup' ? r : null);
      }
      if (!r.ok) return say(r.message);
      pending = null; token(r.session); close(); if (waiting) { waiting(); waiting = null; } return;
    }
    if (!r.ok) return say(r.message);
    if (name === 'register' || name === 'reset') { if (name === 'reset') { token(''); resetToken = ''; } return show('login', r.message, true); }
    if (r.temp) return show('login', 'ถ้าอีเมลนี้มีบัญชีที่ใช้งานได้ ระบบส่งลิงก์ตั้งรหัสใหม่และรหัสชั่วคราวให้แล้ว ใช้ได้ 30 นาที', true);
    form.reset(); say(r.message, true);
  }

  /* ลิงก์จากอีเมล (#reset=) และจากหน้าผู้ดูแล (#admin=) อ่านแล้วลบออกจากแถบที่อยู่ทันที */
  function readHash() {
    var m = /^#(reset|admin)=([A-Za-z0-9]+)$/.exec(location.hash);
    if (!m) return false;
    history.replaceState(null, '', location.pathname + location.search);
    if (m[1] === 'reset') resetToken = m[2];
    else entry = post({ action: 'enter', code: m[2] }).then(function (r) { if (r.ok) token(r.session); }).catch(function (e) { console.warn(e.message); });
    return true;
  }
  readHash();
  addEventListener('hashchange', function () { if (readHash()) { if (resetToken) show('reset'); else location.reload(); } });

  function toolbar() { return document.querySelector(attr('toolbar') || '.toolbar'); }
  function buttons(admin, name) {
    var signInButton = document.getElementById('au-in');
    if (signInButton) signInButton.remove();
    if (document.getElementById('au-out')) return;
    var bar = toolbar();
    if (!bar) { bar = document.createElement('div'); bar.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:8000;display:flex;gap:8px'; document.body.appendChild(bar); }
    function add(id, icon, text, onClick) {
      var b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'btn btn-soft';
      b.innerHTML = '<i class="fa-solid ' + icon + '"></i> '; b.appendChild(document.createTextNode(text)); b.onclick = onClick; bar.appendChild(b);
    }
    if (name) { // ชื่อผู้ที่ล็อกอินอยู่ (จากเซิร์ฟเวอร์) ใส่เป็นข้อความล้วน
      var who = document.createElement('span'); who.id = 'au-user'; who.title = 'ผู้ใช้ที่เข้าสู่ระบบ';
      who.style.cssText = 'display:inline-flex;align-items:center;gap:6px;padding:6px 12px;border-radius:999px;background:linear-gradient(90deg,#1D4ED8,#0F766E);color:#fff;font:700 .85rem "Noto Sans Thai",sans-serif;max-width:100%;overflow-wrap:anywhere';
      who.innerHTML = '<i class="fa-solid fa-circle-user" aria-hidden="true"></i> '; who.appendChild(document.createTextNode(name)); bar.appendChild(who);
    }
    if (!admin) add('au-change', 'fa-key', 'เปลี่ยนรหัสผ่าน', function () { show('change'); });
    add('au-out', 'fa-right-from-bracket', 'ออกจากระบบ', async function () {
      try { await post({ action: 'logout', session: token() }); } catch (e) { console.warn(e.message); }
      token(''); location.reload();
    });
  }

  function signIn(view, message) {
    return new Promise(function (resolve) { waiting = resolve; show(view, message); });
  }
  /** ข้อมูลของ Dashboard สำหรับผู้ที่ล็อกอินแล้ว (รอจนกว่าจะล็อกอินสำเร็จ) */
  async function data() {
    await window.MSEntry;
    if (entry) { await entry; entry = null; }
    for (;;) {
      if (resetToken) await signIn('reset');
      if (!token()) await signIn('login');
      var r = await post({ action: 'data', session: token() });
      if (r.ok) { close(); buttons(r.admin, r.name); return r; }
      if (r.auth !== false) throw new Error(r.message);
      token('');
    }
  }
  /** ต้องล็อกอินไหม: โหมดทดลอง ลิงก์ตั้งรหัสใหม่ หรือหลังบ้านตั้งบังคับไว้ */
  async function required() {
    if (TEST || resetToken) return true;
    var s = window.MSStatus ? await window.MSStatus : null;
    return !!(s && s.login_required === true);
  }
  /** กั้นหน้าจนกว่าจะล็อกอิน (ไม่ดึงข้อมูล) สำหรับเว็บที่ดึงข้อมูลเอง */
  async function ensure() {
    await window.MSEntry;
    for (;;) {
      if (resetToken) await signIn('reset');
      if (!token()) await signIn('login');
      var r;
      try { r = await post({ action: 'whoami', session: token() }); } catch (e) { await signIn('login', 'ติดต่อระบบสมาชิกไม่ได้ กรุณาลองใหม่'); continue; }
      if (r.ok) { close(); buttons(r.admin, r.name); return; }
      token('');
    }
  }
  /** ล็อกอินเพื่อเปิดแท็บที่ต้อง log in: ปิดหน้าต่างกลับไปดูส่วนสาธารณะได้ */
  async function open() {
    optional = true;
    await ensure();
    location.reload();
  }
  /** เมนู "เข้าสู่ระบบ" ขวาสุดของแถบปุ่ม ผู้ที่เข้าสู่ระบบอยู่แล้วเห็นชื่อและปุ่มออกจากระบบแทน */
  async function menu() {
    await window.MSEntry;
    if (entry) await entry;
    if (token()) {
      try {
        var r = await post({ action: 'whoami', session: token() });
        if (r.ok) return buttons(r.admin, r.name);
      } catch (e) { console.warn(e.message); }
    }
    var bar = toolbar();
    if (!bar || document.getElementById('au-in') || document.getElementById('au-out')) return;
    var b = document.createElement('button'); b.type = 'button'; b.id = 'au-in'; b.className = 'btn btn-primary';
    b.innerHTML = '<i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> เข้าสู่ระบบ'; b.onclick = open;
    (bar.querySelector('.actions') || bar).appendChild(b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', menu); else menu();
  if (me && me.hasAttribute('data-auto')) {
    var start = function () { required().then(function (yes) { if (yes) ensure(); }); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }
  return { data: data, required: required, ensure: ensure, open: open, buttons: buttons };
})();

/** ช่วยเว็บใหม่: CMS.tabs({แท็บ: ลิงก์หรือปุ่มเมนู}) ซ่อนแท็บที่ปิด และคืนรายการที่ต้อง log in */
window.CMS = { ready: window.MSTabs, login: function () { return window.MSAuth && window.MSAuth.open(); },
  tabs: function (map) { return window.MSTabs.then(function (t) { var need = []; Object.keys(map).forEach(function (k) { if (t.has(k)) map[k].hidden = true; else if (t.needsLogin(k)) need.push(k); }); return need; }); } };
})();
