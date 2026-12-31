// บริการ Google จำลองในเครื่อง (ไม่ใช่การทดสอบกับ Google จริง) หลายโปรเจกต์ใช้ชีต GitHub และอีเมลชุดเดียวกันได้
const fs = require('fs'), path = require('path'), vm = require('vm'), crypto = require('crypto');
const OWNER = 'owner@example.com';
const signed = (buf) => [...buf].map((b) => (b > 127 ? b - 256 : b));
const bytes = (v) => (typeof v === 'string' ? Buffer.from(v, 'utf8') : Buffer.from(v.map((b) => b & 255)));

function world() {
  const w = { books: {}, mails: [], github: {}, commits: [], clock: null, web: {}, githubDown: false, user: OWNER };
  let n = 0;
  const makeSheet = () => {
    const s = { data: [], max: 1000 };
    const width = () => Math.max(1, ...s.data.map((r) => r.length));
    const api = {
      raw: s,
      getMaxRows: () => s.max, insertRowsAfter: (at, k) => { s.max += k; }, setFrozenRows() {},
      getLastRow: () => { let i = s.data.length; while (i && s.data[i - 1].every((c) => c === '')) i--; return i; },
      clearContents() { s.data = []; },
      appendRow(r) { const at = api.getLastRow(); s.data[at] = r.map(clean); },
      deleteRows(at, k) { s.data.splice(at - 1, k); },
      getDataRange: () => ({ getValues: () => { w.reads = (w.reads || 0) + 1; const l = Math.max(1, api.getLastRow()), c = width(); return Array.from({ length: l }, (_, i) => Array.from({ length: c }, (_, j) => (s.data[i] || [])[j] ?? '')); } }),
      getRange(r, c, rows = 1, cols = 1) {
        if (typeof r === 'string') return { setNumberFormat() {} };
        if (rows < 1 || r + rows - 1 > s.max) throw new Error('range outside sheet');
        const each = (f) => { for (let i = 0; i < rows; i++) { const row = (s.data[r - 1 + i] = s.data[r - 1 + i] || []); for (let j = 0; j < cols; j++) f(row, c - 1 + j, i, j); } };
        return {
          setNumberFormat() {}, clearContent() { each((row, k) => { row[k] = ''; }); },
          setValues(v) { if (v.length !== rows || v.some((x) => x.length !== cols)) throw new Error('size mismatch'); each((row, k, i, j) => { row[k] = clean(v[i][j]); }); },
          getValues() { const o = []; each((row, k, i, j) => { (o[i] = o[i] || [])[j] = row[k] ?? ''; }); return o; }
        };
      }
    };
    return api;
  };
  const clean = (v) => (typeof v === 'string' && v[0] === "'" ? v.slice(1) : v); // ชีตจริงตัดเครื่องหมาย ' นำหน้า
  w.book = (title) => {
    const id = 'book' + ++n, sheets = {};
    const b = (w.books[id] = {
      title, sheets, getId: () => id, getUrl: () => 'https://docs.example.com/' + id,
      getSheetByName: (k) => sheets[k] || null, insertSheet: (k) => (sheets[k] = makeSheet()),
      copy(name) { const c = w.book(name); Object.keys(sheets).forEach((k) => { c.insertSheet(k).raw.data = sheets[k].raw.data.map((r) => r.slice()); }); return c; }
    });
    return b;
  };
  const reply = (code, text) => ({ getResponseCode: () => code, getContentText: () => text });
  w.fetch = (url, o = {}) => {
    if (w.web[url]) return reply(200, w.web[url](o.payload));
    w.calls = (w.calls || 0) + 1;
    const sha1 = (t) => crypto.createHash('sha1').update(t).digest('hex');
    const g = url.match(/^https:\/\/api\.github\.com\/repos\/([^/]+\/[^/]+)\/git\/(.+)$/);
    if (g) {
      if (w.githubDown) return reply(503, '');
      if (o.headers.Authorization !== 'Bearer test-token') return reply(401, '');
      const [, repo, p] = g, b = o.payload && JSON.parse(o.payload), head = () => sha1(repo + JSON.stringify(Object.entries(w.github).filter(([k]) => k.startsWith(repo)).sort()));
      w.objects = w.objects || {};
      const keep = (x) => { const id = sha1(JSON.stringify(x) + Math.random()); w.objects[id] = x; return id; };
      if (p.startsWith('blobs/')) { const t = Object.values(w.github).find((x) => sha1(x) === p.slice(6)); return t === undefined ? reply(404, '') : reply(200, JSON.stringify({ content: Buffer.from(t).toString('base64').replace(/(.{60})/g, '$1\n') })); }
      if (p === 'ref/heads/main') return reply(200, JSON.stringify({ object: { sha: head() } }));
      if (p.startsWith('commits/')) return reply(200, JSON.stringify({ tree: { sha: 'base' } }));
      if (p === 'trees') return reply(201, JSON.stringify({ sha: keep(b.tree) }));
      if (p === 'commits') { const c = keep(b); if (w.beforePatch) { w.beforePatch(); w.beforePatch = null; } return reply(201, JSON.stringify({ sha: c })); }
      if (p === 'refs/heads/main' && o.method === 'patch') {
        const c = w.objects[b.sha];
        if (b.force !== false || c.parents[0] !== head()) return reply(422, '');
        w.objects[c.tree].forEach((f) => { w.github[repo + ':' + f.path] = f.content; });
        w.commits.push({ key: repo, message: c.message, files: w.objects[c.tree].length });
        return reply(200, '{}');
      }
      return reply(404, '');
    }
    const m = url.match(/^https:\/\/api\.github\.com\/repos\/([^/]+\/[^/]+)\/contents\/([^?]+)/);
    if (!m) return reply(404, '');
    if (w.githubDown) return reply(503, '');
    if (o.headers.Authorization !== 'Bearer test-token') return reply(401, '');
    const key = m[1] + ':' + m[2], cur = w.github[key], sha = (t) => crypto.createHash('sha1').update(t).digest('hex');
    if (o.method === 'put') {
      const b = JSON.parse(o.payload);
      if ((cur === undefined ? undefined : sha(cur)) !== b.sha) return reply(409, '');
      w.github[key] = Buffer.from(b.content, 'base64').toString('utf8');
      w.commits.push({ key, message: b.message });
      return reply(cur === undefined ? 201 : 200, JSON.stringify({ content: { sha: sha(w.github[key]) } }));
    }
    if (cur === undefined) {
      const dir = Object.keys(w.github).filter((k) => k.startsWith(key + '/') && !k.slice(key.length + 1).includes('/'));
      return dir.length ? reply(200, JSON.stringify(dir.map((k) => ({ type: 'file', name: k.slice(key.length + 1), sha: sha(w.github[k]) })))) : reply(404, '');
    }
    if (/raw/.test(o.headers.Accept)) return reply(200, cur);
    return reply(200, JSON.stringify({ sha: sha(cur), content: Buffer.from(cur).toString('base64').replace(/(.{60})/g, '$1\n') }));
  };
  /** สร้างโปรเจกต์ Apps Script หนึ่งโปรเจกต์ */
  w.project = (files, props = {}) => {
    const cache = {};
    const get = (k) => (cache[k] && cache[k].until > (w.clock || Date.now()) ? cache[k].v : null);
    const store = {
      getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = String(v); }, deleteProperty: (k) => { delete props[k]; },
      getProperties: () => ({ ...props }), setProperties: (o) => { Object.assign(props, o); }
    };
    const logs = [];
    const FakeDate = class extends Date { constructor(...a) { if (a.length) super(...a); else super(w.clock || Date.now()); } static now() { return w.clock || Date.now(); } };
    const ctx = {
      Date: FakeDate, console: { error(m) { logs.push('error: ' + m); } }, Logger: { log(m) { logs.push(String(m)); } },
      PropertiesService: { getScriptProperties: () => store },
      CacheService: { getScriptCache: () => ({ get, put: (k, v, s) => { cache[k] = { v, until: (w.clock || Date.now()) + s * 1000 }; }, remove: (k) => { delete cache[k]; },
        getAll: (ks) => { const o = {}; ks.forEach((k) => { if (get(k) !== null) o[k] = get(k); }); return o; } }) },
      LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
      SpreadsheetApp: { flush() {}, create: (t) => w.book(t), openById: (id) => { if (!w.books[id]) throw new Error('no sheet'); return w.books[id]; } },
      Session: { getActiveUser: () => ({ getEmail: () => w.user }), getEffectiveUser: () => ({ getEmail: () => OWNER }) },
      Utilities: {
        Charset: { UTF_8: 'utf8' }, DigestAlgorithm: { SHA_256: 'sha256' }, MacAlgorithm: { HMAC_SHA_1: 'sha1' }, sleep() {},
        getUuid: () => crypto.randomUUID(),
        formatDate: (d, z, f) => { const t = new Date(+d + 7 * 3600000).toISOString(); return f.includes("'T'") ? t.slice(0, 19) : t.slice(0, 19).replace('T', ' '); },
        computeDigest: (a, s) => signed(crypto.createHash('sha256').update(s).digest()),
        computeHmacSignature: (a, v, k) => signed(crypto.createHmac(a, bytes(k)).update(bytes(v)).digest()),
        computeHmacSha256Signature: (v, k) => signed(crypto.createHmac('sha256', k).update(v).digest()),
        base64Encode: (s) => Buffer.from(s, 'utf8').toString('base64'), base64Decode: (s) => signed(Buffer.from(s, 'base64')),
        newBlob: (b) => ({ getDataAsString: () => bytes(b).toString('utf8') })
      },
      MailApp: { sendEmail: (to, subject, body) => w.mails.push({ to, subject, body }) },
      UrlFetchApp: { fetch: w.fetch, fetchAll: (l) => l.map((r) => w.fetch(r.url, r)) },
      ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (t) => ({ text: t, setMimeType() { return this; } }) },
      HtmlService: { createHtmlOutput: (h) => ({ h, setTitle() { return this; } }), createHtmlOutputFromFile: (f) => ({ file: f, setTitle() { return this; }, addMetaTag() { return this; } }) },
      ScriptApp: {}, HCCore: { DISTRICTS: [] }
    };
    vm.createContext(ctx);
    files.forEach((f) => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), ctx, { filename: f }));
    const post = (text) => { vm.runInContext('typeof book_ === "undefined" || (book_ = null)', ctx); return ctx.doPost({ postData: { contents: text } }).text; };
    return { ctx, props, cache, logs, post, call: (q) => JSON.parse(post(JSON.stringify(q))) };
  };
  return w;
}
/** รหัส 6 หลักแบบเดียวกับแอป Authenticator คำนวณแยกจากโค้ดหลังบ้าน */
function totp(secretB32, ms) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const bits = [...secretB32].map((c) => A.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(Math.floor(ms / 30000)));
  const h = crypto.createHmac('sha1', key).update(msg).digest(), o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1000000).padStart(6, '0');
}
const CMS_FILES = fs.readdirSync(path.join(__dirname, '../backend/cms')).filter((f) => f.endsWith('.gs')).sort().map((f) => 'backend/cms/' + f);
module.exports = { world, totp, OWNER, CMS_FILES };
