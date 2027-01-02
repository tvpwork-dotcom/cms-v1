'use strict';
/* เว็บหน่วยงาน: เนื้อหาและสิทธิ์มาจาก CMS ไฟล์นี้สลับหน้าเท่านั้น */
(async () => {
  const main = document.getElementById('main'), links = Object.fromEntries([...document.querySelectorAll('[data-tab]')].map((a) => [a.dataset.tab, a]));
  const ready = !!(window.CMS && window.CMSContent);
  const need = window.CMS ? await CMS.tabs(links) : []; // แท็บที่ปิดถูกซ่อนแล้ว
  const on = (id) => links[id] && !links[id].hidden;
  function draw() {
    const want = location.hash.slice(1), id = on(want) ? want : Object.keys(links).find(on);
    Object.entries(links).forEach(([k, a]) => (k === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (!id) { main.textContent = 'ยังไม่มีหน้าที่เปิดให้บริการ'; return; }
    if (need.includes(id)) { // ห้ามวาดเนื้อหาของแท็บนี้ก่อนล็อกอิน
      const box = document.createElement('div'), p = document.createElement('p'), b = document.createElement('button');
      box.className = 'box gate'; p.textContent = 'หน้า "' + links[id].textContent + '" ใช้ได้เมื่อเข้าสู่ระบบ'; b.className = 'btn'; b.textContent = 'เข้าสู่ระบบ'; b.onclick = () => CMS.login();
      box.append(p, b); main.replaceChildren(box); return;
    }
    main.replaceChildren(document.getElementById('t-' + id).content.cloneNode(true));
    main.querySelectorAll('[data-need]').forEach((s) => { if (!on(s.dataset.need) || need.includes(s.dataset.need)) s.remove(); });
    main.querySelectorAll('[data-show]').forEach((e) => { if (ready) CMSContent.show(e, e.dataset.show, { limit: Number(e.dataset.limit) || 0 }); else e.textContent = 'โหลดระบบเนื้อหาไม่ได้ กรุณาโหลดหน้าใหม่'; });
  }
  addEventListener('hashchange', () => { if (location.hash === '#main') return; draw(); main.focus({ preventScroll: true }); scrollTo(0, 0); });
  draw();
})();
