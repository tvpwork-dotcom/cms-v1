/* พอร์ตจากระบบสมาชิกเดิมโดยไม่เปลี่ยนวิธีคำนวณ บัญชี รหัสผ่าน และ 2 ชั้นเดิมจึงใช้ต่อได้ */
/* ---------- รหัสผ่านและโทเคน ---------- */
function hex_(bytes) { return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function random_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }
function sha_(text) { return hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)); }
function hash_(password, salt) {
  var pepper = props_().getProperty('PEPPER');
  if (!pepper) throw new Error('ยังไม่ได้ใส่ PEPPER');
  var h = salt;
  for (var i = 0; i < ROUNDS; i++) h = hex_(Utilities.computeHmacSha256Signature(h + '|' + password, pepper, Utilities.Charset.UTF_8));
  return h;
}
function same_(a, b) {
  var d = a.length ^ b.length;
  for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1));
  return d === 0;
}
function goodPassword_(p) {
  return typeof p === 'string' && /^[A-Za-z0-9]{8,64}$/.test(p) && /[A-Z]/.test(p) && /[a-z]/.test(p) && (p.match(/[0-9]/g) || []).length >= 6;
}
function setPassword_(u, password) { u.salt = random_(); u.hash = hash_(password, u.salt); clearTemp_(u); }

function clearTemp_(u) { u.temp_salt = ''; u.temp_hash = ''; u.temp_expires = ''; }
/** 12 ตัว: ตัวใหญ่ 3 ตัวเล็ก 3 ตัวเลข 6 สลับตำแหน่ง ไม่ใช้ตัวที่สับสน (0 O 1 l I) */
function tempPassword_() {
  var r = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, random_() + random_(), Utilities.Charset.UTF_8)
    .concat(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, random_() + random_(), Utilities.Charset.UTF_8))
    .map(function (b) { return b & 255; });
  var n = 0, out = [];
  [['ABCDEFGHJKLMNPQRSTUVWXYZ', 3], ['abcdefghijkmnpqrstuvwxyz', 3], ['23456789', 6]].forEach(function (set) {
    for (var i = 0; i < set[1]; i++) out.push(set[0].charAt(r[n++] % set[0].length));
  });
  for (var i = out.length - 1; i > 0; i--) { var j = r[n++] % (i + 1), t = out[i]; out[i] = out[j]; out[j] = t; }
  return out.join('');
}
/** อีเมลฉบับเดียวมีทั้งลิงก์ตั้งรหัสใหม่และรหัสชั่วคราว เลือกใช้อย่างใดอย่างหนึ่ง ใช้แล้วอีกอย่างหมดผล; ชีตเก็บเฉพาะ hash
 *  note = เหตุผลที่ส่ง (ไม่ระบุ = เจ้าของบัญชีขอเอง รหัสเดิมยังใช้ได้จนกว่าจะตั้งรหัสใหม่) */
function sendTemp_(users, u, site, note) {
  var password = tempPassword_(), token = random_(), expires = String(now_() + RESET_MS), url = siteUrl_(site);
  u.temp_salt = random_(); u.temp_hash = hash_(password, u.temp_salt); u.temp_expires = expires;
  u.reset_hash = sha_(token); u.reset_expires = expires;
  write_('USERS', users);
  return mail_(u.email, 'ตั้งรหัสผ่านใหม่', (note || 'มีการขอตั้งรหัสผ่านใหม่ของบัญชีนี้') + '\nเลือกทำวิธีใดวิธีหนึ่งภายใน 30 นาที\n\n' +
    'วิธีที่ 1 เปิดลิงก์แล้วตั้งรหัสผ่านใหม่ (ใช้ได้ครั้งเดียว)\n' + url + '#reset=' + token + '\n\n' +
    'วิธีที่ 2 เข้าสู่ระบบด้วยรหัสผ่านชั่วคราว แล้วตั้งรหัสผ่านใหม่ทันที\nรหัสผ่านชั่วคราว: ' + password + '\nเข้าสู่ระบบที่ ' + url + '\n\n' +
    (note ? '' : 'ถ้าคุณไม่ได้ขอ ไม่ต้องทำอะไร รหัสผ่านเดิมยังใช้ได้\n') + 'ห้ามส่งลิงก์หรือรหัสนี้ให้ผู้อื่น');
}
/* ---------- ยืนยันตัวตน 2 ชั้น (TOTP ตาม RFC 6238: SHA-1, 6 หลัก, 30 วินาที) ---------- */
var B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567', TOTP_STEP = 30;
function signed_(b) { b &= 255; return b > 127 ? b - 256 : b; }
function totpRequired_() { return props_().getProperty('REQUIRE_TOTP') === 'TRUE'; }
/** บัญชีนี้ต้องใช้ 2 ชั้นหรือไม่ (ค่ารายคนมาก่อนค่ารวม) ผู้ดูแลทุกคนบังคับเสมอ */
function needsTotp_(u) { return !!u.role || u.totp_mode === 'on' || (u.totp_mode !== 'off' && totpRequired_()); }
function newSecret_() {
  var h = random_(), out = [];
  var d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + random_(), Utilities.Charset.UTF_8);
  for (var i = 0; i < 20; i++) out.push(d[i] & 255);
  return out;
}
function base32_(bytes) {
  var bits = 0, value = 0, out = '';
  for (var i = 0; i < bytes.length; i++) {
    value = ((value << 8) | (bytes[i] & 255)) & 0xfff; bits += 8;
    while (bits >= 5) { out += B32.charAt((value >>> (bits - 5)) & 31); bits -= 5; }
  }
  return bits ? out + B32.charAt((value << (5 - bits)) & 31) : out;
}
/* เก็บรหัสลับในชีตแบบเข้ารหัสด้วยค่าลับใน Script Properties */
function mask_(nonce, bytes) {
  var key = Utilities.computeHmacSha256Signature('totp|' + nonce, props_().getProperty('PEPPER'), Utilities.Charset.UTF_8);
  return bytes.map(function (b, i) { return (b ^ key[i]) & 255; });
}
function seal_(bytes) { var nonce = random_(); return nonce + '.' + hex_(mask_(nonce, bytes)); }
function open_(sealed) {
  var p = String(sealed || '').split('.'), bytes = [];
  if (p.length !== 2) return null;
  for (var i = 0; i < p[1].length; i += 2) bytes.push(parseInt(p[1].substr(i, 2), 16));
  return mask_(p[0], bytes);
}
function totpAt_(secret, counter) {
  var msg = [], c = counter;
  for (var i = 7; i >= 0; i--) { msg[i] = signed_(c % 256); c = Math.floor(c / 256); }
  var h = Utilities.computeHmacSignature(Utilities.MacAlgorithm.HMAC_SHA_1, msg, secret.map(signed_));
  var o = h[h.length - 1] & 15;
  var n = ((h[o] & 127) * 16777216) + ((h[o + 1] & 255) * 65536) + ((h[o + 2] & 255) * 256) + (h[o + 3] & 255);
  return ('00000' + (n % 1000000)).slice(-6);
}
/** ตรวจรหัส (คลาดได้ 1 ช่วง) รหัสที่ใช้แล้วใช้ซ้ำไม่ได้; ผ่านจะบันทึกลง u.totp_last */
function checkCode_(u, sealed, code) {
  var secret = open_(sealed);
  code = String(code || '').replace(/\s/g, '');
  if (!secret || !/^[0-9]{6}$/.test(code)) return false;
  var t = Math.floor(now_() / 1000 / TOTP_STEP), used = Number(u.totp_last || 0);
  for (var d = -1; d <= 1; d++) {
    if (t + d > used && same_(totpAt_(secret, t + d), code)) { u.totp_last = String(t + d); return true; }
  }
  return false;
}
/** รหัสลับรอยืนยัน (คงเดิมจนกว่าจะยืนยันสำเร็จ) พร้อมลิงก์สำหรับ QR */
function pendingSetup_(u) {
  if (!open_(u.totp_pending)) u.totp_pending = seal_(newSecret_());
  var secret = base32_(open_(u.totp_pending)), issuer = 'HealthCheckup-MaeSariang';
  return { secret: secret, uri: 'otpauth://totp/' + issuer + ':' + encodeURIComponent(u.email) + '?secret=' + secret + '&issuer=' + issuer };
}
function enable_(u) { u.totp = u.totp_pending; u.totp_pending = ''; }
function clearTotp_(u) { u.totp = ''; u.totp_pending = ''; u.totp_last = ''; }

/** รันจากตัวแก้ไขเพื่อตรวจว่าการคำนวณรหัสบน Google ตรงกับค่าทดสอบของ RFC 6238 */
function totpSelfTest() {
  var key = '12345678901234567890'.split('').map(function (c) { return c.charCodeAt(0); });
  var ok = totpAt_(key, 1) === '287082' && totpAt_(key, 37037036) === '081804' && open_(seal_(key)).join() === key.join();
  Logger.log(ok ? 'TOTP ถูกต้อง' : 'TOTP ผิดพลาด');
  return ok;
}

