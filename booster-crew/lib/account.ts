/** 크루허브 계정(아이디·비밀번호) 검증 규칙 — 클라이언트·서버 공용 */

export const USERNAME_MIN = 4;
export const USERNAME_MAX = 30;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 100;
export const CREW_DESCRIPTION_MAX = 50;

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

/** 생년월일 앞 6자리(YYMMDD) 숫자만 + 실제 달력 날짜인지 확인 */
export function isValidBirthDate6(value: string): boolean {
  if (!/^\d{6}$/.test(value)) return false;
  const yy = Number(value.slice(0, 2));
  const mm = Number(value.slice(2, 4));
  const dd = Number(value.slice(4, 6));
  if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return false;
  // 1·2(1900년대) / 3·4(2000년대) 구분 없이 윤년까지 확인하기 위해 2000+YY(2월 29일 허용) 기준으로 검사
  const check = new Date(2000 + yy, mm - 1, dd);
  return check.getMonth() === mm - 1 && check.getDate() === dd;
}

/** 주민등록번호 뒷자리 1자리 (1~4, 성별) */
export function isValidGenderDigit(value: string): boolean {
  return /^[1-4]$/.test(value);
}

export function genderDigitLabel(value: string | null | undefined): string {
  if (value === "1" || value === "3") return "남성";
  if (value === "2" || value === "4") return "여성";
  return "";
}

/** "861213-1" 표시용 */
export function formatBirthGender(birthDate6: string | null | undefined, genderDigit: string | null | undefined): string {
  const b = String(birthDate6 ?? "").trim();
  const g = String(genderDigit ?? "").trim();
  if (!b && !g) return "";
  return g ? `${b}-${g}` : b;
}
