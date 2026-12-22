"use client";

import { useMemo, useState } from "react";

import { MemberAvatar } from "@/components/member-avatar";

export type AttendanceRunItem = {
  id: string;
  dateKey: string;
  dateLabel: string;
  weekdayLabel: string;
  summary: string;
  time: string | null;
  location: string | null;
  targetDistance: string | null;
  /** 출석 인정된 크루원 id */
  attendedMemberIds: string[];
  /** 주간 훈련표에서 참여 신청한 크루원 id */
  signedUpMemberIds: string[];
};

export type AttendanceMemberItem = {
  id: string;
  name: string;
  role: string;
  avatarUrl: string | null;
};

function roleBadge(role: string): string | null {
  if (role === "owner") return "크루장";
  if (role === "manager") return "운영진";
  return null;
}

/**
 * 출석체크 탭 상단 — 정기런 출석 체크.
 *  · 크루장·운영진: 오늘/최근 정기런 회차를 고르고 크루원을 누르면 출석 인정/취소가 즉시 반영된다(토스트).
 *  · 일반 크루원: 본인 출석 내역과 최근 정기런 출석 현황을 읽기 전용으로 본다.
 */
export function CrewAttendancePanel({
  crewId,
  canManage,
  viewerId,
  viewerName,
  todayKey,
  runs,
  members,
}: {
  crewId: string;
  canManage: boolean;
  viewerId: string;
  viewerName: string;
  todayKey: string;
  runs: AttendanceRunItem[];
  members: AttendanceMemberItem[];
}) {
  const [selectedRunId, setSelectedRunId] = useState<string>(runs[0]?.id ?? "");
  const [attendedByRun, setAttendedByRun] = useState<Record<string, string[]>>(() => {
    const map: Record<string, string[]> = {};
    for (const r of runs) map[r.id] = [...r.attendedMemberIds];
    return map;
  });
  const [busyMemberId, setBusyMemberId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const selectedRun = runs.find((r) => r.id === selectedRunId) ?? runs[0] ?? null;
  const attendedIds = selectedRun ? (attendedByRun[selectedRun.id] ?? []) : [];
  const attendedSet = useMemo(() => new Set(attendedIds), [attendedIds]);
  const signedUpSet = useMemo(() => new Set(selectedRun?.signedUpMemberIds ?? []), [selectedRun]);

  const myAttendedRunIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of runs) {
      if ((attendedByRun[r.id] ?? []).includes(viewerId)) set.add(r.id);
    }
    return set;
  }, [runs, attendedByRun, viewerId]);

  const lastMyAttended = useMemo(() => {
    const hit = runs
      .filter((r) => myAttendedRunIds.has(r.id))
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey))[0];
    return hit ? hit.dateKey : null;
  }, [runs, myAttendedRunIds]);

  function flash(type: "ok" | "err", text: string) {
    setToast({ type, text });
    window.setTimeout(() => {
      setToast((cur) => (cur && cur.text === text ? null : cur));
    }, 2600);
  }

  async function toggleAttendance(member: AttendanceMemberItem) {
    if (!selectedRun || busyMemberId) return;
    setBusyMemberId(member.id);
    try {
      const res = await fetch("/api/crew/training", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          crewId,
          action: "toggle-attendance",
          dayId: selectedRun.id,
          memberId: member.id,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        attended?: boolean;
        attendedMemberIds?: string[];
      };
      if (!res.ok || data.ok !== true) {
        throw new Error(data.error || "출석을 처리하지 못했어요.");
      }
      const nextIds = Array.isArray(data.attendedMemberIds) ? data.attendedMemberIds : [];
      setAttendedByRun((cur) => ({ ...cur, [selectedRun.id]: nextIds }));
      flash("ok", data.attended ? `✅ ${member.name} 출석 복구` : `${member.name} 출석 취소`);
    } catch (e) {
      flash("err", e instanceof Error ? e.message : "출석을 처리하지 못했어요.");
    } finally {
      setBusyMemberId(null);
    }
  }

  const roleSortedMembers = useMemo(() => {
    const rank = (r: string) => (r === "owner" ? 0 : r === "manager" ? 1 : 2);
    return [...members].sort(
      (a, b) => rank(a.role) - rank(b.role) || a.name.localeCompare(b.name, "ko"),
    );
  }, [members]);

  return (
    <section className="panel relative overflow-hidden p-4 sm:p-5" data-testid="attendance-check-section">
      <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-blue-100/60 blur-3xl" />
      <div className="relative">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[17px] font-extrabold tracking-tight text-slate-900 sm:text-[19px]">
              ✅ 정기런 출석 체크
            </h2>
            <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
              주간 훈련표에서 <b className="text-slate-700">정기런</b>으로 표시한 날에 <b className="text-blue-700">참여</b>를 누르면{" "}
              <b className="text-emerald-700">자동 출석 인정</b>돼요.
              {canManage
                ? " 안 온 크루원은 이름을 눌러 출석 취소 — 다시 누르면 출석 복구."
                : " 출석 체크는 크루장·운영진이 할 수 있어요."}
            </p>
          </div>
          {toast ? (
            <span
              role={toast.type === "err" ? "alert" : "status"}
              data-testid="attendance-toast"
              className={`rounded-full px-2.5 py-1 text-[11px] font-extrabold ${
                toast.type === "ok"
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                  : "bg-rose-50 text-rose-600 ring-1 ring-rose-200"
              }`}
            >
              {toast.text}
            </span>
          ) : null}
        </div>

        {runs.length === 0 ? (
          <div
            data-testid="attendance-check-empty"
            className="mt-4 rounded-xl border border-dashed border-sky-200 bg-sky-50/40 px-3 py-6 text-center text-[12.5px] text-slate-500"
          >
            아직 지난 정기런이 없어요. 주간 훈련표에서 정기런 일정을 등록하면 여기서 출석을 체크할 수 있어요.
          </div>
        ) : (
          <>
            {/* 정기런 회차 선택 칩 */}
            <div
              className="mt-3 flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              data-testid="attendance-run-list"
            >
              {runs.map((r) => {
                const active = selectedRun?.id === r.id;
                const count = (attendedByRun[r.id] ?? []).length;
                return (
                  <button
                    key={r.id}
                    type="button"
                    data-testid={`attendance-run-${r.id}`}
                    data-selected={active ? "true" : "false"}
                    aria-pressed={active}
                    onClick={() => setSelectedRunId(r.id)}
                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-left text-[11.5px] font-extrabold whitespace-nowrap transition-colors ${
                      active
                        ? "border-blue-400 bg-blue-50 text-blue-700 ring-1 ring-blue-200"
                        : "border-sky-100 bg-white text-slate-600 hover:border-sky-300 hover:text-blue-700"
                    }`}
                  >
                    <span>🏃 {r.dateLabel}</span>
                    {r.dateKey === todayKey ? (
                      <span className="rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] leading-none font-extrabold text-white">
                        오늘
                      </span>
                    ) : null}
                    <span className="rounded-full bg-white/80 px-1.5 py-0.5 text-[9.5px] leading-none font-bold text-slate-500 ring-1 ring-sky-100">
                      출석 {count}
                    </span>
                  </button>
                );
              })}
            </div>

            {selectedRun ? (
              <div className="mt-3 rounded-2xl border border-sky-100 bg-white/90 p-3" data-testid="attendance-selected-run">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="text-[13px] font-extrabold text-slate-900">
                    {selectedRun.dateLabel} {selectedRun.summary || "정기런"}
                  </span>
                  {selectedRun.time ? (
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10.5px] font-bold text-sky-700">
                      ⏰ {selectedRun.time}
                    </span>
                  ) : null}
                  {selectedRun.location ? (
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10.5px] font-bold text-sky-700">
                      📍 {selectedRun.location}
                    </span>
                  ) : null}
                  {selectedRun.targetDistance ? (
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[10.5px] font-bold text-sky-700">
                      {selectedRun.targetDistance}
                    </span>
                  ) : null}
                  <span className="ml-auto text-[10.5px] font-bold text-slate-500" data-testid="attendance-selected-count">
                    출석 {attendedIds.length}명 · 참여 신청 {selectedRun.signedUpMemberIds.length}명 · 크루원 {members.length}명
                  </span>
                </div>

                {canManage ? (
                  <div className="mt-2 flex items-center justify-between gap-2 text-[10px] font-bold text-slate-400">
                    <span>🗳️ 참여 신청 = 자동 출석 · 이름을 누르면 출석 취소 / 다시 누르면 복구</span>
                  </div>
                ) : null}
                {canManage ? (
                  <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3" data-testid="attendance-member-toggles">
                    {roleSortedMembers.map((m) => {
                      const attended = attendedSet.has(m.id);
                      const signedUp = signedUpSet.has(m.id);
                      const role = roleBadge(m.role);
                      const busy = busyMemberId === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          data-testid={`attendance-toggle-${m.id}`}
                          data-attended={attended ? "true" : "false"}
                          data-signed-up={signedUp ? "true" : "false"}
                          aria-pressed={attended}
                          aria-label={attended ? `${m.name} 출석 취소` : `${m.name} 출석 복구`}
                          title={attended ? "누르면 출석 취소(결석 처리)" : "누르면 출석 복구"}
                          disabled={busyMemberId !== null}
                          onClick={() => void toggleAttendance(m)}
                          className={`flex items-center gap-1.5 rounded-xl border px-2 py-1.5 text-left transition-all disabled:opacity-60 ${
                            attended
                              ? "border-emerald-300 bg-emerald-50 shadow-[0_6px_16px_-12px_rgba(16,185,129,0.8)]"
                              : "border-sky-100 bg-white hover:border-sky-300 hover:bg-sky-50/60"
                          }`}
                        >
                          <MemberAvatar name={m.name} avatarUrl={m.avatarUrl} size={24} ring={false} />
                          <span className="min-w-0 flex-1">
                            <span className="flex flex-wrap items-center gap-x-1 gap-y-0.5">
                              <span className="text-[11.5px] leading-tight font-extrabold whitespace-nowrap text-slate-900">{m.name}</span>
                              {role ? (
                                <span className="shrink-0 rounded-full bg-sky-100 px-1 py-0.5 text-[8.5px] leading-none font-bold text-slate-700">
                                  {role}
                                </span>
                              ) : null}
                            </span>
                            <span className="mt-0.5 block truncate text-[9px] leading-none font-bold text-slate-400">
                              {attended && signedUp
                                ? "참여 신청 → 자동 출석"
                                : attended
                                  ? "출석 인정"
                                  : signedUp
                                    ? "참여 신청 · 출석 취소됨"
                                    : "참여 신청 없음"}
                            </span>
                          </span>
                          <span
                            className={`shrink-0 text-[10px] leading-none font-extrabold ${
                              attended ? "text-emerald-700" : "text-slate-300"
                            }`}
                            aria-hidden="true"
                          >
                            {busy ? "…" : attended ? "✅" : "○"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="mt-3 rounded-xl border border-sky-100 bg-sky-50/50 px-3 py-2.5 text-[12px] text-slate-600">
                    이 정기런 출석 현황:{" "}
                    <b className="text-slate-900">
                      {attendedIds.length >= 0
                        ? `${attendedIds.length}명 출석`
                        : "0명 출석"}
                    </b>
                    {attendedSet.has(viewerId) ? (
                      <span className="ml-1.5 rounded-full bg-emerald-50 px-2 py-0.5 text-[10.5px] font-extrabold text-emerald-700 ring-1 ring-emerald-200">
                        ✅ {viewerName}님 출석 인정
                      </span>
                    ) : (
                      <span className="ml-1.5 rounded-full bg-white px-2 py-0.5 text-[10.5px] font-bold text-slate-500 ring-1 ring-sky-100">
                        {viewerName}님 미참석
                      </span>
                    )}
                    <p className="mt-1.5 text-[11.5px] leading-relaxed text-slate-500">
                      출석 인정 명단:{" "}
                      {attendedIds.length > 0
                        ? roleSortedMembers
                            .filter((m) => attendedSet.has(m.id))
                            .map((m) => m.name)
                            .join(", ")
                        : "아직 없어요"}
                    </p>
                  </div>
                )}
              </div>
            ) : null}

            {/* 일반 크루원용 내 출석 요약 (운영진은 하단 통계 대시보드에서 상세 확인) */}
            {!canManage ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-blue-100 bg-blue-50/60 px-3 py-2.5 text-[12px] font-bold text-slate-700" data-testid="attendance-my-summary">
                <span>
                  🙋 내 출석: 최근 정기런 <b className="text-blue-700">{runs.length}회</b> 중{" "}
                  <b className="text-emerald-700">{myAttendedRunIds.size}회</b> 출석
                </span>
                {lastMyAttended ? (
                  <span className="text-[11px] font-semibold text-slate-500">
                    최근 참석 {lastMyAttended.slice(5).replace("-", "/")}
                  </span>
                ) : null}
              </div>
            ) : null}
          </>
        )}
      </div>
    </section>
  );
}
