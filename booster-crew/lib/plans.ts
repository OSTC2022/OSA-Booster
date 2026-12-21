import type { CrewPlan, CrewSubscriptionStatus } from "@/lib/types";

/**
 * 크루허브 요금제 — 지금은 베이직(무료)만 제공한다.
 *  · 금액·인원 제한 문구는 화면에 노출하지 않는다. (인원 제한 없음)
 *  · 스탠다드·프로는 회색 비활성(선택 불가, "오픈 예정")으로만 표시한다.
 */
export type PlanDefinition = {
  id: CrewPlan;
  name: string;
  free: boolean;
  available: boolean;
  /** 화면 표기용 요금 라벨 — 금액을 노출하지 않는다 */
  priceLabel: string;
  tagline: string;
  features: string[];
};

export const CREW_PLANS: PlanDefinition[] = [
  {
    id: "basic",
    name: "베이직",
    free: true,
    available: true,
    priceLabel: "무료",
    tagline: "작게 시작하는 크루",
    features: ["크루 내부 팀전", "가민 자동 연동", "마일리지 랭킹·피드", "광장·크루방"],
  },
  {
    id: "standard",
    name: "스탠다드",
    free: false,
    available: false,
    priceLabel: "오픈 예정",
    tagline: "제대로 굴러가는 크루",
    features: ["크루별 룰 커스터마이즈", "시즌 대항전 고급 기능"],
  },
  {
    id: "pro",
    name: "프로",
    free: false,
    available: false,
    priceLabel: "오픈 예정",
    tagline: "규모 불문, 크루를 키우는 팀",
    features: ["우선 기능 업데이트", "시즌 운영 도구 확장"],
  },
];

export function getPlan(id: string | null | undefined): PlanDefinition {
  return CREW_PLANS.find((plan) => plan.id === id) ?? CREW_PLANS[0];
}

export function isPlanAvailable(id: string | null | undefined): boolean {
  return CREW_PLANS.some((plan) => plan.id === id && plan.available);
}

/** 새 크루 개설 자동 승인 기준 인원 (첫 신청자·크루장 포함) */
export const CREW_APPROVAL_THRESHOLD = 10;

export const SUBSCRIPTION_STATUS_LABEL: Record<CrewSubscriptionStatus, string> = {
  trialing: "무료 이용",
  active: "이용 중",
  canceled: "해지됨",
  past_due: "확인 필요",
};

export const SUBSCRIPTION_EVENT_LABEL: Record<string, string> = {
  created_trial: "크루 개설",
  plan_changed: "요금제 변경",
  activated: "이용 시작",
  cancel_scheduled: "해지 예약",
  cancel_revoked: "해지 철회",
  canceled: "이용 종료",
  status_changed: "상태 변경",
};
