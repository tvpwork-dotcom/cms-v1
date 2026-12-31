/* ---------- เปิด-ปิดเว็บและแท็บ: เขียนไฟล์สถานะชุดเดิม เว็บเดิมจึงไม่ต้องแก้ ----------
 * ตัวจริงคือไฟล์ใน GitHub (อ่านก่อนเขียนทุกครั้งพร้อม sha) จึงไม่ทับการแก้ที่มาก่อน
 * โหมดคู่ขนานเขียนเฉพาะไฟล์ทดลองใน repo cms-v1 โฟลเดอร์ sandbox/ เว็บจริงไม่เปลี่ยน */
var BASE_TABS = (function () {
  var periods = [['range', 'ตามช่วงเวลาที่เลือก'], ['week', 'รายสัปดาห์'], ['month', 'รายเดือน'], ['quarter', 'รายไตรมาส'], ['half', 'ราย 6 เดือน']];
  function group(id, name, subs) { return [[id, name]].concat(subs.map(function (s) { return [id + '/' + s[0], name + ' › ' + s[1]]; })); }
  return {
    province: [['monitor', 'Monitor ผลการดำเนินงาน'], ['exec', 'ภาพรวมจังหวัด'], ['rmonitor', 'Monitor ผลการดำเนินงานเขต1'], ['rexec', 'ภาพรวมเขต1'], ['age', 'ช่วงอายุ'], ['agex', 'ภาพรวมกลุ่มอายุจังหวัด'], ['agetype', 'ภาพรวมกลุ่มอายุแยกประเภทหน่วยบริการ'], ['trend', 'แนวโน้ม'],
      ['district', '7 อำเภอ'], ['facility', 'หน่วยบริการในอำเภอ'], ['ranking', 'จัดอันดับทั้งจังหวัด'], ['type', 'ประเภทหน่วยบริการ'], ['gender', 'เพศ'], ['status', 'สถานะลงทะเบียน'], ['cross', 'หลายมิติ'],
      ['onepage', 'รายงานผู้บริหาร'], ['data', 'ฐานข้อมูลและส่งออก'], ['quality', 'คุณภาพข้อมูลและประวัติ'], ['exec2', 'ภาพรวมแม่ฮ่องสอน_v2'], ['region', 'เปรียบเทียบระดับเขต'], ['population', 'ลิงก์ Dashboard ข้อมูลประชากร']],
    v1: [['perf', 'Monitor ผลการดำเนินงาน'], ['monitor', 'ภาพรวมกำกับติดตาม'], ['onepage', 'สรุปผู้บริหาร One Page'], ['compare', 'เทียบจังหวัดและเขต'], ['trend', 'แนวโน้ม'], ['demography', 'อายุและเพศ'], ['status', 'การยกเลิก'], ['facility', 'หน่วยบริการ'], ['data', 'ข้อมูลและคุณภาพ']],
    v2: [].concat(group('overview', 'ภาพรวม', [['summary', 'สรุปภาพรวม']]), group('perf', 'Monitor ผลการดำเนินงาน', [['calendar', 'ปฏิทิน']]),
      group('result', 'ผลการดำเนินงาน', [['district', 'เปรียบเทียบอำเภอ'], ['age', 'กลุ่มอายุ เปรียบเทียบอำเภอ']]), group('monitor', 'Monitor ตามช่วงเวลา', periods),
      group('coverage', 'Monitor ความครอบคลุม', [['unit', 'รายหน่วยบริการ'], ['age', 'รายกลุ่มอายุ']]), group('trend', 'แนวโน้มผลการดำเนินงาน', periods), group('covtrend', 'แนวโน้มความครอบคลุม', periods),
      [['population', 'ลิงก์ Dashboard ข้อมูลประชากร']]),
    statement: (function () {
      var subs = [['overview', 'ภาพรวม'], ['trend', 'แนวโน้ม'], ['compare', 'เปรียบเทียบ รพ.'], ['fund', 'กองทุนย่อย'], ['multi', 'วิเคราะห์หลายมิติ'], ['quality', 'ตรวจสอบและส่งออก']];
      return group('claim', 'สรุปชดเชยจากยอดคำนวณ (Claim)', subs).concat(group('statement', 'สรุปการชดเชยค่าบริการ Statement', subs));
    })()
  };
})();
var SITE_TABS = BASE_TABS;
/* ป้ายบอกว่าใครเป็นผู้เขียนไฟล์สถานะ (หลังบ้านข้อมูลเดิมเขียนตอนสลับ) */
var MARKER = 'site-admin.json';

function place_(file, sandbox) {
  return sandbox ? { repo: setting_('SANDBOX_REPO'), branch: setting_('SANDBOX_BRANCH'), path: 'sandbox/' + file }
    : { repo: setting_('STATUS_REPO'), branch: setting_('STATUS_BRANCH'), path: 'docs/data/' + file };
}
function apiUrl_(p) { return 'https://api.github.com/repos/' + p.repo + '/contents/' + p.path; }
function ghHeaders_() {
  var token = setting_('GITHUB_TOKEN');
  if (!token) throw new UserError_('ยังไม่ได้ใส่ GITHUB_TOKEN ใน Script Properties จึงอ่านหรือเปลี่ยนสถานะเว็บไม่ได้');
  return { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };
}
/** อ่านหลายไฟล์พร้อมกัน คืน {json, sha} หรือ null เมื่อไม่มีไฟล์ */
function ghRead_(places) {
  var headers = ghHeaders_();
  return UrlFetchApp.fetchAll(places.map(function (p) {
    return { url: apiUrl_(p) + '?ref=' + encodeURIComponent(p.branch), headers: headers, muteHttpExceptions: true };
  })).map(function (res) {
    if (res.getResponseCode() === 404) return null;
    if (res.getResponseCode() !== 200) throw new Error('GitHub HTTP ' + res.getResponseCode());
    var f = JSON.parse(res.getContentText());
    var bytes = Utilities.base64Decode(String(f.content).replace(/\s/g, ''));
    return { json: JSON.parse(Utilities.newBlob(bytes).getDataAsString('UTF-8')), sha: f.sha };
  });
}
function ghWrite_(p, json, sha, message) {
  var body = { message: message, branch: p.branch, content: Utilities.base64Encode(JSON.stringify(json), Utilities.Charset.UTF_8) };
  if (sha) body.sha = sha;
  var res = UrlFetchApp.fetch(apiUrl_(p), { method: 'put', headers: ghHeaders_(), contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
  var code = res.getResponseCode();
  if (code === 409 || code === 422) throw new UserError_('มีการแก้ไฟล์สถานะพร้อมกัน กรุณาโหลดใหม่แล้วลองอีกครั้ง');
  if (code !== 200 && code !== 201) throw new UserError_('เขียนสถานะขึ้น GitHub ไม่สำเร็จ (HTTP ' + code + ') สถานะเว็บไม่เปลี่ยน');
  return JSON.parse(res.getContentText()).content.sha;
}
function strings_(v) { return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }) : []; }
function statusView_(f, sandbox) {
  var s = f.json;
  return { open: s.open !== false, message: String(s.message || ''), updated_at: String(s.updated_at || ''), login_required: s.login_required === true,
    hidden_tabs: strings_(s.hidden_tabs), login_tabs: strings_(s.login_tabs), sha: f.sha, sandbox: sandbox };
}
/** ไฟล์ในโฟลเดอร์หนึ่ง คืน {ชื่อ: sha} ไม่มีโฟลเดอร์ = ว่าง */
function ghList_(places) {
  var headers = ghHeaders_();
  return UrlFetchApp.fetchAll(places.map(function (p) {
    return { url: apiUrl_(p).replace(/\/$/, '') + '?ref=' + encodeURIComponent(p.branch), headers: headers, muteHttpExceptions: true };
  })).map(function (res) {
    if (res.getResponseCode() === 404) return {};
    if (res.getResponseCode() !== 200) throw new Error('GitHub HTTP ' + res.getResponseCode());
    var out = {};
    JSON.parse(res.getContentText()).forEach(function (f) { if (f.type === 'file') out[f.name] = f.sha; });
    return out;
  });
}
/** เนื้อไฟล์ตาม sha: เนื้อของ sha เดิมไม่มีวันเปลี่ยน จึงจำไว้ได้ เว็บมากเท่าใดก็ขอจาก GitHub เฉพาะไฟล์ที่เปลี่ยน */
function blobs_(want) {
  var cache = CacheService.getScriptCache(), out = {}, keys = want.map(function (w) { return 'blob:' + w.sha; });
  var hit = keys.length ? cache.getAll(keys) : {}, miss = [];
  want.forEach(function (w, i) { if (hit[keys[i]]) out[w.sha] = JSON.parse(hit[keys[i]]); else if (!miss.some(function (m) { return m.sha === w.sha; })) miss.push(w); });
  if (miss.length) {
    var headers = ghHeaders_();
    UrlFetchApp.fetchAll(miss.map(function (m) { return { url: 'https://api.github.com/repos/' + m.repo + '/git/blobs/' + m.sha, headers: headers, muteHttpExceptions: true }; })).forEach(function (res, i) {
      if (res.getResponseCode() !== 200) throw new Error('GitHub HTTP ' + res.getResponseCode());
      var text = Utilities.newBlob(Utilities.base64Decode(String(JSON.parse(res.getContentText()).content).replace(/\s/g, ''))).getDataAsString('UTF-8');
      out[miss[i].sha] = JSON.parse(text);
      cache.put('blob:' + miss[i].sha, text, 21600);
    });
  }
  return out;
}
/** สถานะทุกเว็บที่ใช้อยู่; โหมดคู่ขนานใช้ไฟล์ทดลองถ้ามี ไม่มีก็แสดงค่าจริง (อ่านอย่างเดียว) */
function readStatuses_() {
  var keys = Object.keys(SITES).filter(function (k) { return !SITES[k].archived; }), sandbox = mode_() !== 'live', out = {};
  var dirs = ghList_([place_('', false)].concat(sandbox ? [place_('', true)] : [])), pick = {};
  keys.forEach(function (k) {
    var f = SITES[k].file, test = sandbox && !SITES[k].locked && dirs[1][f];
    if (test || dirs[0][f]) pick[k] = { sha: test || dirs[0][f], repo: place_(f, !!test).repo, sandbox: !!test };
  });
  var json = blobs_(Object.keys(pick).map(function (k) { return pick[k]; }));
  Object.keys(pick).forEach(function (k) { out[k] = statusView_({ json: json[pick[k].sha], sha: pick[k].sha }, pick[k].sandbox); });
  return out;
}
/** เขียนหลายไฟล์ใน commit เดียว: สำเร็จทั้งหมดหรือไม่เปลี่ยนเลย และเว็บเผยแพร่ใหม่ครั้งเดียว
 * make(files) รับ {ไฟล์: {json, sha}|null} ที่อ่าน ณ commit ล่าสุด คืน {ไฟล์: json ใหม่} */
function ghCommit_(files, sandbox, message, make) {
  var at = place_('', sandbox), root = 'https://api.github.com/repos/' + at.repo + '/git/', headers = ghHeaders_();
  function call(method, path, body) {
    var o = { method: method, headers: headers, muteHttpExceptions: true };
    if (body) { o.contentType = 'application/json'; o.payload = JSON.stringify(body); }
    var res = UrlFetchApp.fetch(root + path, o), code = res.getResponseCode();
    if (method === 'patch' && (code === 409 || code === 422)) throw new UserError_('มีการแก้ไฟล์สถานะพร้อมกัน กรุณาโหลดใหม่แล้วลองอีกครั้ง');
    if (code !== 200 && code !== 201) throw new UserError_('เขียนสถานะขึ้น GitHub ไม่สำเร็จ (HTTP ' + code + ') สถานะเว็บไม่เปลี่ยน');
    return JSON.parse(res.getContentText());
  }
  var head = call('get', 'ref/heads/' + at.branch).object.sha;
  var got = ghRead_(files.map(function (f) { var p = place_(f, sandbox); p.branch = head; return p; })), now = {};
  files.forEach(function (f, i) { now[f] = got[i]; });
  var next = make(now), names = Object.keys(next);
  if (!names.length) return;
  var tree = call('post', 'trees', { base_tree: call('get', 'commits/' + head).tree.sha, tree: names.map(function (f) { return { path: place_(f, sandbox).path, mode: '100644', type: 'blob', content: JSON.stringify(next[f]) }; }) });
  var commit = call('post', 'commits', { message: message, tree: tree.sha, parents: [head] });
  call('patch', 'refs/heads/' + at.branch, { sha: commit.sha, force: false });
}
function isoNow_() { return Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss") + '+07:00'; }
/** ตอนใช้จริง ต้องเป็น CMS เท่านั้นที่เขียนไฟล์สถานะ */
function requireWriter_(sandbox) {
  if (mode_() === 'frozen') throw new UserError_(MSG.frozen);
  if (sandbox) return;
  var m = ghRead_([place_(MARKER, false)])[0];
  if (!(m && m.json.managed_by === 'cms')) throw new UserError_('หลังบ้านเดิมยังเป็นผู้เขียนไฟล์สถานะอยู่ จึงไม่บันทึกเพื่อกันค่าทับกัน');
}
/** สร้างไฟล์สถานะของเว็บที่ยังไม่มี ไม่แตะไฟล์ที่มีอยู่
 * เริ่มแบบเปิดเว็บและบังคับล็อกอิน เว้นแต่ open; ตอนใช้จริงครั้งแรก ใช้ค่าล็อกอินและแท็บที่ตั้งไว้ในไฟล์ทดลองช่วงคู่ขนาน */
function initStatuses_(ids, open) {
  var sandbox = mode_() !== 'live';
  requireWriter_(sandbox);
  var tried = {};
  if (!sandbox) {
    var dir = ghList_([place_('', true)])[0], want = ids.filter(function (k) { return dir[SITES[k].file]; }).map(function (k) { return { id: k, sha: dir[SITES[k].file], repo: place_('', true).repo }; });
    var json = blobs_(want);
    want.forEach(function (w) { tried[w.id] = json[w.sha]; });
  }
  ghCommit_(ids.map(function (k) { return SITES[k].file; }), sandbox, '[site] สร้างไฟล์สถานะ ' + ids.length + ' เว็บ', function (now) {
    var out = {};
    ids.forEach(function (k) {
      if (now[SITES[k].file]) return;
      var t = tried[k];
      out[SITES[k].file] = { open: true, message: '', updated_at: isoNow_(), login_required: t ? t.login_required !== false : !open, hidden_tabs: strings_(t && t.hidden_tabs), login_tabs: strings_(t && t.login_tabs) };
    });
    return out;
  });
}
var BULK_SITE = {
  open: ['เปิดเว็บไซต์', function (s) { s.open = true; }],
  close: ['ปิดปรับปรุง', function (s, message) { s.open = false; if (message) s.message = message; }],
  login_on: ['บังคับล็อกอินทั้งเว็บ', function (s) { s.login_required = true; }],
  login_off: ['เลิกบังคับล็อกอิน', function (s) { s.login_required = false; }]
};
/** สั่งหลายเว็บพร้อมกัน: q.items = [{site, sha}] ตามที่ผู้ใช้เห็นบนจอ */
function bulkSites_(q, me) {
  var job = has_(BULK_SITE, String(q.do)) ? BULK_SITE[q.do] : null, items = Array.isArray(q.items) ? q.items : [];
  if (!job || !items.length || items.length > MAX_SITES) throw new UserError_('คำสั่งไม่ถูกต้อง');
  var seen = {};
  items.forEach(function (i) {
    var k = String(i && i.site);
    if (!has_(SITES, k) || SITES[k].archived || seen[k]) throw new UserError_('ชื่อเว็บไซต์ไม่ถูกต้อง');
    if (SITES[k].locked) throw new UserError_(SITES[k].name + ' ระงับการใช้งานชั่วคราว แก้จาก CMS ไม่ได้');
    seen[k] = true;
  });
  return locked_(function () {
    var sandbox = mode_() !== 'live', message = String(q.message || '').trim().slice(0, 300), done = [];
    requireWriter_(sandbox);
    var files = items.map(function (i) { return SITES[i.site].file; });
    var real = sandbox ? ghRead_(files.map(function (f) { return place_(f, false); })) : [];
    ghCommit_(files, sandbox, '[site] ' + (sandbox ? 'ทดลอง ' : '') + job[0] + ' ' + items.length + ' เว็บ', function (now) {
      var out = {};
      items.forEach(function (i, n) {
        var base = now[files[n]] || real[n];
        if (!base) throw new UserError_('ไม่พบไฟล์สถานะของ ' + SITES[i.site].name);
        if (base.sha !== i.sha) throw new UserError_('มีคนแก้สถานะ ' + SITES[i.site].name + ' หลังจากคุณเปิดหน้านี้ กรุณากดโหลดใหม่ก่อน');
        var next = JSON.parse(JSON.stringify(base.json));
        job[1](next, message);
        if (JSON.stringify(next) === JSON.stringify(base.json)) return;
        next.updated_at = isoNow_();
        out[files[n]] = next; done.push(i.site);
      });
      return out;
    });
    if (done.length) audit_(me.email, 'site', '', done.length === 1 ? done[0] : '', (sandbox ? '(ไฟล์ทดลอง) ' : '') + job[0] + (done.length > 1 ? ' ' + done.length + ' เว็บ: ' + done.map(function (k) { return SITES[k].name; }).join(', ') : ''));
    return ok_({ changed: done.length, statuses: readStatuses_(), audit: auditFor_(me) });
  });
}
/** บันทึกทั้งสถานะเว็บและสิทธิ์แท็บในครั้งเดียว */
function saveSite_(q, me) {
  var site = String(q.site), s = q.state || {};
  if (!has_(SITES, site) || SITES[site].archived) throw new UserError_('ชื่อเว็บไซต์ไม่ถูกต้อง');
  if (SITES[site].locked) throw new UserError_('เว็บนี้ระงับการใช้งานชั่วคราว แก้จาก CMS ไม่ได้');
  if (mode_() === 'frozen') throw new UserError_(MSG.frozen);
  if (typeof s.open !== 'boolean' || typeof s.login_required !== 'boolean' || !Array.isArray(s.hidden_tabs) || !Array.isArray(s.login_tabs)) throw new UserError_('ข้อมูลสถานะไม่ถูกต้อง');
  var ids = SITE_TABS[site].map(function (t) { return t[0]; });
  if (s.hidden_tabs.concat(s.login_tabs).some(function (t) { return ids.indexOf(t) < 0; })) throw new UserError_('ไม่รู้จักแท็บที่เลือก');
  return locked_(function () {
    var sandbox = mode_() !== 'live', real = place_(SITES[site].file, false), target = place_(SITES[site].file, sandbox);
    var got = ghRead_([real, target, place_(MARKER, false)]);
    if (!sandbox && !(got[2] && got[2].json.managed_by === 'cms')) throw new UserError_('หลังบ้านเดิมยังเป็นผู้เขียนไฟล์สถานะอยู่ จึงไม่บันทึกเพื่อกันค่าทับกัน');
    var base = got[1] || got[0];
    if (!base) throw new UserError_('ไม่พบไฟล์สถานะของเว็บนี้');
    if (q.sha !== base.sha) throw new UserError_('มีคนแก้สถานะเว็บนี้หลังจากคุณเปิดหน้านี้ กรุณากดโหลดใหม่ก่อน');
    var old = base.json, next = {};
    Object.keys(old).forEach(function (k) { next[k] = old[k]; });
    // แท็บที่ปิดไว้แต่ CMS ไม่รู้จัก คงไว้ ไม่เผยเอง; แท็บที่อยู่ทั้งสองรายการถือว่าปิด
    var other = strings_(old.hidden_tabs).filter(function (t) { return ids.indexOf(t) < 0; });
    next.open = s.open;
    next.message = String(s.message || '').trim().slice(0, 300);
    next.login_required = s.login_required;
    next.hidden_tabs = ids.filter(function (t) { return s.hidden_tabs.indexOf(t) >= 0; }).concat(other);
    next.login_tabs = ids.filter(function (t) { return s.login_tabs.indexOf(t) >= 0 && s.hidden_tabs.indexOf(t) < 0; })
      .concat(strings_(old.login_tabs).filter(function (t) { return ids.indexOf(t) < 0; }));
    next.updated_at = isoNow_();
    var note = siteNote_(old, next, SITE_TABS[site]);
    if (!note) return ok_({ site: site, status: statusView_(base, !!got[1] && sandbox), unchanged: true });
    // ไม่ใส่อีเมลผู้ดูแลในข้อความ commit เพราะ repo เป็นสาธารณะ (ดูว่าใครแก้ได้ในเมนูประวัติ)
    var sha = ghWrite_(target, next, got[1] ? got[1].sha : '', '[site] ' + (sandbox ? 'ทดลอง ' : '') + SITES[site].name + ': ' + note.slice(0, 200));
    audit_(me.email, 'site', '', site, (sandbox ? '(ไฟล์ทดลอง) ' : '') + note);
    return ok_({ site: site, status: statusView_({ json: next, sha: sha }, sandbox), audit: auditFor_(me) });
  });
}
/** สรุปสิ่งที่เปลี่ยนเป็นข้อความ ว่าง = ไม่มีอะไรเปลี่ยน */
function siteNote_(a, b, tabs) {
  function level(s, id) { return strings_(s.hidden_tabs).indexOf(id) >= 0 ? 'ปิด' : strings_(s.login_tabs).indexOf(id) >= 0 ? 'ต้อง log in' : 'สาธารณะ'; }
  var out = [];
  if ((a.open !== false) !== b.open) out.push(b.open ? 'เปิดเว็บไซต์' : 'ปิดปรับปรุง');
  if (String(a.message || '') !== b.message) out.push('แก้ข้อความแจ้ง');
  if ((a.login_required === true) !== b.login_required) out.push(b.login_required ? 'บังคับล็อกอินทั้งเว็บ' : 'เลิกบังคับล็อกอิน');
  tabs.forEach(function (t) { if (level(a, t[0]) !== level(b, t[0])) out.push(t[1] + ': ' + level(b, t[0])); });
  return out.join(' · ');
}
