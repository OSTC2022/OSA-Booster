import { formatRecordTime, ageGroupOfBirth, ageGroupLabel, officialDistanceLabel, recordPaceSeconds, formatPace } from "@/lib/official-records";
import { formatShortDate, todayKstDateKey } from "@/lib/kst";
import { getDb } from "@/lib/supabase";
import type { CrewMemberRow, CrewOfficialRecordRow, CrewRow } from "@/lib/types";

export type OfficialRecordView = {
  id: string;
  memberId: string;
  memberName: string;
  crewId: string;
  crewName: string;
  crewColor: string;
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
  status: "active" | "deleted";
  deleteReason: string | null;
  deletedAt: string | null;
  createdAt: string;
};

type MemberLite = Pick<CrewMemberRow, "id" | "name" | "crew_id" | "birth_date6" | "gender_digit">;
type CrewLite = Pick<CrewRow, "id" | "name" | "color">;

/** 공식기록 + 회원(이름·생년월일) + 크루(이름·색)를 합쳐 화면용 목록으로 만든다 */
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
    db.from("crews").select("id, name, color").in("id", crewIds),
  ]);
  const memberById = new Map(((membersRes.data as MemberLite[]) ?? []).map((m) => [m.id, m]));
  const crewById = new Map(((crewsRes.data as CrewLite[]) ?? []).map((c) => [c.id, c]));

  const today = todayKstDateKey();
  return records.map((r) => {
    const m = memberById.get(r.member_id);
    const c = crewById.get(r.crew_id);
    const ageInfo = m ? ageGroupOfBirth(m.birth_date6, m.gender_digit, today) : null;
    return {
      id: r.id,
      memberId: r.member_id,
      memberName: m?.name ?? "크루원",
      crewId: r.crew_id,
      crewName: c?.name ?? "크루",
      crewColor: c?.color ?? "#2563eb",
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
      status: r.status,
      deleteReason: r.delete_reason,
      deletedAt: r.deleted_at,
      createdAt: r.created_at,
    };
  });
}

/** 종목별 활성 기록을 기록 시간 오름차순으로 정렬해 반환 */
export async function loadOfficialRecordsForDistance(distance: string): Promise<OfficialRecordView[]> {
  const all = await loadOfficialRecords({ includeDeleted: false });
  return all
    .filter((r) => r.distance === distance && r.status === "active")
    .sort((a, b) => a.recordSeconds - b.recordSeconds || a.createdAt.localeCompare(b.createdAt));
}
