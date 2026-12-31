// รวมไฟล์ backend/cms/*.gs เป็นไฟล์เดียวสำหรับวางใน Apps Script
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '../backend/cms'), out = path.join(dir, 'dist');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.gs')).sort();
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'Code.gs'), files.map((f) => `/* ===== ${f} ===== */\n` + fs.readFileSync(path.join(dir, f), 'utf8')).join('\n'));
console.log('backend/cms/dist/Code.gs');
