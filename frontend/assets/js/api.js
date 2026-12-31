const KEY = 'cms-session';
export const config = window.CMS_CONFIG || {};
/* เก็บโทเคนใน sessionStorage: ปิดแท็บแล้วต้องเข้าสู่ระบบใหม่ */
export const token = { get: () => sessionStorage.getItem(KEY) || '', set: (v) => (v ? sessionStorage.setItem(KEY, v) : sessionStorage.removeItem(KEY)) };
export class ApiError extends Error { constructor(message, reply = {}) { super(message); this.reply = reply; } }

export async function post(body) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 45000);
  try {
    // text/plain เพื่อไม่ให้เบราว์เซอร์ส่ง preflight ซึ่ง Apps Script ไม่รองรับ
    const res = await fetch(config.apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body), signal: ctl.signal });
    return await res.json();
  } catch (e) {
    throw new ApiError('ติดต่อหลังบ้านไม่ได้ กรุณาตรวจอินเทอร์เน็ตแล้วลองใหม่');
  } finally { clearTimeout(timer); }
}
let onExpired = () => {};
export const setExpired = (fn) => { onExpired = fn; };
/** คำสั่งที่ต้องเข้าสู่ระบบ: สำเร็จคืนคำตอบ ไม่สำเร็จโยน ApiError */
export async function call(action, extra) {
  const r = await post({ action, session: token.get(), ...extra });
  if (r.ok) return r;
  if (r.auth === false) { token.set(''); onExpired(r.message); }
  throw new ApiError(r.message || 'ระบบขัดข้อง กรุณาลองใหม่', r);
}
