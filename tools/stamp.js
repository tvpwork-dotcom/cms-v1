// ใช้ตอนเผยแพร่เท่านั้น: ใส่ ?v=<commit> ให้ทุกไฟล์ที่หน้าเว็บเรียก เพราะ Cloudflare จำไฟล์ไว้ 4 ชั่วโมง
const fs = require('fs'), path = require('path');
const root = process.argv[2] || path.join(__dirname, '../frontend'), v = (process.env.GITHUB_SHA || String(Date.now())).slice(0, 10);
const edit = (f, re) => { const p = path.join(root, f), s = fs.readFileSync(p, 'utf8'); fs.writeFileSync(p, s.replace(re, (m, a, b) => `${a}?v=${v}${b}`)); };
edit('index.html', /((?:src|href)="(?:config|assets\/[\w/-]+)\.(?:js|css))(?:\?v=[^"]*)?(")/g);
fs.readdirSync(path.join(root, 'assets/js')).forEach((f) => edit('assets/js/' + f, /(from '\.\/[\w-]+\.js)(')/g));
