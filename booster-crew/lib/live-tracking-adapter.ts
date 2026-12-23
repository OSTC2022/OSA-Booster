/**
 * 크루원(CrewOne) 라이브 트래킹 — 공식 계측 기록 연동 어댑터 스캐폴딩
 *
 *  · 현재 MVP 는 방장·본인이 직접 입력하는 manual 통과 기록(live_splits.source = 'manual')만 지원한다.
 *  · 향후 계측사(스마트칩 등)와 공식 API/제휴가 생기면 이 인터페이스를 구현해
 *    통과 기록을 live_splits(source = 'official') 로 적재하면 화면·계산 로직은 그대로 동작한다.
 *  · 주의: 공식 기록 조회 URL(official_results_url)을 무단으로 크롤링·스크래핑하지 않는다.
 *    공식 API·제휴·공개 데이터 제공이 확인된 경우에만 구현체를 붙인다.
 */

export type OfficialSplitInput = {
  /** 러너 배번(live_runners.bib_number 와 매칭) */
  bibNumber: string;
  /** 구간 통과 지점(km) */
  checkpointKm: number;
  /** 통과 시각(ISO 8601 UTC) */
  passedAt: string;
  note?: string | null;
};

export type FetchOfficialSplitsParams = {
  /** 방과 연결된 외부 대회/계측 이벤트 식별자(계측사 API 가 요구하는 경우) */
  externalEventId?: string | null;
  /** 방에 저장된 공식 기록 조회 URL — 참고용(직접 크롤링 금지) */
  officialResultsUrl?: string | null;
  /** 매칭할 러너 배번 목록 */
  bibNumbers: string[];
  /** 이 시각 이후의 새 기록만 가져오기(선택) */
  sinceIso?: string | null;
};

export interface LiveTrackingProvider {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** 환경변수·계약 등 연동 준비가 끝났는지 */
  isConfigured(): boolean;
  /** 계측사 공식 기록에서 새 통과 기록을 가져온다 */
  fetchSplits(params: FetchOfficialSplitsParams): Promise<OfficialSplitInput[]>;
}

export class LiveTrackingProviderNotConfiguredError extends Error {
  constructor(providerId: string) {
    super(`공식 기록 연동(${providerId})이 아직 설정되지 않았습니다.`);
    this.name = "LiveTrackingProviderNotConfiguredError";
  }
}

/** 수동 입력(현재 MVP) — 외부 연동 없음. 화면의 빠른 입력·직접 입력이 이 경로에 해당한다. */
export const manualTrackingProvider: LiveTrackingProvider = {
  id: "manual",
  name: "직접 입력",
  description: "방장·운영진 또는 러너 본인이 계측 매트 통과 시각을 직접 입력합니다.",
  isConfigured: () => true,
  async fetchSplits() {
    return [];
  },
};

/**
 * 공식 계측사 API 어댑터 자리(예: 스마트칩 등) — 아직 계약·자격 증명이 없어 비활성 상태다.
 *  · 실제 구현 시 필요한 환경변수 예: LIVE_TRACKING_PROVIDER_ENDPOINT, LIVE_TRACKING_PROVIDER_KEY
 *  · 구현체를 추가할 때는 이 파일 안에 어댑터를 만들고 listLiveTrackingProviders() 에 등록한다.
 */
export const officialApiTrackingProvider: LiveTrackingProvider = {
  id: "official-api",
  name: "계측사 공식 API (준비 중)",
  description: "계측 매트 통과 기록을 공식 API 로 받아 실측 기록으로 반영합니다. 제휴 후 활성화됩니다.",
  isConfigured: () => Boolean(process.env.LIVE_TRACKING_PROVIDER_ENDPOINT?.trim() && process.env.LIVE_TRACKING_PROVIDER_KEY?.trim()),
  async fetchSplits() {
    throw new LiveTrackingProviderNotConfiguredError("official-api");
  },
};

export function listLiveTrackingProviders(): LiveTrackingProvider[] {
  return [manualTrackingProvider, officialApiTrackingProvider];
}

export function getLiveTrackingProvider(id: string): LiveTrackingProvider | null {
  return listLiveTrackingProviders().find((p) => p.id === id) ?? null;
}
