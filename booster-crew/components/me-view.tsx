"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { formatDuration, formatKm, formatKm2 } from "@/lib/format";
import { formatKstDateTime, formatKoreanDate, isoToKstDateKey } from "@/lib/kst";
import {
  ACTIVITY_CATEGORIES,
  CATEGORY_EMOJI,
  CATEGORY_LABELS,
  categoryLabel,
} from "@/lib/rules";
import type { CrewMileageLogRow } from "@/lib/types";

type Props = {
  today: string;
  member: {
    name: string;
    phone: string;
    crewRole: string;
    platformRole: string;
  };
  crew: { id: string; name: string; color: string; inviteCode: string };
  team: { name: string; color: string } | null;
  garmin: { connected: boolean; connectedAt: string | null; garminUserId: string | null };
  season: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    joined: boolean;
    phase: "scheduled" | "active" | "ended";
    startsAt: string | null;
    endsAt: string | null;
    rules: {
      allowedTypes: string[];
      minDistanceKm: number;
      dailyMaxKm: number;
      weekendBonusMultiplier: number;
    };
  } | null;
  summary: { totalKm: number; runCount: number; rank: number | null; memberCount: number };
  records: CrewMileageLogRow[];
  banner: { status: string; reason: string } | null;
  profile: { bio: string; pb5k: string; pb10k: string; pbHalf: string; pbFull: string };
};

export function MeView({
  today,
  member,
  crew,
  team,
  garmin,
  season,
  summary,
  records,
  banner,
  profile,
}: Props) {
  const router = useRouter();
  const [date, setDate] = useState(today);
  const [distance, setDistance] = useState("");
  const [minutes, setMinutes] = useState("");
  const [category, setCategory] = useState<string>(
    season?.rules.allowedTypes[0] ?? ACTIVITY_CATEGORIES[0],
  );
  const [memo, setMemo] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [garminBusy, setGarminBusy] = useState(false);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [pb5k, setPb5k] = useState(profile.pb5k ?? "");
  const [pb10k, setPb10k] = useState(profile.pb10k ?? "");
  const [pbHalf, setPbHalf] = useState(profile.pbHalf ?? "");
  const [pbFull, setPbFull] = useState(profile.pbFull ?? "");
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);
  const [profileErr, setProfileErr] = useState<string | null>(null);

  async function onSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileBusy(true);
    setProfileErr(null);
    setProfileMsg(null);
    try {
      const res = await fetch("/api/me/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bio, pb5k, pb10k, pbHalf, pbFull }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "프로필을 저장하지 못했습니다.");
      }
      setProfileMsg("프로필을 저장했습니다. 이제 이름을 누르면 다른 크루원에게 이 프로필이 보입니다.");
      router.refresh();
    } catch (err) {
      setProfileErr(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setProfileBusy(false);
    }
  }

  const allowedCategories = ACTIVITY_CATEGORIES.filter(
    (c) => !season || season.rules.allowedTypes.includes(c),
  );
  const isCrewAdmin = member.crewRole === "owner" || member.crewRole === "manager";

  async function onSubmitRecord(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    setFormSuccess(null);
    try {
      const res = await fetch("/api/me/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date,
          distanceKm: distance,
          durationMinutes: minutes,
          category,
          memo,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "등록하지 못했습니다.");
      }
      const log = data.log as CrewMileageLogRow;
      setFormSuccess(
        `기록 등록 완료 — 인정 거리 +${formatKm2(log.credited_km)}km${
          log.rule_note ? ` (${log.rule_note})` : ""
        }`,
      );
      setDistance("");
      setMinutes("");
      setMemo("");
      router.refresh();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function onDeleteRecord(id: string) {
    if (!window.confirm("이 직접 입력 기록을 삭제할까요?")) return;
    const res = await fetch(`/api/me/records?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) router.refresh();
  }

  async function onDisconnectGarmin() {
    if (!window.confirm("크루허브 가민 자동 연동을 해제할까요?\n(원스텝 쪽 가민 연동은 그대로 유지됩니다.)")) {
      return;
    }
    setGarminBusy(true);
    try {
      await fetch("/api/me/garmin/disconnect", { method: "POST" });
      router.refresh();
    } finally {
      setGarminBusy(false);
    }
  }

  async function onLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {banner && (
        <div
          className={`rounded-xl border px-4 py-3 text-[13px] font-semibold ${
            banner.status === "connected"
              ? "border-emerald-400/40 bg-emerald-500/12 text-emerald-200"
              : banner.status === "disconnected"
                ? "border-white/15 bg-white/6 text-slate-200"
                : "border-red-400/40 bg-red-500/12 text-red-200"
          }`}
        >
          {banner.status === "connected"
            ? "⌚ 가민 자동 연동이 완료되었습니다. 이제 가민 시계에 저장한 러닝이 룰에 맞춰 자동으로 올라갑니다."
            : banner.status === "disconnected"
              ? "가민 자동 연동을 해제했습니다."
              : `가민 연동에 문제가 있었습니다${banner.reason ? ` (${banner.reason})` : ""}. 다시 시도해 주세요.`}
        </div>
      )}

      {/* 내 요약 */}
      <section className="panel relative overflow-hidden p-5 sm:p-6">
        <div
          className="absolute inset-x-0 top-0 h-1.5"
          style={{ background: crew.color }}
        />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span
                className="rounded-full px-2.5 py-1"
                style={{ background: `${crew.color}22`, color: crew.color }}
              >
                {crew.name}
              </span>
              {team && (
                <span
                  className="rounded-full px-2.5 py-1"
                  style={{ background: `${team.color}22`, color: team.color }}
                >
                  {team.name}
                </span>
              )}
              {isCrewAdmin && (
                <Link href="/crew" className="chip hover:text-white">
                  크루 관리 →
                </Link>
              )}
              <Link href={`/crews/${crew.id}/room`} className="chip hover:text-white">
                🏠 크루방 →
              </Link>
              {member.platformRole === "admin" && (
                <Link href="/admin" className="chip hover:text-white">
                  플랫폼 관리 →
                </Link>
              )}
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-white">
              {member.name}
            </h1>
            <p className="mt-1 text-[12px] text-slate-400">
              {season ? season.name : "진행 중인 시즌 없음"}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="panel-soft px-3 py-3 text-center">
              <div className="text-[10px] font-semibold text-slate-400">이번 시즌</div>
              <div className="mt-0.5 text-xl font-extrabold text-gold-300">
                {formatKm(summary.totalKm)}
              </div>
              <div className="text-[10px] text-slate-500">km</div>
            </div>
            <div className="panel-soft px-3 py-3 text-center">
              <div className="text-[10px] font-semibold text-slate-400">기록</div>
              <div className="mt-0.5 text-xl font-extrabold text-white">{summary.runCount}</div>
              <div className="text-[10px] text-slate-500">회</div>
            </div>
            <div className="panel-soft px-3 py-3 text-center">
              <div className="text-[10px] font-semibold text-slate-400">크루 내 순위</div>
              <div className="mt-0.5 text-xl font-extrabold text-white">
                {summary.rank ? `${summary.rank}위` : "-"}
              </div>
              <div className="text-[10px] text-slate-500">/{summary.memberCount}명</div>
            </div>
          </div>
        </div>
      </section>

      {/* 내 프로필 (다른 크루원에게 보이는 카드) */}
      <section className="panel p-5">
        <h2 className="text-[15px] font-extrabold text-white">
          🙋 내 프로필{" "}
          <span className="text-[11px] font-semibold text-slate-400">
            — 크루원이 내 이름을 누르면 이 프로필이 보입니다
          </span>
        </h2>
        <form onSubmit={onSaveProfile} className="mt-3 space-y-3">
          <div>
            <label htmlFor="prof-bio" className="mb-1 block text-[12px] font-bold text-slate-300">
              한 줄 소개
            </label>
            <input
              id="prof-bio"
              className="field"
              maxLength={200}
              placeholder="예) 오산천 10K 매일 뛰어요!"
              value={bio}
              onChange={(e) => setBio(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label htmlFor="prof-pb5k" className="mb-1 block text-[12px] font-bold text-slate-300">
                PB 5K
              </label>
              <input id="prof-pb5k" className="field" maxLength={20} placeholder="예) 19:30" value={pb5k} onChange={(e) => setPb5k(e.target.value)} />
            </div>
            <div>
              <label htmlFor="prof-pb10k" className="mb-1 block text-[12px] font-bold text-slate-300">
                PB 10K
              </label>
              <input id="prof-pb10k" className="field" maxLength={20} placeholder="예) 41:20" value={pb10k} onChange={(e) => setPb10k(e.target.value)} />
            </div>
            <div>
              <label htmlFor="prof-pbhalf" className="mb-1 block text-[12px] font-bold text-slate-300">
                PB 하프
              </label>
              <input id="prof-pbhalf" className="field" maxLength={20} placeholder="예) 1:32:10" value={pbHalf} onChange={(e) => setPbHalf(e.target.value)} />
            </div>
            <div>
              <label htmlFor="prof-pbfull" className="mb-1 block text-[12px] font-bold text-slate-300">
                PB 풀코스
              </label>
              <input id="prof-pbfull" className="field" maxLength={20} placeholder="예) 3:15:00" value={pbFull} onChange={(e) => setPbFull(e.target.value)} />
            </div>
          </div>
          {profileErr && (
            <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-3 py-2 text-[12px] text-red-200">
              {profileErr}
            </div>
          )}
          {profileMsg && (
            <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200">
              {profileMsg}
            </div>
          )}
          <div className="flex justify-end">
            <button type="submit" className="btn-primary !py-2 !text-[13px]" disabled={profileBusy}>
              {profileBusy ? "저장 중…" : "프로필 저장"}
            </button>
          </div>
        </form>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 가민 연동 */}
        <section className="panel p-5">
          <h2 className="text-[15px] font-extrabold text-white">⌚ 가민 자동 연동</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
            가민 커넥트 시계에 저장한 러닝이 <b className="text-slate-200">크루허브 룰</b>에 맞춰 자동으로
            인증됩니다. 원스텝(onesteptc.com)과 가민 연동을 함께 쓰는 경우 양쪽에 각자의 룰로 동시에
            반영됩니다.
          </p>

          <div
            className={`mt-4 flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 ${
              garmin.connected
                ? "border-emerald-400/35 bg-emerald-500/10"
                : "border-white/12 bg-white/4"
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[13px] font-bold text-white">
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full ${
                    garmin.connected ? "bg-emerald-400" : "bg-slate-500"
                  }`}
                />
                {garmin.connected ? "가민 자동 연동 중" : "가민 연동 안 됨"}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-slate-400">
                {garmin.connected
                  ? `연결 ${garmin.connectedAt ? formatKoreanDate(isoToKstDateKey(garmin.connectedAt)) : ""} · ID ${garmin.garminUserId?.slice(0, 8)}…`
                  : "가민 커넥트 OAuth 승인만 하면 자동으로 연결됩니다."}
              </div>
            </div>
            {garmin.connected ? (
              <button
                type="button"
                className="btn-danger shrink-0 !px-3 !py-2 !text-[12px]"
                onClick={onDisconnectGarmin}
                disabled={garminBusy}
              >
                {garminBusy ? "해제 중…" : "가민 연동 해제"}
              </button>
            ) : (
              <a href="/api/me/garmin/start" className="btn-primary shrink-0 !px-3.5 !py-2 !text-[12px]">
                가민 자동 연동
              </a>
            )}
          </div>
        </section>

        {/* 수동 기록 */}
        <section className="panel p-5">
          <h2 className="text-[15px] font-extrabold text-white">✍️ 직접 입력 (비가민 러너)</h2>
          {!season || !season.joined || season.phase !== "active" ? (
            <p className="mt-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-3 text-[12px] text-amber-200">
              {!season
                ? "진행 중인 시즌이 없어 지금은 기록을 올릴 수 없습니다."
                : season.phase === "scheduled"
                  ? `⏳ 시즌이 아직 시작되지 않았습니다. ${formatKstDateTime(season.startsAt)}에 시작되며, 그 시각부터 기록이 집계됩니다.`
                  : season.phase === "ended"
                    ? "🏁 종료된 시즌입니다. 종료된 시즌에는 새 기록이 집계되지 않습니다."
                    : "소속 크루가 이번 시즌에 참전하면 직접 입력을 할 수 있습니다. 크루장에게 참전을 요청하세요."}
            </p>
          ) : (
            <form onSubmit={onSubmitRecord} className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="rec-date">
                    날짜
                  </label>
                  <input
                    id="rec-date"
                    type="date"
                    max={today}
                    className="field"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="rec-type">
                    종목
                  </label>
                  <select
                    id="rec-type"
                    className="field"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                  >
                    {allowedCategories.map((c) => (
                      <option key={c} value={c}>
                        {CATEGORY_EMOJI[c]} {CATEGORY_LABELS[c]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="rec-distance">
                    거리 (km)
                  </label>
                  <input
                    id="rec-distance"
                    type="number"
                    step="0.01"
                    min="0.1"
                    className="field"
                    placeholder="예) 5.2"
                    value={distance}
                    onChange={(e) => setDistance(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="rec-minutes">
                    시간 (분, 선택)
                  </label>
                  <input
                    id="rec-minutes"
                    type="number"
                    step="1"
                    min="0"
                    className="field"
                    placeholder="예) 32"
                    value={minutes}
                    onChange={(e) => setMinutes(e.target.value)}
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="rec-memo">
                  메모 (선택)
                </label>
                <input
                  id="rec-memo"
                  className="field"
                  placeholder="예) 토요일 한강 5k"
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                />
              </div>
              <div className="rounded-xl bg-white/4 px-3 py-2 text-[11px] leading-relaxed text-slate-400">
                적용 룰 · 최소 {season.rules.minDistanceKm}km · 일일 최대 {season.rules.dailyMaxKm}km ·
                주말 {season.rules.weekendBonusMultiplier}배
              </div>
              {formError && (
                <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-3 py-2 text-[12px] text-red-200">
                  {formError}
                </div>
              )}
              {formSuccess && (
                <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 px-3 py-2 text-[12px] text-emerald-200">
                  {formSuccess}
                </div>
              )}
              <button type="submit" className="btn-primary w-full" disabled={busy}>
                {busy ? "등록 중…" : "기록 등록하기"}
              </button>
            </form>
          )}
        </section>
      </div>

      {/* 내 기록 */}
      <section className="panel p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-extrabold text-white">내 기록</h2>
          <span className="text-[11px] text-slate-400">{records.length}개</span>
        </div>
        {records.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-slate-400">아직 기록이 없습니다.</p>
        ) : (
          <ul className="divide-y divide-white/6">
            {records.map((log) => {
              const garminLog = log.source === "garmin";
              return (
                <li key={log.id} className="flex items-center gap-3 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/6 text-base">
                    {CATEGORY_EMOJI[log.activity_type as keyof typeof CATEGORY_EMOJI] ?? "🏃"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-1.5 text-[13px]">
                      <span className="font-bold text-white">
                        {formatKoreanDate(log.activity_date)}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {categoryLabel(log.activity_type)}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          garminLog
                            ? "bg-emerald-500/15 text-emerald-300"
                            : "bg-amber-500/15 text-amber-300"
                        }`}
                      >
                        {garminLog ? "⌚ 가민 자동 인증" : "✍️ 직접 입력"}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-400">
                      {log.duration_seconds ? `${formatDuration(log.duration_seconds)} · ` : ""}
                      {log.rule_note ? `${log.rule_note}` : ""}
                      {log.memo ? ` · ${log.memo}` : ""}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-mono text-[14px] font-bold text-gold-300">
                      +{formatKm2(log.credited_km)}km
                    </div>
                    {Number(log.distance_km) !== Number(log.credited_km) && (
                      <div className="text-[10px] text-slate-500">
                        원거리 {formatKm2(log.distance_km)}km
                      </div>
                    )}
                  </div>
                  {log.source === "manual" && (
                    <button
                      type="button"
                      className="ml-1 shrink-0 rounded-lg px-2 py-1 text-[11px] text-slate-400 hover:bg-white/8 hover:text-red-300"
                      onClick={() => onDeleteRecord(log.id)}
                      aria-label="기록 삭제"
                    >
                      삭제
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="flex justify-end">
        <button type="button" className="btn-ghost !text-[12px]" onClick={onLogout}>
          로그아웃
        </button>
      </div>
    </div>
  );
}
