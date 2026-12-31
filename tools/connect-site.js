// ใส่บรรทัดเชื่อม CMS ลงในไฟล์ HTML ของเว็บเดิม: node tools/connect-site.js <ไฟล์.html> <รหัสเว็บ> "<ชื่อเว็บ>"
// แก้เฉพาะบรรทัดเชื่อมและ CSP (ถ้ามี) รันซ้ำได้ไม่ใส่ซ้ำ
const fs = require('fs');
const HOME = 'https://cms-v1.datamindsets.net';
const NEED = { 'script-src': [HOME], 'connect-src': ['https://health-checkup-mhs70.datamindsets.net', 'https://raw.githubusercontent.com', 'https://script.google.com', 'https://script.googleusercontent.com'], 'img-src': ['data:'], 'style-src': ["'unsafe-inline'"] };
function connect(html, id, title) {
  if (html.includes(HOME + '/connect.js')) return html;
  const esc = title.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'), nl = html.includes('\r\n') ? '\r\n' : '\n';
  const tag = `<script src="${HOME}/connect.js" data-site="${id}" data-title="${esc}"></script>`;
  const CSP = /(<meta\s+http-equiv="Content-Security-Policy"\s+content=")([^"]*)("\s*\/?>)/i;
  html = html.replace(CSP, (_, a, policy, z) => {
    const parts = policy.split(';').map((p) => p.trim().split(/\s+/)).filter((p) => p[0]), base = parts.find((p) => p[0] === 'default-src');
    for (const [name, add] of Object.entries(NEED)) {
      let p = parts.find((x) => x[0] === name);
      if (!p) { if (!base) continue; p = [name, ...base.slice(1)]; parts.push(p); }
      if (p[1] === "'none'") p.splice(1, 1);
      add.forEach((v) => { if (!p.includes(v)) p.push(v); });
    }
    return a + parts.map((p) => p.join(' ')).join('; ') + z;
  });
  // ต้องอยู่หลัง charset และ CSP แต่ก่อนสคริปต์อื่น
  const at = CSP.exec(html) || /<meta\s+charset=[^>]*>/i.exec(html) || /<head[^>]*>/i.exec(html);
  if (!at) throw new Error('ไม่พบ <head>');
  const end = at.index + at[0].length;
  return html.slice(0, end) + nl + tag + html.slice(end);
}
module.exports = connect;
if (require.main === module) {
  const [file, id, title] = process.argv.slice(2);
  if (!title) { console.error('ใช้: node tools/connect-site.js <ไฟล์.html> <รหัสเว็บ> "<ชื่อเว็บ>"'); process.exit(1); }
  fs.writeFileSync(file, connect(fs.readFileSync(file, 'utf8'), id, title)); console.log('แก้แล้ว', file);
}
