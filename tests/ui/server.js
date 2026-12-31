// เปิดหน้าเว็บจริงคู่กับหลังบ้านจริงที่รันบนบริการ Google จำลอง: npm run demo แล้วเปิด http://localhost:8787
const http = require('http'), fs = require('fs'), path = require('path');
const scenario = require('../scenario.js'), { totp } = require('../gas-env.js');
const ROOT = path.join(__dirname, '../../frontend');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
module.exports = function serve(port = 0) {
  const s = scenario(); s.cms.ctx.importNow(); s.cms.ctx.makeMeOwner();
  const server = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/exec') {
      const parts = []; req.on('data', (d) => parts.push(d));
      return req.on('end', () => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(s.cms.post(Buffer.concat(parts).toString('utf8'))); });
    }
    const p = req.url.split('?')[0], file = path.join(ROOT, p === '/' ? 'index.html' : path.normalize(p));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.statusCode = 404; return res.end(); }
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'text/plain');
    if (p === '/config.js') return res.end(fs.readFileSync(file, 'utf8').replace(/apiUrl: '[^']*'/, "apiUrl: '/exec'"));
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((ok) => server.listen(port, '127.0.0.1', () => ok({ s, server, url: `http://127.0.0.1:${server.address().port}/`, code: (email) => { s.step(); return totp(s.secrets[email], s.w.clock); } })));
};
if (require.main === module) module.exports(8787).then(({ url, code, s }) => {
  console.log(`เปิด ${url}\nอีเมล ${s.OWNER} รหัสผ่าน ${s.PW} (ข้อมูลจำลอง)\nกด Enter เพื่อรับรหัส 6 หลัก`);
  process.stdin.on('data', () => console.log(code(s.OWNER)));
});
