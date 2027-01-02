/* CMS content: แสดงไฟล์ดาวน์โหลด ลิงก์ ข่าว และข้อมูลหน่วยงานจาก CMS วางใน <head> ต่อจาก connect.js ห้ามคัดลอกไปเก็บเอง
 *   <script src="https://cms-v1.datamindsets.net/content.js" data-site="รหัสเว็บ"></script>
 *   CMSContent.show(element, 'file' | 'link' | 'news' | 'info', { limit: 5, tools: false }) */
(function () {
  'use strict';
  var API = 'https://script.google.com/macros/s/AKfycbyP-rOvNGORNplWKsaZxvxJO315iZZmKGcVoM4Yp-CLninEzX86a5AGq6FEBW-6L2BN/exec', site = document.currentScript.getAttribute('data-site') || '', KEY = 'cms-content:' + site, pending = null;
  var MONTH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  var style = document.createElement('style');
  style.textContent = '.cc-tools{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}.cc-tools input{flex:1 1 220px;min-width:0;min-height:44px;padding:8px 14px;border:1px solid #CBD5E1;border-radius:10px;font:inherit;background:#fff}' +
    '.cc-chip{min-height:44px;padding:6px 14px;border:1px solid #CBD5E1;border-radius:99px;background:#fff;color:#1E293B;font:inherit;font-weight:600;cursor:pointer}.cc-chip[aria-pressed=true]{background:#1D4ED8;border-color:#1D4ED8;color:#fff}' +
    '.cc-cat{margin:18px 0 8px;font-size:1.1rem;color:#1E3A8A}.cc-list{display:grid;gap:10px}.cc-list.cc-grid{grid-template-columns:repeat(auto-fill,minmax(min(100%,280px),1fr))}' +
    '.cc-item{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;padding:14px 16px;background:#fff;border:1px solid #E2E8F0;border-radius:12px;min-width:0}.cc-item>div{flex:1 1 200px;min-width:0;overflow-wrap:anywhere}' +
    '.cc-item b{display:block}.cc-item p{margin:4px 0 0;color:#475569;white-space:pre-line}.cc-item small{color:#475569}.cc-item img{width:100%;aspect-ratio:16/9;object-fit:cover;border-radius:8px;background:#E2E8F0}' +
    '.cc-go{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:6px 16px;border:0;border-radius:10px;background:#1D4ED8;color:#fff;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}.cc-go[disabled]{opacity:.6}.cc-note{padding:18px;text-align:center;color:#475569}';
  document.head.appendChild(style);
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function token() { try { return localStorage.getItem('ms-v2-session') || ''; } catch (e) { return ''; } }
  function post(body) {
    var ctl = new AbortController(), timer = setTimeout(function () { ctl.abort(); }, 60000); body.site = site; if (token()) body.session = token();
    // text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง preflight ซึ่ง Apps Script ไม่รองรับ
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl.signal }).then(function (r) { return r.json(); }, function () { throw new Error('ติดต่อระบบไม่ได้ กรุณาลองใหม่'); }).finally(function () { clearTimeout(timer); })
      .then(function (r) { if (!r.ok) { var e = new Error(r.message); e.auth = r.auth; throw e; } return r; });
  }
  /* จำเฉพาะคำตอบของคนทั่วไป เพื่อแสดงทันทีครั้งหน้า ไม่จำข้อมูลที่ต้อง log in */
  function saved() { try { return token() ? null : JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }
  function load() {
    return pending || (pending = post({ action: 'content' }).then(function (r) { if (!r.member) try { localStorage.setItem(KEY, JSON.stringify(r)); } catch (e) { /* เก็บไม่ได้ก็ใช้ต่อได้ */ } return r; }, function (e) { pending = null; throw e; }));
  }
  function size(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function thai(d) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(d || ''); return m ? Number(m[3]) + ' ' + MONTH[m[2] - 1] + ' ' + (Number(m[1]) + 543) : ''; }
  function safe(u) { return /^https:\/\/[^\s"'<>\\]+$/.test(u || ''); }
  function getFile(r) { return post({ action: 'content.file', id: r.id }); }
  function download(r, b) {
    var old = b.textContent; b.disabled = true; b.textContent = 'กำลังดาวน์โหลด…';
    getFile(r).then(function (f) {
      var raw = atob(f.data), bytes = new Uint8Array(raw.length), i; for (i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
      var a = el('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: f.mime })); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 10000);
      b.textContent = old;
    }).catch(function (e) { b.textContent = old; if (e.auth === false && window.CMS) return window.CMS.login(); alertBox(b, e.message); }).finally(function () { b.disabled = false; });
  }
  function alertBox(b, text) { var box = b.parentNode, n = box.querySelector('[role=alert]') || box.appendChild(el('small')); n.setAttribute('role', 'alert'); n.style.color = '#B91C1C'; n.textContent = text; }
  function item(r) {
    var box = el('article', 'cc-item'), body = el('div'), isImg = r.file && /^image\//.test(r.file.mime) && r.kind !== 'file', b;
    if (isImg) { var im = el('img'); im.alt = r.title; im.dataset.cc = '1'; im.ccItem = r; body.appendChild(im); }
    body.appendChild(el('b', '', r.title)); if (r.text) body.appendChild(el('p', '', r.text));
    var meta = [r.file && !isImg ? (r.file.name.split('.').pop().toUpperCase() + ' ' + size(r.file.size)) : '', r.kind === 'link' ? '' : thai(r.date)].filter(Boolean).join(' · '); if (meta) body.appendChild(el('small', '', meta));
    box.appendChild(body);
    if (r.locked) { b = el('button', 'cc-go', 'เข้าสู่ระบบเพื่อเปิด'); b.type = 'button'; b.onclick = function () { if (window.CMS) window.CMS.login(); }; box.appendChild(b); }
    else {
      if (r.file && !isImg) { b = el('button', 'cc-go', 'ดาวน์โหลด'); b.type = 'button'; b.setAttribute('aria-label', 'ดาวน์โหลด ' + r.title); b.onclick = function () { download(r, b); }; box.appendChild(b); }
      if (safe(r.url)) { var a = el('a', 'cc-go', r.kind === 'link' ? 'เปิดเว็บ' : r.kind === 'file' ? 'เปิดไฟล์' : 'อ่านต่อ'); a.href = r.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.setAttribute('aria-label', a.textContent + ' ' + r.title + ' (หน้าต่างใหม่)'); box.appendChild(a); }
    }
    return box;
  }
  function draw(root, kind, o, data, state) {
    var all = data.items.filter(function (r) { return r.kind === kind; }), cats = data.cats.filter(function (c) { return c.kind === kind && all.some(function (r) { return r.cat === c.id; }); }), out = el('div');
    if (kind === 'news') all.sort(function (a, b) { return b.date.localeCompare(a.date); });
    function list() {
      var q = state.q.trim().toLowerCase(), hit = all.filter(function (r) { return (!state.cat || r.cat === state.cat) && (!q || (r.title + ' ' + (r.text || '')).toLowerCase().indexOf(q) >= 0); }).slice(0, o.limit || Infinity);
      out.textContent = '';
      if (!hit.length) out.appendChild(el('p', 'cc-note', all.length ? 'ไม่พบรายการที่ค้นหา' : 'ยังไม่มีรายการ'));
      var grid = 'cc-list' + (kind === 'file' ? '' : ' cc-grid');
      if (kind === 'news' || o.limit) { var flat = out.appendChild(el('div', grid)); hit.forEach(function (r) { flat.appendChild(item(r)); }); }
      else cats.forEach(function (c) { var mine = hit.filter(function (r) { return r.cat === c.id; }); if (!mine.length) return; out.appendChild(el('h3', 'cc-cat', c.name)); var g = out.appendChild(el('div', grid)); mine.forEach(function (r) { g.appendChild(item(r)); }); });
      var io = new IntersectionObserver(function (L) { L.forEach(function (x) { if (!x.isIntersecting) return; io.unobserve(x.target); getFile(x.target.ccItem).then(function (f) { x.target.src = 'data:' + f.mime + ';base64,' + f.data; }, function () { x.target.remove(); }); }); }, { rootMargin: '200px' });
      out.querySelectorAll('img[data-cc]').forEach(function (i) { io.observe(i); });
    }
    root.textContent = '';
    if (o.tools !== false && !o.limit && all.length) {
      var bar = root.appendChild(el('div', 'cc-tools')), find = bar.appendChild(el('input')); find.type = 'search'; find.placeholder = 'ค้นหา'; find.setAttribute('aria-label', 'ค้นหารายการ'); find.value = state.q; find.oninput = function () { state.q = find.value; list(); };
      if (cats.length > 1) [{ id: '', name: 'ทั้งหมด' }].concat(cats).forEach(function (c) { var b = bar.appendChild(el('button', 'cc-chip', c.name)); b.type = 'button'; b.setAttribute('aria-pressed', String(c.id === state.cat)); b.onclick = function () { state.cat = c.id; bar.querySelectorAll('.cc-chip').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); list(); }; });
    }
    root.appendChild(out); list();
  }
  /** แสดงเนื้อหาหนึ่งประเภทลงใน element */
  function show(root, kind, o) {
    o = o || {}; var state = { q: '', cat: '' }, old = saved();
    if (old) draw(root, kind, o, old, state); else root.replaceChildren(el('p', 'cc-note', 'กำลังโหลด…'));
    return load().then(function (r) { if (!old || JSON.stringify([old.cats, old.items]) !== JSON.stringify([r.cats, r.items])) draw(root, kind, o, r, state); }, function (e) {
      if (old) return; var box = el('p', 'cc-note', e.message + ' '), b = box.appendChild(el('button', 'cc-go', 'ลองใหม่')); b.type = 'button'; b.onclick = function () { show(root, kind, o); }; root.replaceChildren(box);
    });
  }
  window.CMSContent = { show: show, load: load };
})();
