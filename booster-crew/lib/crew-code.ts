/**
 * 크루 코드 규칙 (클라이언트·서버 공용 순수 로직 — Node 전용 import 금지)
 *  · 영문 대문자 + 숫자 6~8자 (대문자 자동 변환 · 특수문자/한글/공백 제거)
 *  · 새 크루 개설 시 비우면 서버가 무작위 6자리를 자동 발급한다.
 *  · 크루장·운영진은 /crew 에서 언제든 6~8자 코드를 바꿀 수 있다 (중복은 서버에서 차단).
 */

export const CREW_CODE_MIN = 6;
export const CREW_CODE_MAX = 8;

export const CREW_CODE_RULE_TEXT = "크루 코드는 영문·숫자 6~8자로 입력해 주세요.";
export const CREW_CODE_DUPLICATE_TEXT = "이미 사용 중인 크루 코드입니다. 다른 코드를 입력해 주세요.";

/** 입력값 정리 — 대문자 변환 + 영문/숫자만 남기고 최대 8자 */
export function normalizeCrewCodeInput(raw: unknown): string {
  return String(raw ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, CREW_CODE_MAX);
}

/**
 * 선택 입력 크루 코드 검증.
 *  · 빈 값 → { ok: true, code: null } (자동 발급)
 *  · 6~8자 영문·숫자 → { ok: true, code }
 *  · 그 외 → { ok: false, error }
 */
export function validateCustomCrewCode(raw: unknown): { ok: true; code: string | null } | { ok: false; error: string } {
  const code = normalizeCrewCodeInput(raw);
  if (!code) return { ok: true, code: null };
  if (code.length < CREW_CODE_MIN || code.length > CREW_CODE_MAX) {
    return { ok: false, error: CREW_CODE_RULE_TEXT };
  }
  return { ok: true, code };
}
