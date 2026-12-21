/** 크루허브 계정(아이디·비밀번호) 검증 규칙 — 클라이언트·서버 공용 */

export const USERNAME_MIN = 4;
export const USERNAME_MAX = 30;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 100;

/** 아이디는 소문자로 정규화해 저장한다 */
export function normalizeUsername(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

export function isEmailLike(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** 아이디(영문 소문자·숫자·._-, 4~20자) 또는 이메일 */
export function isValidUsername(normalized: string): boolean {
  if (!normalized || normalized.length > 80) return false;
  if (isEmailLike(normalized)) return true;
  return /^[a-z0-9][a-z0-9._-]{3,19}$/.test(normalized);
}

export function usernameRuleText(): string {
  return "아이디는 영문 소문자·숫자·._- 4~20자 또는 이메일 주소로 정해 주세요.";
}

export function isValidPassword(password: string): boolean {
  return typeof password === "string" && password.length >= PASSWORD_MIN && password.length <= PASSWORD_MAX;
}

export function passwordRuleText(): string {
  return `비밀번호는 ${PASSWORD_MIN}자 이상 입력해 주세요.`;
}
