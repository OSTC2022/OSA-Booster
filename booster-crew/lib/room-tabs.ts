/**
 * 크루방 상단 탭 순서 — 서버 사이드바/크루방/크루 관리 공용
 *  · crews.room_tab_order (jsonb) 에 저장
 *  · 기본값은 월간 랭킹(ranking)이 첫 화면
 *  · 크루 관리(/crew) 탭은 운영진·크루장에게 항상 우측 끝 고정이므로 순서 배열에 넣지 않는다.
 */
export const ROOM_TAB_KEYS = [
  "ranking",
  "board",
  "training",
  "marathon",
  "challenge",
  "members",
] as const;

export type RoomTabKey = (typeof ROOM_TAB_KEYS)[number];

export const DEFAULT_ROOM_TAB_ORDER: RoomTabKey[] = [
  "ranking",
  "board",
  "training",
  "marathon",
  "challenge",
  "members",
];

export function isRoomTabKey(value: unknown): value is RoomTabKey {
  return typeof value === "string" && (ROOM_TAB_KEYS as readonly string[]).includes(value);
}

/** DB·요청의 탭 순서를 항상 6개 탭(중복·누락 정리)의 완전한 배열로 정규화 */
export function normalizeRoomTabOrder(raw: unknown): RoomTabKey[] {
  let source: unknown = raw;
  if (typeof raw === "string") {
    try {
      source = JSON.parse(raw);
    } catch {
      source = [];
    }
  }
  const seen = new Set<RoomTabKey>();
  const out: RoomTabKey[] = [];
  if (Array.isArray(source)) {
    for (const item of source) {
      if (!isRoomTabKey(item) || seen.has(item)) continue;
      seen.add(item);
      out.push(item);
    }
  }
  for (const key of DEFAULT_ROOM_TAB_ORDER) {
    if (!seen.has(key)) out.push(key);
  }
  return out;
}

export function roomTabLabel(key: RoomTabKey, memberCount?: number): string {
  switch (key) {
    case "ranking":
      return "🏅 월간 랭킹";
    case "board":
      return "💬 게시판";
    case "training":
      return "🏃 주간 훈련표";
    case "marathon":
      return "🏆 대회 일정";
    case "challenge":
      return "🔥 챌린지";
    case "members":
      return memberCount !== undefined ? `👥 멤버 (${memberCount}명)` : "👥 멤버";
  }
}

/** 탭 클릭 이동 경로 — room 에서 렌더링하는 탭은 ?tab=, 별도 페이지 탭은 해당 경로 */
export function roomTabHref(crewId: string, key: RoomTabKey): string {
  switch (key) {
    case "ranking":
      return `/crews/${crewId}/room?tab=ranking`;
    case "board":
      return `/crews/${crewId}/room?tab=board`;
    case "training":
      return `/crews/${crewId}/training`;
    case "marathon":
      return `/crews/${crewId}/marathon`;
    case "challenge":
      return `/crews/${crewId}/challenge`;
    case "members":
      return `/crews/${crewId}/room?tab=members`;
  }
}

export const ROOM_TAB_SHORT_LABEL: Record<RoomTabKey, string> = {
  ranking: "월간 랭킹",
  board: "게시판",
  training: "주간 훈련표",
  marathon: "대회 일정",
  challenge: "챌린지",
  members: "멤버",
};
