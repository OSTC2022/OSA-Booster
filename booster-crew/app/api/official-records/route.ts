import { revalidatePath } from "next/cache";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { isApprovedMember } from "@/lib/auth";
import { todayKstDateKey } from "@/lib/kst";
import {
  ageGroupOfBirth,
  isOfficialDistance,
  parseRecordTime,
  recordPlausibilityError,
} from "@/lib/official-records";
import { isSafeHttpUrl } from "@/lib/shop";
import { getDb } from "@/lib/supabase";
import type { CrewOfficialRecordRow } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * 공식기록 개인 랭킹 등록 — 승인된 소속 크루가 있는 로그인 회원만 등록 가능.
 *  · 공식 마라톤 대회 기록만 인정(풀·하프·10K·5K)
 *  · 등록 시점 KST 기준 연령대를 계산해 스냅샷으로 함께 저장
 */
export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const { member, crew } = auth.session;

  const crewApproved = Boolean(
    member.crew_id &&
      crew &&
      (crew.approval_status ?? "approved") === "approved" &&
      isApprovedMember(member),
  );
  if (!crewApproved || !crew) {
    return jsonError("승인된 크루에 소속된 회원만 공식 기록을 등록할 수 있습니다.", 403);
  }

  const body = await readJsonBody(request);
  const distanceRaw = str(body.distance);
  if (!isOfficialDistance(distanceRaw)) return jsonError("종목(Full · Half · 10K · 5K)을 선택해 주세요.");
  const distance = distanceRaw;

  const seconds = parseRecordTime(body.time);
  if (seconds === null) {
    return jsonError("기록 시간은 2:34:56 또는 38:12 형식으로 정확히 입력해 주세요.");
  }
  const plausibility = recordPlausibilityError(distance, seconds);
  if (plausibility) return jsonError(plausibility);

  const raceName = str(body.raceName).replace(/\s+/g, " ").slice(0, 80);
  if (raceName.length < 2) return jsonError("대회명을 입력해 주세요.");

  const today = todayKstDateKey();
  const raceDateRaw = str(body.raceDate);
  let raceDate: string | null = null;
  if (raceDateRaw) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(raceDateRaw) || Number.isNaN(new Date(`${raceDateRaw}T00:00:00+09:00`).getTime())) {
      return jsonError("대회 날짜를 정확히 입력해 주세요.");
    }
    if (raceDateRaw > today) return jsonError("대회 날짜는 오늘 이전이어야 합니다.");
    raceDate = raceDateRaw;
  }

  const proofUrl = str(body.proofUrl);
  if (proofUrl && !isSafeHttpUrl(proofUrl)) {
    return jsonError("기록 증빙 링크는 http:// 또는 https:// 주소로 입력해 주세요.");
  }

  const db = getDb();
  // 같은 회원이 같은 종목·대회·기록을 중복 등록하지 못하게 한다
  const { data: dup } = await db
    .from("crew_official_records")
    .select("id")
    .eq("member_id", member.id)
    .eq("distance", distance)
    .eq("race_name", raceName)
    .eq("record_seconds", Math.round(seconds))
    .eq("status", "active")
    .maybeSingle();
  if (dup) return jsonError("이미 같은 대회·종목·기록이 등록되어 있습니다.");

  const ageInfo = ageGroupOfBirth(member.birth_date6, member.gender_digit, today);

  const { data: inserted, error } = await db
    .from("crew_official_records")
    .insert({
      member_id: member.id,
      crew_id: crew.id,
      distance,
      record_seconds: Math.round(seconds),
      race_name: raceName,
      race_date: raceDate,
      proof_url: proofUrl || null,
      age_group: ageInfo?.id ?? null,
    })
    .select("*")
    .single();
  if (error || !inserted) {
    return jsonError(error?.message ?? "공식 기록 저장에 실패했습니다.", 500);
  }

  revalidatePath("/ranking");
  return jsonOk({
    record: inserted as CrewOfficialRecordRow,
    ageGroup: ageInfo ? { id: ageInfo.id, label: ageInfo.label, age: ageInfo.age } : null,
  });
}
