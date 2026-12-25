import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { VdotDetailView } from "@/components/vdot-detail-view";
import { getSession, isPlatformAdmin } from "@/lib/auth";
import { loadVdotDetailData } from "@/lib/vdot-detail-data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "VDOT · LT1/LT2 상세 분석",
  description: "운영자 전용 VDOT·심박 구간·LT1/LT2 상세 분석 페이지.",
  robots: { index: false, follow: false },
};

/**
 * 📊 VDOT · LT1/LT2 상세 분석 — 🔒 운영자(플랫폼 총관리자) 전용 비공개 페이지.
 *  · 로그인하지 않았거나 platform_role !== 'admin' 이면 페이지 존재 자체를 노출하지 않는다(404).
 *  · 메뉴 링크도 components/site-nav.tsx 에서 isPlatformAdmin 일 때만 렌더링한다.
 *  · 공개 /pace (onesteptc.com 쪽 페이스 계산기) 와는 별개 — 이 경로는 크루원 관리자 전용이다.
 */
export default async function PacePage() {
  const session = await getSession();
  if (!session || !isPlatformAdmin(session.member)) notFound();

  const data = await loadVdotDetailData(session.member);

  return (
    <VdotDetailView
      runs={data.runs}
      vdot={data.vdot}
      vdotLevel={data.vdotLevel}
      vdotHint={data.vdotHint}
      checklist={data.checklist}
      defaultRunId={data.defaultRunId}
      defaultHrMax={data.defaultHrMax}
      memberName={session.member.name}
    />
  );
}
