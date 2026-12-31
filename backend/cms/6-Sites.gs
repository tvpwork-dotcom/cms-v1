/* ---------- เปิด-ปิดเว็บและแท็บ: เขียนไฟล์สถานะชุดเดิม เว็บเดิมจึงไม่ต้องแก้ ----------
 * ตัวจริงคือไฟล์ใน GitHub (อ่านก่อนเขียนทุกครั้งพร้อม sha) จึงไม่ทับการแก้ที่มาก่อน
 * โหมดคู่ขนานเขียนเฉพาะไฟล์ทดลองใน repo cms-v1 โฟลเดอร์ sandbox/ เว็บจริงไม่เปลี่ยน */
var SITE_TABS = (function () {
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
/** สถานะทุกเว็บ; โหมดคู่ขนานใช้ไฟล์ทดลองถ้ามี ไม่มีก็แสดงค่าจริง (อ่านอย่างเดียว) */
function readStatuses_() {
  var keys = Object.keys(SITES), sandbox = mode_() !== 'live';
  var places = keys.map(function (k) { return place_(SITES[k].file, false); });
  if (sandbox) places = places.concat(keys.map(function (k) { return place_(SITES[k].file, true); }));
  var files = ghRead_(places), out = {};
  keys.forEach(function (k, i) {
    var test = sandbox && !SITES[k].locked ? files[keys.length + i] : null, f = test || files[i];
    if (f) out[k] = statusView_(f, !!test);
  });
  return out;
}
/** บันทึกทั้งสถานะเว็บและสิทธิ์แท็บในครั้งเดียว */
function saveSite_(q, me) {
  var site = String(q.site), s = q.state || {};
  if (!has_(SITES, site)) throw new UserError_('ชื่อเว็บไซต์ไม่ถูกต้อง');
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
    next.updated_at = Utilities.formatDate(new Date(), 'Asia/Bangkok', "yyyy-MM-dd'T'HH:mm:ss") + '+07:00';
    var note = siteNote_(old, next, SITE_TABS[site]);
    if (!note) return ok_({ site: site, status: statusView_(base, !!got[1] && sandbox), unchanged: true });
    // ไม่ใส่อีเมลผู้ดูแลในข้อความ commit เพราะ repo เป็นสาธารณะ (ดูว่าใครแก้ได้ในเมนูประวัติ)
    var sha = ghWrite_(target, next, got[1] ? got[1].sha : '', '[site] ' + (sandbox ? 'ทดลอง ' : '') + SITES[site].name + ': ' + note.slice(0, 200));
    audit_(me.email, 'site', '', site, (sandbox ? '(ไฟล์ทดลอง) ' : '') + note);
    return ok_({ site: site, status: statusView_({ json: next, sha: sha }, sandbox), audit: recentAudit_() });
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
