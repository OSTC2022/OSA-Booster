import type { CrewPlan, CrewSubscriptionStatus } from "@/lib/types";

export type PlanDefinition = {
  id: CrewPlan;
  name: string;
  priceKrw: number;
  memberLimit: number | null; // null = 무제한
  tagline: string;
  features: string[];
};

export const PLAN_TRIAL_DAYS = 14;

export const CREW_PLANS: PlanDefinition[] = [
  {
    id: "basic",
    name: "베이직",
    priceKrw: 29000,
    memberLimit: 30,
    tagline: "작게 시작하는 크루",
    features: ["크루원 30명까지", "크루 내부 팀전", "가민 자동 연동", "마일리지 랭킹·피드"],
  },
  {
    id: "standard",
    name: "스탠다드",
    priceKrw: 49000,
    memberLimit: 100,
    tagline: "제대로 굴러가는 크루",
    features: ["크루원 100명까지", "베이직의 모든 기능", "크루별 룰 커스터마이즈", "시즌 대항전 참전"],
  },
  {
    id: "pro",
    name: "프로",
    priceKrw: 79000,
    memberLimit: null,
    tagline: "규모 불문, 크루를 키우는 팀",
    features: ["크루원 무제한", "스탠다드의 모든 기능", "우선 기능 업데이트", "시즌 운영 도구 확장"],
  },
];

export function getPlan(id: string | null | undefined): PlanDefinition {
  return CREW_PLANS.find((plan) => plan.id === id) ?? CREW_PLANS[0];
}

export function formatKrw(amount: number): string {
  return `${amount.toLocaleString("ko-KR")}원`;
}

export const SUBSCRIPTION_STATUS_LABEL: Record<CrewSubscriptionStatus, string> = {
  trialing: "무료 체험 중",
  active: "구독 중",
  canceled: "해지됨",
  past_due: "결제 필요",
};

export const SUBSCRIPTION_EVENT_LABEL: Record<string, string> = {
  created_trial: "무료 체험 시작",
  plan_changed: "요금제 변경",
  activated: "구독 시작",
  cancel_scheduled: "해지 예약",
  cancel_revoked: "해지 철회",
  canceled: "구독 해지",
  status_changed: "상태 변경",
};
