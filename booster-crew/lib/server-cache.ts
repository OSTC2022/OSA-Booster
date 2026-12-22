/**
 * 서버(함수 인스턴스) 내 초경량 TTL 캐시.
 *
 * Vercel 함수 인스턴스가 살아 있는 동안 반복되는 무거운 조회(크루 디렉터리·시즌·VDOT 등)를
 * 짧은 TTL 로 재사용해, 같은 화면을 여러 번 오가거나 여러 탭이 동시에 열려도 DB 왕복을 줄인다.
 *  · 실패(reject)는 캐시하지 않는다.
 *  · 같은 키로 동시에 들어오면 진행 중인 Promise 를 공유한다(dedupe).
 *  · 페이지 렌더링은 `force-dynamic` 그대로 유지 — 데이터 변경 후 최대 TTL 만큼만 늦게 보인다.
 */
type CacheEntry<T> = { value: T; expiresAt: number };

const NS_WILDCARD = "*";
const stores = new Map<string, Map<string, CacheEntry<unknown>>>();
const inflight = new Map<string, Promise<unknown>>();

export async function withTtlCache<T>(
  namespace: string,
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
): Promise<T> {
  const fullKey = `${namespace}::${key}`;
  let store = stores.get(namespace);
  if (!store) {
    store = new Map();
    stores.set(namespace, store);
  }
  const now = Date.now();
  const hit = store.get(key);
  if (hit && hit.expiresAt > now) return hit.value as T;

  const pending = inflight.get(fullKey);
  if (pending) return pending as Promise<T>;

  const promise = (async () => {
    try {
      const value = await loader();
      store.set(key, { value, expiresAt: Date.now() + ttlMs });
      return value;
    } finally {
      inflight.delete(fullKey);
    }
  })();
  inflight.set(fullKey, promise);
  return promise;
}

/** 캐시 무효화 — namespace 생략 시 전체, key 생략 시 해당 namespace 전체 */
export function invalidateTtlCache(namespace?: string, key?: string): void {
  if (!namespace || namespace === NS_WILDCARD) {
    stores.clear();
    inflight.clear();
    return;
  }
  const store = stores.get(namespace);
  if (!store) return;
  if (key === undefined) store.clear();
  else store.delete(key);
}

/** React `cache()` 밖(모듈 전역)에서도 쓸 수 있는 짧은 지연 유틸 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
