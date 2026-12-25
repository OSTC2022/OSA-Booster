import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { VdotDetailView } from "@/components/vdot-detail-view";
import { getSession } from "@/lib/auth";
import { loadVdotDetailData } from "@/lib/vdot-detail-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "CrewOne 트레이닝 랩 · 역치·심박·페이스 계산기",
  description:
    "역치 · 심박 · 페이스 실전 훈련 설계 — LT1·LT2 구분, Sub-Threshold 빌드업, 트레드밀 심박 드리프트 체크와 심박 7구간·VDOT 참고 페이스·E·M·T·I·R 훈련 세션 처방.",
  // 로그인 회원 전용(비회원 미공개) 페이지 — 검색엔진에는 수집하지 않는다
  robots: { index: false, follow: false },
};

/**
 * CrewOne 트레이닝 랩 (/pace) — 로그인한 모든 회원(member · admin) 전용 페이지.
 *  · 비로그인 방문자는 /login?next=/pace 로 보내고 로그인 후 자동으로 /pace 로 돌아온다.
 *  · 데이터 격리: 로그인한 본인(session.member.id)의 가민 러닝 기록·PB·VDOT만 조회한다.
 *    가민 기록이 없으면 「직접 입력」 탭이 기본으로 열리고 가민 연동 버튼을 보여 준다.
 *  · 메뉴 링크(트레이닝 랩)도 components/site-nav.tsx 에서 로그인한 회원에게만 보인다.
 */
export default async function PacePage() {
  const session = await getSession();
  if (!session) redirect("/login?next=/pace");

  const data = await loadVdotDetailData(session.member);

  return (
    <VdotDetailView
      memberId={session.member.id}
      runs={data.runs}
      vdot={data.vdot}
      vdotHint={data.vdotHint}
      checklist={data.checklist}
      defaultRunId={data.defaultRunId}
      defaultHrMax={data.defaultHrMax}
      garminMaxHr={data.garminMaxHr}
    />
  );
}
