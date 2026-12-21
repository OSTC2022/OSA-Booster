import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cached: SupabaseClient | null = null;

/**
 * service role 키 해석.
 * - 보통은 SUPABASE_SERVICE_ROLE_KEY 하나에 전체 키를 넣는다.
 * - 키를 앞/뒤로 나눠 보관할 때는 SUPABASE_SERVICE_ROLE_KEY_PREFIX(앞부분) +
 *   SUPABASE_SERVICE_ROLE_KEY(뒷부분) 조합으로 읽는다. (값이 이미 sb_secret_ 전체 키면 그대로 사용)
 */
function resolveServiceRoleKey(): string {
  const raw = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  const prefix = process.env.SUPABASE_SERVICE_ROLE_KEY_PREFIX?.trim() ?? "";
  if (!raw) return "";
  if (prefix && !raw.startsWith("sb_secret_") && !raw.startsWith("eyJ")) {
    return `${prefix}${raw}`;
  }
  return raw;
}

/**
 * 서버 전용 Supabase 클라이언트 (service role).
 * crew_* 테이블은 RLS 전면 차단이라 서버 코드에서만 이 클라이언트로 접근한다.
 */
export function getDb(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = resolveServiceRoleKey();
  if (!url || !key) {
    throw new Error("Supabase 환경변수(NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)가 없습니다.");
  }
  if (!cached) {
    cached = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cached;
}

export function isDbConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() && resolveServiceRoleKey());
}
