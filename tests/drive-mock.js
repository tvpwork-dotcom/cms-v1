// Google Drive จำลอง (ไม่ใช่การทดสอบกับ Google จริง)
module.exports = function drive(s) {
  const files = {}; let n = 0; const old = s.w.fetch, ctx = s.cms.ctx, d = { files, down: false };
  const reply = (code, body) => ({ getResponseCode: () => code, getContentText: () => JSON.stringify(body), getContent: () => body });
  ctx.ScriptApp.getOAuthToken = () => 'drive-token';
  ctx.UrlFetchApp.fetch = (url, o = {}) => {
    const m = /^https:\/\/www\.googleapis\.com\/(upload\/)?drive\/v3\/files(?:\/(\w+))?(\?.*)?$/.exec(url); if (!m) return old(url, o);
    if (d.down || o.headers.Authorization !== 'Bearer drive-token') return reply(503, {});
    if (!m[2]) { const id = 'drv' + ++n; files[id] = JSON.parse(o.payload); return reply(200, { id }); }
    const f = files[m[2]]; if (!f) return reply(404, {});
    if (m[1]) { f.bytes = [...o.payload]; return reply(200, {}); }
    if (/alt=media/.test(m[3] || '')) return f.trashed ? reply(404, {}) : reply(200, f.bytes);
    Object.assign(f, JSON.parse(o.payload)); return reply(200, {});
  };
  return d;
};
