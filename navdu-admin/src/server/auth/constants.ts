/** Edge (middleware) va Node uchun umumiy konstantalar — bu faylga Node importlari qo'shilmasin. */
/** Cookie nomi: SESSION_COOKIE_NAME env (masalan QA :3200 uchun mk_admin_qa), standart "navdu_admin". */
export const SESSION_COOKIE = (() => {
  const v = process.env.SESSION_COOKIE_NAME?.trim();
  return v && /^[A-Za-z0-9_-]{1,64}$/.test(v) ? v : "navdu_admin";
})();
/** 32 bayt base64url = 43 belgi. */
export const SESSION_TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

const MIN = 60_000;
const HOUR = 60 * MIN;
export const SESSION_IDLE_MS = 12 * HOUR;
export const SESSION_ABSOLUTE_MS = 7 * 24 * HOUR;
/** lastSeenAt ni har so'rovda emas, shuncha vaqtda bir yangilaymiz. */
export const SESSION_TOUCH_MS = 5 * MIN;

export const LOCKOUT_THRESHOLD = 5;
export const LOCKOUT_MS = 15 * MIN;

export const LOGIN_PATH = "/login";
export const CHANGE_PASSWORD_PATH = "/account/password";
