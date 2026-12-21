import {
  formatRecordTime,
  ageGroupOfBirth,
  ageGroupLabel,
  officialDistanceLabel,
  recordPaceSeconds,
  formatPace,
  genderFromDigit,
  type MemberGender,
} from "@/lib/official-records";
import { formatShortDate, todayKstDateKey } from "@/lib/kst";
import { crewRegionEntries } from "@/lib/regions";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow, CrewOfficialRecordRow, CrewRow } from "@/lib/types";

export type OfficialRecordView = {
  id: string;
  memberId: string;
  memberName: string;
  crewId: string;
  crewName: string;
  crewColor: string;
  /** 소속 크루 대표 활동 지역(시/도 전체 이름) */
  crewRegion: string | null;
  /** 소속 크루 대표 + 추가 활동 지역의 시/도 전체 이름 목록(중복 제거) */
  crewProvinces: string[];
  distance: string;
  distanceLabel: string;
  recordSeconds: number;
  timeLabel: string;
  paceLabel: string;
  raceName: string;
  raceDate: string | null;
  raceDateLabel: string;
  proofUrl: string | null;
  proofImageUrl: string | null;
  ageGroupId: string | null;
  ageGroup: string;
  age: number | null;
  /** 주민등록번호 뒷자리 1자리 기준 성별 (1·3 남성, 2·4 여성) */
  gender: MemberGender | null;
  status: "active" | "deleted";
  deleteReason: string | null;
  deletedAt: string | null;
  createdAt: string;
};

type MemberLite = Pick<CrewMemberRow, "id" | "name" | "crew_id" | "birth_date6" | "gender_digit">;
type CrewLite = Pick<CrewRow, "id" | "name" | "color" | "region" | "region_city" | "main_spot" | "extra_regions">;

/** 공식기록 + 회원(이름·생년월일·성별) + 크루(이름·색·활동 지역)를 합쳐 화면용 목록으로 만든다 */
export async function loadOfficialRecords(options: { includeDeleted?: boolean; limit?: number } = {}): Promise<OfficialRecordView[]> {
  const db = getDb();
  let query = db.from("crew_official_records").select("*").order("created_at", { ascending: false });
  if (!options.includeDeleted) query = query.eq("status", "active");
  if (options.limit) query = query.limit(options.limit);
  const { data, error } = await query;
  if (error) {
    console.error("[official-records-data] load", error.message);
    return [];
  }
  const records = (data as CrewOfficialRecordRow[]) ?? [];
  if (records.length === 0) return [];

  const memberIds = Array.from(new Set(records.map((r) => r.member_id)));
  const crewIds = Array.from(new Set(records.map((r) => r.crew_id)));
  const [membersRes, crewsRes] = await Promise.all([
    db.from("crew_members").select("id, name, crew_id, birth_date6, gender_digit").in("id", memberIds),
    db
      .from("crews")
      .select("id, name, color, region, region_city, main_spot, extra_regions")
      .in("id", crewIds),
  ]);
  const memberById = new Map(((membersRes.data as MemberLite[]) ?? []).map((m) => [m.id, m]));
  const crewById = new Map(((crewsRes.data as CrewLite[]) ?? []).map((c) => [c.id, c]));

  const today = todayKstDateKey();
  return records.map((r) => {
    const m = memberById.get(r.member_id);
    const c = crewById.get(r.crew_id);
    const ageInfo = m ? ageGroupOfBirth(m.birth_date6, m.gender_digit, today) : null;
    const regionEntries = c ? crewRegionEntries(c) : [];
    const crewProvinces = Array.from(new Set(regionEntries.map((e) => e.region)));
    return {
      id: r.id,
      memberId: r.member_id,
      memberName: m?.name ?? "크루원",
      crewId: r.crew_id,
      crewName: c?.name ?? "크루",
      crewColor: c?.color ?? "#2563eb",
      crewRegion: crewProvinces[0] ?? null,
      crewProvinces,
      distance: r.distance,
      distanceLabel: officialDistanceLabel(r.distance),
      recordSeconds: Number(r.record_seconds),
      timeLabel: formatRecordTime(r.record_seconds),
      paceLabel: formatPace(recordPaceSeconds(r.distance, Number(r.record_seconds))),
      raceName: r.race_name,
      raceDate: r.race_date,
      raceDateLabel: r.race_date ? formatShortDate(r.race_date) : "-",
      proofUrl: r.proof_url,
      proofImageUrl: r.proof_image_url ?? null,
      ageGroupId: ageInfo?.id ?? null,
      ageGroup: ageInfo?.label ?? ageGroupLabel(r.age_group),
      age: ageInfo?.age ?? null,
      gender: genderFromDigit(m?.gender_digit),
      status: r.status,
      deleteReason: r.delete_reason,
      deletedAt: r.deleted_at,
      createdAt: r.created_at,
    };
  });
}

/** 기록 시간 오름차순(동일 시간은 먼저 등록한 기록이 앞) 정렬 */
export function sortOfficialRecordsByTime(rows: OfficialRecordView[]): OfficialRecordView[] {
  return [...rows].sort((a, b) => a.recordSeconds - b.recordSeconds || a.createdAt.localeCompare(b.createdAt));
}

/** 종목별 활성 기록을 기록 시간 오름차순으로 정렬해 반환 */
export async function loadOfficialRecordsForDistance(distance: string): Promise<OfficialRecordView[]> {
  const all = await loadOfficialRecords({ includeDeleted: false });
  return sortOfficialRecordsByTime(
    all.filter((r) => r.distance === distance && r.status === "active"),
  );
}
