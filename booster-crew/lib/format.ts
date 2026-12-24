export function normalizePhone(input: string | null | undefined): string {
  let digits = String(input ?? "").replace(/\D/g, "");
  if (digits.startsWith("82") && digits.length >= 11) {
    digits = `0${digits.slice(2)}`;
  }
  if (digits.length === 10 && digits.startsWith("10")) {
    digits = `0${digits}`;
  }
  return digits;
}

export function isValidPhone(normalized: string): boolean {
  return /^0\d{8,10}$/.test(normalized);
}

/**
 * 입력창용 전화번호 자동 하이픈 포맷터.
 *  · 숫자만 입력해도 11자리 3-4-4 (010-1234-5678), 10자리 3-3-4 (02는 2-4-4/2-3-4)로 변환
 *  · 숫자 외 문자는 제거하고 11자리까지만 받는다 → 백스페이스도 숫자 하나씩 자연스럽게 지워진다
 */
export function formatPhoneInput(raw: string | null | undefined): string {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.startsWith("82") && d.length >= 12) d = `0${d.slice(2)}`;
  d = d.slice(0, 11);
  if (!d) return "";
  if (d.startsWith("02")) {
    if (d.length <= 2) return d;
    if (d.length <= 5) return `${d.slice(0, 2)}-${d.slice(2)}`;
    if (d.length <= 9) return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
    return `${d.slice(0, 2)}-${d.slice(2, 6)}-${d.slice(6, 10)}`;
  }
  if (d.length <= 3) return d;
  if (d.length <= 7) return `${d.slice(0, 3)}-${d.slice(3)}`;
  // 휴대폰(010)은 항상 3-4-4 — 타이핑·백스페이스 중에도 자리가 바뀌지 않는다
  if (!d.startsWith("010") && d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
}

export function formatPhone(normalized: string): string {
  if (normalized.length === 11) {
    return `${normalized.slice(0, 3)}-${normalized.slice(3, 7)}-${normalized.slice(7)}`;
  }
  if (normalized.length === 10) {
    return `${normalized.slice(0, 3)}-${normalized.slice(3, 6)}-${normalized.slice(6)}`;
  }
  return normalized;
}

export function formatKm(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return "0.0";
  // 23.15 처럼 소수 둘째 자리가 5 인 값이 부동소수점 오차로 23.1 로 내려가지 않게 반올림한다(23.2).
  return n >= 100 ? (Math.round(n + Number.EPSILON)).toFixed(0) : (Math.round((n + Number.EPSILON) * 10) / 10).toFixed(1);
}

export function formatKm2(value: number | string | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return "0.00";
  return n.toFixed(2).replace(/\.?0+$/, "") || "0";
}

export function formatDuration(seconds: number | null | undefined): string {
  const total = Math.round(Number(seconds ?? 0));
  if (!Number.isFinite(total) || total <= 0) return "-";
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}시간 ${m}분`;
  if (m > 0) return `${m}분${s > 0 ? ` ${s}초` : ""}`;
  return `${s}초`;
}

export function maskName(name: string): string {
  if (name.length <= 1) return name;
  if (name.length === 2) return `${name[0]}*`;
  return `${name[0]}${"*".repeat(name.length - 2)}${name[name.length - 1]}`;
}
