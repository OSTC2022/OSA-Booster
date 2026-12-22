"use client";

import { useMemo, useState } from "react";

import { CrewModal } from "@/components/crew-modal";
import { formatKstDateTime } from "@/lib/kst";
import {
  TRAINING_WEEKDAY_LABELS,
  addDays,
  formatDateWithWeekdayLabel,
  formatTrainingTimesLabel,
  getMondayKeyForDateKey,
  isTrainingDayVotable,
  mergeDaysIntoWeek,
  trainingDayHasContent,
  type TrainingDayInput,
  type TrainingDayView,
  type TrainingPlaceView,
  type TrainingSignup,
  type TrainingSnapshotView,
  type TrainingWeekBundle,
  type TrainingWeekday,
} from "@/lib/training-shared";

type Message = { type: "ok" | "err"; text: string } | null;

type DeleteTarget =
  | { kind: "snapshot"; id: string; name: string; isTemplate: boolean }
  | { kind: "place"; id: string; name: string };

function draftFromBundle(bundle: TrainingWeekBundle): TrainingDayInput[] {
  return mergeDaysIntoWeek(bundle.days, bundle.weekStart);
}

function restLabel(day: TrainingDayView): string {
  if (day.is_hidden) return "휴식";
  if (day.training_summary.trim() && !isTrainingDayVotable(day)) return "휴식";
  return "일정 없음";
}

function ParticipationToggle({
  active,
  pending,
  disabled,
  onToggle,
  testId,
}: {
  active: boolean;
  pending: boolean;
  disabled: boolean;
  onToggle: () => void;
  testId?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      aria-label={active ? "참여 취소" : "참여하기"}
      data-testid={testId}
      disabled={disabled || pending}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
      className={`relative h-8 w-[5.1rem] shrink-0 rounded-full border p-0.5 transition-all duration-300 ${
        active
          ? "border-blue-400 bg-blue-50 shadow-[0_6px_16px_-8px_rgba(37,99,235,0.7)]"
          : "border-sky-200 bg-slate-50"
      } ${disabled || pending ? "opacity-60" : ""}`}
    >
      <span
        className={`pointer-events-none absolute bottom-0.5 top-0.5 w-[calc(50%-2px)] rounded-full transition-all duration-300 ease-out ${
          active ? "left-0.5 bg-gradient-to-r from-blue-600 to-sky-500" : "left-[calc(50%)] bg-white shadow-sm"
        }`}
      />
      <span className="relative z-10 grid h-full grid-cols-2 text-[10.5px] font-extrabold leading-none">
        <span className={`flex items-center justify-center transition-colors ${active ? "text-white" : "text-slate-400"}`}>
          참여
        </span>
        <span className={`flex items-center justify-center transition-colors ${active ? "text-slate-400" : "text-blue-700"}`}>
          취소
        </span>
      </span>
      {pending ? (
        <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/60 text-[10px] font-bold text-blue-700">
          처리 중
        </span>
      ) : null}
    </button>
  );
}

export function CrewTrainingBoard({ initialBundle }: { initialBundle: TrainingWeekBundle }) {
  const crewId = initialBundle.crewId;
  const [bundle, setBundle] = useState<TrainingWeekBundle>(initialBundle);
  const [draft, setDraft] = useState<TrainingDayInput[]>(() => draftFromBundle(initialBundle));
  const [dirty, setDirty] = useState(false);
  const [loadingWeek, setLoadingWeek] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<Message>(null);
  const [participantDayId, setParticipantDayId] = useState<string | null>(null);
  const [staffMemberId, setStaffMemberId] = useState("");
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [loadPrevOpen, setLoadPrevOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const canEdit = bundle.canEdit;
  const currentWeekStart = getMondayKeyForDateKey(bundle.currentWeekStart);
  const participantDay = participantDayId ? bundle.days.find((d) => d.id === participantDayId) ?? null : null;

  const addableMembers = useMemo(() => {
    if (!participantDay) return bundle.members;
    const signed = new Set(participantDay.signups.map((s) => s.member_id));
    return bundle.members.filter((m) => !signed.has(m.id));
  }, [bundle.members, participantDay]);

  function showMessage(type: Message) {
    setMessage(type);
  }

  async function post<T extends Record<string, unknown>>(payload: Record<string, unknown>): Promise<
    { ok: true } & T | { ok: false; error: string }
  > {
    try {
      const res = await fetch("/api/crew/training", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ crewId, ...payload }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        return { ok: false, error: typeof data.error === "string" ? data.error : "요청을 처리하지 못했습니다." };
      }
      return data as { ok: true } & T;
    } catch {
      return { ok: false, error: "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." };
    }
  }

  function patchDay(dayId: string, patch: Partial<TrainingDayView>) {
    setBundle((prev) =>
      prev
        ? {
            ...prev,
            days: prev.days.map((d) => (d.id === dayId ? { ...d, ...patch } : d)),
          }
        : prev,
    );
  }

  async function goWeek(targetWeekStart: string) {
    if (loadingWeek) return;
    if (dirty && canEdit) {
      const ok = window.confirm("저장하지 않은 훈련표 수정 내용이 있어요. 다른 주로 이동할까요?");
      if (!ok) return;
    }
    setLoadingWeek(true);
    setMessage(null);
    try {
      const res = await fetch(
        `/api/crew/training?crewId=${encodeURIComponent(crewId)}&week=${encodeURIComponent(targetWeekStart)}`,
        { cache: "no-store" },
      );
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; bundle?: TrainingWeekBundle; error?: string };
      if (!res.ok || !data.bundle) {
        setMessage({ type: "err", text: data.error ?? "주간 훈련표를 불러오지 못했습니다." });
        return;
      }
      setBundle(data.bundle);
      setDraft(draftFromBundle(data.bundle));
      setDirty(false);
      setParticipantDayId(null);
    } catch {
      setMessage({ type: "err", text: "주간 훈련표를 불러오지 못했습니다." });
    } finally {
      setLoadingWeek(false);
    }
  }

  function updateDay(weekday: TrainingWeekday, patch: Partial<TrainingDayInput>) {
    setDraft((current) => current.map((day) => (day.weekday === weekday ? { ...day, ...patch } : day)));
    setDirty(true);
  }

  function applyPlace(weekday: TrainingWeekday, place: TrainingPlaceView) {
    updateDay(weekday, { location_label: place.location_label, map_url: place.map_url });
    showMessage({ type: "ok", text: `${TRAINING_WEEKDAY_LABELS[weekday]}요일에 [${place.location_label}] 장소를 불러왔습니다.` });
  }

  async function savePlaceForDay(day: TrainingDayInput) {
    if (!day.location_label.trim()) return;
    setBusy(`place-${day.weekday}`);
    const result = await post<{ bundle: TrainingWeekBundle }>({
      action: "save-place",
      location_label: day.location_label,
      map_url: day.map_url,
      weekStart: bundle.weekStart,
    });
    setBusy(null);
    if (!result.ok) {
      showMessage({ type: "err", text: result.error });
      return;
    }
    setBundle((prev) => ({ ...prev, library: result.bundle.library }));
    showMessage({ type: "ok", text: "장소를 저장 목록에 추가했습니다." });
  }

  const recentWeeks = useMemo(() => {
    if (bundle.recentWeeks.length > 0) return bundle.recentWeeks;
    return bundle.previousWritten
      ? [
          {
            weekStart: bundle.previousWritten.weekStart,
            weekLabel: bundle.previousWritten.weekLabel,
            days: bundle.previousWritten.days,
          },
        ]
      : [];
  }, [bundle.recentWeeks, bundle.previousWritten]);

  function applyRecentWeek(week: TrainingWeekBundle["recentWeeks"][number]) {
    setDraft(mergeDaysIntoWeek(week.days, bundle.weekStart));
    setDirty(true);
    setLoadPrevOpen(false);
    showMessage({
      type: "ok",
      text: `[${week.weekLabel}] 훈련을 불러왔습니다. 아래 [훈련표 저장]을 누르면 현재 주(${bundle.weekLabel})에 반영됩니다.`,
    });
  }

  function loadSnapshot(snapshot: TrainingSnapshotView) {
    setDraft(mergeDaysIntoWeek(snapshot.days, bundle.weekStart));
    setDirty(true);
    setMessage({
      type: "ok",
      text: `[${snapshot.name}] 훈련을 불러왔습니다. 아래 [훈련표 저장]을 누르면 이번 주에 반영됩니다.`,
    });
  }

  async function saveWeek() {
    setBusy("save-week");
    const result = await post<{ bundle: TrainingWeekBundle }>({
      action: "save-week",
      weekStart: bundle.weekStart,
      days: draft,
    });
    setBusy(null);
    if (!result.ok) {
      showMessage({ type: "err", text: result.error });
      return;
    }
    setBundle(result.bundle);
    setDraft(draftFromBundle(result.bundle));
    setDirty(false);
    showMessage({ type: "ok", text: "주간 훈련표를 저장했습니다. 크루원 화면에 바로 반영됩니다." });
  }

  async function saveTemplate() {
    const name = templateName.trim();
    if (!name) {
      showMessage({ type: "err", text: "훈련 세트 이름을 입력해주세요." });
      return;
    }
    setBusy("save-template");
    const result = await post<{ bundle: TrainingWeekBundle }>({
      action: "save-template",
      name,
      days: draft,
      weekStart: bundle.weekStart,
    });
    setBusy(null);
    if (!result.ok) {
      showMessage({ type: "err", text: result.error });
      return;
    }
    setBundle((prev) => ({ ...prev, library: result.bundle.library }));
    setTemplateModalOpen(false);
    setTemplateName("");
    showMessage({ type: "ok", text: `[${name}] 훈련 세트를 저장했습니다.` });
  }

  async function confirmDelete() {
    const target = deleteTarget;
    if (!target) return;
    setBusy("delete");
    const result =
      target.kind === "snapshot"
        ? await post<{ bundle: TrainingWeekBundle }>({ action: "delete-snapshot", snapshotId: target.id })
        : await post<{ bundle: TrainingWeekBundle }>({ action: "delete-place", placeId: target.id });
    setBusy(null);
    if (!result.ok) {
      setDeleteTarget(null);
      showMessage({ type: "err", text: result.error });
      return;
    }
    setBundle((prev) => ({ ...prev, library: result.bundle.library }));
    setDeleteTarget(null);
    showMessage({
      type: "ok",
      text: target.kind === "snapshot" ? "저장된 훈련 항목을 삭제했습니다." : `[${target.name}] 장소를 삭제했습니다.`,
    });
  }

  async function toggleSignup(day: TrainingDayView) {
    if (!day.id) return;
    setBusy(`signup-${day.id}`);
    const result = await post<{ signedUp: boolean; signupCount: number; signups: TrainingSignup[] }>({
      action: "toggle-signup",
      dayId: day.id,
    });
    setBusy(null);
    if (!result.ok) {
      showMessage({ type: "err", text: result.error });
      return;
    }
    patchDay(day.id, { is_signed_up: result.signedUp, signup_count: result.signupCount, signups: result.signups });
    showMessage({
      type: "ok",
      text: result.signedUp
        ? `${day.weekday_label}요일 훈련에 참여 신청했습니다.`
        : `${day.weekday_label}요일 훈련 참여를 취소했습니다.`,
    });
  }

  async function staffAddSignup(day: TrainingDayView, memberId: string) {
    if (!day.id || !memberId) return;
    setBusy(`staff-add-${day.id}`);
    const result = await post<{ alreadySignedUp: boolean; signupCount: number; signups: TrainingSignup[] }>({
      action: "staff-add-signup",
      dayId: day.id,
      memberId,
    });
    setBusy(null);
    if (!result.ok) {
      showMessage({ type: "err", text: result.error });
      return;
    }
    patchDay(day.id, { signup_count: result.signupCount, signups: result.signups });
    setStaffMemberId("");
    showMessage({ type: "ok", text: result.alreadySignedUp ? "이미 참여 중인 크루원입니다." : "참여자로 추가했습니다." });
  }

  async function staffRemoveSignup(day: TrainingDayView, memberId: string) {
    if (!day.id) return;
    setBusy(`staff-remove-${day.id}-${memberId}`);
    const result = await post<{ signupCount: number; signups: TrainingSignup[] }>({
      action: "staff-remove-signup",
      dayId: day.id,
      memberId,
    });
    setBusy(null);
    if (!result.ok) {
      showMessage({ type: "err", text: result.error });
      return;
    }
    patchDay(day.id, { signup_count: result.signupCount, signups: result.signups });
    showMessage({ type: "ok", text: "참여자를 삭제했습니다." });
  }

  async function toggleAttendance(day: TrainingDayView, memberId: string) {
    if (!day.id) return;
    const prev = day.attended_member_ids;
    const wasAttended = prev.includes(memberId);
    // 낙관적 반영 — 클릭 즉시 출석 인정/취소가 보인다
    patchDay(day.id, {
      attended_member_ids: wasAttended ? prev.filter((id) => id !== memberId) : [...prev, memberId],
    });
    const key = `attendance-${day.id}-${memberId}`;
    setBusy(key);
    setMessage(null);
    const result = await post<{ attended: boolean; attendedMemberIds: string[] }>({
      action: "toggle-attendance",
      dayId: day.id,
      memberId,
    });
    setBusy(null);
    if (!result.ok) {
      patchDay(day.id, { attended_member_ids: prev });
      showMessage({ type: "err", text: result.error });
      return;
    }
    patchDay(day.id, { attended_member_ids: result.attendedMemberIds });
    showMessage({ type: "ok", text: result.attended ? `출석을 인정했습니다.` : `출석 인정을 취소했습니다.` });
  }

  const visibleDays = bundle.days.filter((day) => isTrainingDayVotable(day));
  const hasAnySchedule = bundle.days.some((day) => day.id !== null);
  const mySignedCount = visibleDays.filter((d) => d.is_signed_up).length;

  return (
    <div className="space-y-5">
      {/* 헤더 + 주차 이동 */}
      <section className="panel p-5 sm:p-6" data-testid="training-board">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="rounded-full bg-blue-50 px-2.5 py-1 text-blue-700">{bundle.crewName}</span>
              <span className="rounded-full bg-sky-50 px-2.5 py-1 text-slate-600">크루 내부 전용</span>
              {bundle.isCurrentWeek ? (
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">이번 주</span>
              ) : null}
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-slate-900">🏃 주간 훈련표</h1>
            <p className="mt-1 text-[12.5px] leading-relaxed text-slate-500">
              한 주(월~일) 훈련을 한눈에 정리하고, 크루원은 요일별 <b className="text-blue-700">[참여]</b> 버튼으로
              참여 신청을 합니다.
              {canEdit
                ? " 크루장·운영진은 훈련 내용·시간·목표 거리·페이스·집결 장소를 적고 저장할 수 있어요."
                : ""}
            </p>
          </div>

          <div className="mt-3 flex w-full flex-col gap-2 lg:mt-0 lg:w-auto lg:items-end">
            <span
              data-testid="week-label"
              className="inline-flex w-fit items-center justify-center self-center rounded-xl border border-sky-100 bg-sky-50 px-3.5 py-2 text-[13px] font-extrabold tabular-nums text-slate-800 lg:self-end"
            >
              📅 {bundle.weekLabel}
            </span>
            <div
              className="grid w-full grid-cols-3 gap-1.5 lg:w-[21rem]"
              role="group"
              aria-label="주차 이동"
            >
              <button
                type="button"
                data-testid="week-prev"
                className="btn-ghost w-full whitespace-nowrap !px-2 !py-1.5 !text-[12px]"
                disabled={loadingWeek}
                onClick={() => goWeek(addDays(bundle.weekStart, -7))}
              >
                ◀ 지난주
              </button>
              <button
                type="button"
                data-testid="week-today"
                aria-current={bundle.isCurrentWeek ? "date" : undefined}
                className={`w-full whitespace-nowrap rounded-xl border px-2 py-1.5 text-[12px] font-bold transition-colors ${
                  bundle.isCurrentWeek
                    ? "border-blue-500 bg-blue-600 text-white shadow-sm"
                    : "border-sky-100 bg-white text-slate-700 hover:border-sky-300 hover:bg-sky-50"
                }`}
                disabled={loadingWeek}
                onClick={() => goWeek(currentWeekStart)}
              >
                이번주
              </button>
              <button
                type="button"
                data-testid="week-next"
                className="btn-ghost w-full whitespace-nowrap !px-2 !py-1.5 !text-[12px]"
                disabled={loadingWeek}
                onClick={() => goWeek(addDays(bundle.weekStart, 7))}
              >
                다음주 ▶
              </button>
            </div>
          </div>
        </div>

        {loadingWeek ? (
          <p className="mt-3 rounded-xl border border-sky-100 bg-sky-50 px-3 py-2 text-[12px] font-semibold text-blue-700">
            주간 훈련표를 불러오는 중…
          </p>
        ) : null}

        {message ? (
          <div
            data-testid="training-message"
            className={`mt-3 rounded-xl border px-3.5 py-2.5 text-[12.5px] font-semibold ${
              message.type === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border-red-200 bg-red-50 text-red-600"
            }`}
          >
            {message.text}
          </div>
        ) : null}

        {canEdit ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="load-last-week"
              className="btn-ghost !px-3 !py-1.5 !text-[12px]"
              disabled={recentWeeks.length === 0 || busy === "save-week"}
              title={
                recentWeeks.length > 0
                  ? "최근 작성된 훈련 주차를 골라 불러오기"
                  : "불러올 지난 훈련이 없습니다"
              }
              onClick={() => setLoadPrevOpen(true)}
            >
              📋 지난 훈련 불러오기
            </button>
            <button
              type="button"
              data-testid="open-template-modal"
              className="btn-ghost !px-3 !py-1.5 !text-[12px]"
              disabled={busy === "save-week"}
              onClick={() => {
                setTemplateName("");
                setTemplateModalOpen(true);
              }}
            >
              💾 훈련 세트로 저장
            </button>
            <button
              type="button"
              data-testid="save-week-top"
              className="btn-primary !px-4 !py-2 !text-[12.5px]"
              disabled={busy === "save-week"}
              onClick={saveWeek}
            >
              {busy === "save-week" ? "저장 중…" : "💾 훈련표 저장"}
            </button>
            {dirty ? (
              <span className="text-[11.5px] font-bold text-amber-600">● 저장하지 않은 변경 사항이 있어요</span>
            ) : null}
          </div>
        ) : null}
      </section>

      {/* 편집(크루장·운영진) */}
      {canEdit ? (
        <section className="space-y-3" data-testid="training-editor">
          {draft.map((day) => {
            const savedDay = bundle.days.find((d) => d.weekday === day.weekday);
            const signups = savedDay?.signups ?? [];
            const places = bundle.library.places;
            const savePlaceBusy = busy === `place-${day.weekday}`;
            return (
              <div
                key={day.weekday}
                data-testid={`editor-day-${day.weekday}`}
                className={`panel p-4 ${day.is_hidden ? "border-dashed opacity-80" : ""}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600 text-[12.5px] font-extrabold text-white">
                      {TRAINING_WEEKDAY_LABELS[day.weekday]}
                    </span>
                    <span className="text-[12.5px] font-bold tabular-nums text-slate-600">
                      {formatDateWithWeekdayLabel(day.schedule_date) ?? ""}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {savedDay?.id ? (
                      <span className="rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
                        👥 {signups.length}명 참여
                      </span>
                    ) : null}
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11.5px] font-bold text-emerald-700">
                      <input
                        type="checkbox"
                        data-testid={`day-regular-${day.weekday}`}
                        className="h-3.5 w-3.5 accent-emerald-600"
                        checked={day.is_regular_run}
                        onChange={(e) => updateDay(day.weekday, { is_regular_run: e.target.checked })}
                      />
                      🏃 정기런
                    </label>
                    <label className="flex cursor-pointer items-center gap-1.5 text-[11.5px] font-semibold text-slate-500">
                      <input
                        type="checkbox"
                        className="h-3.5 w-3.5 accent-blue-600"
                        checked={day.is_hidden}
                        onChange={(e) => updateDay(day.weekday, { is_hidden: e.target.checked })}
                      />
                      회원에게 숨김
                    </label>
                  </div>
                </div>

                <div className="mt-3 space-y-2">
                  <textarea
                    data-testid={`day-summary-${day.weekday}`}
                    aria-label={`${TRAINING_WEEKDAY_LABELS[day.weekday]}요일 훈련 내용`}
                    rows={2}
                    className="field resize-y text-[13px]"
                    placeholder="훈련 내용 (예: 10km 빌드업 — 워밍업 2km + 6km 템포 + 쿨다운)"
                    value={day.training_summary}
                    onChange={(e) => updateDay(day.weekday, { training_summary: e.target.value })}
                  />
                  <div className="grid gap-2 sm:grid-cols-3">
                    <input
                      data-testid={`day-time-${day.weekday}`}
                      aria-label={`${TRAINING_WEEKDAY_LABELS[day.weekday]}요일 훈련 시간`}
                      className="field text-[13px]"
                      placeholder="시간 (예: 19:00)"
                      value={day.training_time ?? ""}
                      onChange={(e) => updateDay(day.weekday, { training_time: e.target.value || null })}
                    />
                    <input
                      data-testid={`day-distance-${day.weekday}`}
                      aria-label={`${TRAINING_WEEKDAY_LABELS[day.weekday]}요일 목표 거리`}
                      className="field text-[13px]"
                      placeholder="목표 거리 (예: 10km)"
                      value={day.target_distance}
                      onChange={(e) => updateDay(day.weekday, { target_distance: e.target.value })}
                    />
                    <input
                      data-testid={`day-pace-${day.weekday}`}
                      aria-label={`${TRAINING_WEEKDAY_LABELS[day.weekday]}요일 목표 페이스`}
                      className="field text-[13px]"
                      placeholder="목표 페이스 (예: 5'30&quot;/km)"
                      value={day.target_pace}
                      onChange={(e) => updateDay(day.weekday, { target_pace: e.target.value })}
                    />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      data-testid={`day-location-${day.weekday}`}
                      aria-label={`${TRAINING_WEEKDAY_LABELS[day.weekday]}요일 집결 장소`}
                      className="field text-[13px]"
                      placeholder="📍 집결 장소 (예: 오산 호수공원 주차장)"
                      value={day.location_label}
                      onChange={(e) => updateDay(day.weekday, { location_label: e.target.value })}
                    />
                    <input
                      data-testid={`day-map-${day.weekday}`}
                      aria-label={`${TRAINING_WEEKDAY_LABELS[day.weekday]}요일 지도 URL`}
                      className="field text-[13px]"
                      placeholder="네이버 지도 URL 또는 검색어 (선택)"
                      value={day.map_url}
                      onChange={(e) => updateDay(day.weekday, { map_url: e.target.value })}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-testid={`save-place-${day.weekday}`}
                      className="btn-ghost !px-2.5 !py-1 !text-[11.5px]"
                      disabled={savePlaceBusy || !day.location_label.trim()}
                      onClick={() => savePlaceForDay(day)}
                    >
                      🔖 이 장소 저장
                    </button>
                    {places.length > 0 ? (
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-400">저장된 장소</span>
                        {places.map((place, index) => (
                          <span
                            key={place.id}
                            className="inline-flex items-center overflow-hidden rounded-full border border-sky-200 bg-sky-50 text-[11px] font-bold text-slate-700"
                          >
                            <button
                              type="button"
                              data-testid={`place-chip-${day.weekday}-${index}`}
                              className="px-2.5 py-1 transition-colors hover:bg-blue-50 hover:text-blue-700"
                              title={place.map_url || place.location_label}
                              onClick={() => applyPlace(day.weekday, place)}
                            >
                              📍 {place.location_label}
                            </button>
                            <button
                              type="button"
                              data-testid={`place-delete-${index}`}
                              aria-label={`저장된 장소 ${place.location_label} 삭제`}
                              className="border-l border-sky-200 px-1.5 py-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-500"
                              onClick={() =>
                                setDeleteTarget({ kind: "place", id: place.id, name: place.location_label })
                              }
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </span>
                    ) : null}
                  </div>

                  {savedDay?.id && signups.length > 0 ? (
                    <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-sky-100 bg-sky-50/60 px-2.5 py-2">
                      <span className="text-[11px] font-bold text-slate-500">참여자</span>
                      {signups.map((s) => (
                        <span
                          key={s.member_id}
                          className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700"
                        >
                          {s.member_name}
                          <button
                            type="button"
                            aria-label={`${s.member_name} 참여 삭제`}
                            disabled={busy === `staff-remove-${savedDay.id}-${s.member_id}`}
                            className="text-slate-400 hover:text-red-500"
                            onClick={() => staffRemoveSignup(savedDay, s.member_id)}
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}

          <div className="flex flex-wrap items-center justify-end gap-2">
            {dirty ? <span className="text-[11.5px] font-bold text-amber-600">● 저장하지 않은 변경 사항</span> : null}
            <button
              type="button"
              data-testid="save-week-bottom"
              className="btn-primary"
              disabled={busy === "save-week"}
              onClick={saveWeek}
            >
              {busy === "save-week" ? "저장 중…" : "💾 훈련표 저장"}
            </button>
          </div>
        </section>
      ) : null}

      {/* 크루원 화면 — 주간 훈련표 열람 + 참여 */}
      {canEdit ? (
        <h2 className="pt-1 text-[13px] font-extrabold text-slate-600">👀 크루원 화면 미리보기 — 요일별 참여 현황</h2>
      ) : null}
      <section className="space-y-2.5" data-testid="training-week-view">
        {!hasAnySchedule ? (
          <div className="panel p-8 text-center">
            <p className="text-[14px] font-bold text-slate-900">이번 주에 등록된 훈련 일정이 없어요.</p>
            <p className="mt-1 text-[12.5px] text-slate-500">
              크루장·운영진이 훈련표를 올리면 여기에 보여요.
            </p>
          </div>
        ) : (
          bundle.days.map((day) => {
            if (!isTrainingDayVotable(day)) {
              return (
                <div
                  key={`rest-${day.weekday}`}
                  data-testid={`view-day-${day.weekday}`}
                  className="flex items-center gap-3 rounded-xl border border-dashed border-sky-100 bg-white/60 px-3.5 py-2.5"
                >
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[12px] font-extrabold text-slate-400">
                    {day.weekday_label}
                  </span>
                  <span className="text-[11.5px] font-semibold tabular-nums text-slate-400">
                    {formatDateWithWeekdayLabel(day.schedule_date) ?? ""}
                  </span>
                  <span className="text-[12.5px] text-slate-400">{restLabel(day)}</span>
                </div>
              );
            }
            const pending = busy === `signup-${day.id}`;
            const timesLabel = formatTrainingTimesLabel(day.training_time);
            return (
              <div
                key={`day-${day.weekday}`}
                data-testid={`view-day-${day.weekday}`}
                className={`panel p-4 ${day.is_regular_run ? "border-emerald-200" : ""}`}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-start gap-3 text-left"
                    onClick={() => day.id && setParticipantDayId(day.id)}
                    aria-label={`${day.weekday_label}요일 훈련 참여자 보기`}
                  >
                    <span className="mt-0.5 flex shrink-0 flex-col items-center gap-0.5">
                      <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-[13px] font-extrabold text-white">
                        {day.weekday_label}
                      </span>
                      <span className="text-[10.5px] font-bold tabular-nums text-slate-400">
                        {formatDateWithWeekdayLabel(day.schedule_date)?.slice(0, 5) ?? ""}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block whitespace-pre-line text-[14.5px] font-extrabold leading-snug text-slate-900">
                        {day.training_summary}
                      </span>
                      <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                        {day.is_regular_run ? (
                          <span
                            data-testid={`view-day-regular-${day.weekday}`}
                            className="inline-flex items-center gap-0.5 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700"
                          >
                            🏃 정기런
                          </span>
                        ) : null}
                        {timesLabel ? (
                          <span className="inline-flex items-center rounded-full border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-bold tabular-nums text-blue-700">
                            🕒 {timesLabel}
                          </span>
                        ) : null}
                        {day.target_distance ? (
                          <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                            🎯 {day.target_distance}
                          </span>
                        ) : null}
                        {day.target_pace ? (
                          <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                            ⚡ {day.target_pace}
                          </span>
                        ) : null}
                      </span>
                      {day.location_label ? (
                        <span className="mt-1.5 flex flex-wrap items-center gap-2 text-[12px] text-slate-600">
                          <span className="inline-flex items-center gap-1 font-semibold">
                            📍 {day.location_label}
                          </span>
                          {day.map_href ? (
                            <a
                              href={day.map_href}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-[11px] font-bold text-blue-600 hover:underline"
                            >
                              위치 보기 ↗
                            </a>
                          ) : null}
                        </span>
                      ) : null}
                      <span className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                            day.signup_count > 0
                              ? "border-blue-300 bg-blue-50 text-blue-700"
                              : "border-sky-100 bg-slate-50 text-slate-400"
                          }`}
                        >
                          👥 {day.signup_count}명 참여
                        </span>
                        {day.signups.length > 0 ? (
                          <span className="text-[11.5px] font-semibold text-slate-600">
                            {day.signups.map((s) => s.member_name).join(", ")}
                          </span>
                        ) : null}
                        {day.is_regular_run ? (
                          <span
                            data-testid={`view-day-attendance-${day.weekday}`}
                            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                              day.attended_member_ids.length > 0
                                ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                                : "border-sky-100 bg-slate-50 text-slate-400"
                            }`}
                          >
                            ✅ 출석 {day.attended_member_ids.length}명
                          </span>
                        ) : null}
                        {day.is_signed_up ? (
                          <span className="inline-flex items-center rounded-full bg-blue-600 px-2 py-0.5 text-[10.5px] font-extrabold text-white">
                            내 참여
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </button>
                  <div className="shrink-0">
                    <ParticipationToggle
                      testId={`signup-toggle-${day.weekday}`}
                      active={day.is_signed_up}
                      pending={pending}
                      disabled={!day.id}
                      onToggle={() => toggleSignup(day)}
                    />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>

      {mySignedCount > 0 ? (
        <p className="text-center text-[12px] font-semibold text-blue-700">
          이번 주 {mySignedCount}일 훈련에 참여 신청했어요 🙌
        </p>
      ) : null}

      {/* 훈련 라이브러리(저장된 주간 훈련표 + 훈련 세트) */}
      {canEdit ? (
        <section className="panel p-5" data-testid="training-library">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-extrabold text-slate-900">📚 저장된 훈련 라이브러리</h2>
            <span className="text-[11px] text-slate-500">
              [불러오기]를 누르면 아래 훈련표 초안에 채워지고, [훈련표 저장]으로 이번 주에 반영됩니다.
            </span>
          </div>

          <div className="mt-3 space-y-4">
            <div>
              <p className="text-[12px] font-extrabold text-slate-600">훈련 세트 (템플릿)</p>
              {bundle.library.templates.length === 0 ? (
                <p className="mt-1.5 text-[12px] text-slate-400">
                  아직 저장한 훈련 세트가 없어요. [💾 훈련 세트로 저장]으로 자주 쓰는 주간 훈련을 보관해 보세요.
                </p>
              ) : (
                <ul className="mt-1.5 space-y-1.5">
                  {bundle.library.templates.map((snap, index) => (
                    <li
                      key={snap.id}
                      data-testid={`template-item-${index}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-extrabold text-slate-900">{snap.name}</p>
                        <p className="text-[11px] text-slate-500">
                          저장 {formatKstDateTime(snap.saved_at)} · {snap.days.length}일 훈련
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          data-testid={`template-load-${index}`}
                          className="btn-ghost !px-2.5 !py-1 !text-[11.5px]"
                          onClick={() => loadSnapshot(snap)}
                        >
                          불러오기
                        </button>
                        <button
                          type="button"
                          data-testid={`template-delete-${index}`}
                          aria-label={`${snap.name} 삭제`}
                          className="btn-danger !px-2.5 !py-1 !text-[11.5px]"
                          onClick={() =>
                            setDeleteTarget({ kind: "snapshot", id: snap.id, name: snap.name, isTemplate: true })
                          }
                        >
                          삭제
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <p className="text-[12px] font-extrabold text-slate-600">저장된 주간 훈련표 (자동 저장)</p>
              {bundle.library.weekSnapshots.length === 0 ? (
                <p className="mt-1.5 text-[12px] text-slate-400">저장하면 그 주차 훈련표가 여기에 보관됩니다.</p>
              ) : (
                <ul className="mt-1.5 space-y-1.5">
                  {bundle.library.weekSnapshots.map((snap, index) => (
                    <li
                      key={snap.id}
                      data-testid={`week-snapshot-${index}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-sky-100 bg-white px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-extrabold text-slate-900">{snap.name}</p>
                        <p className="text-[11px] text-slate-500">저장 {formatKstDateTime(snap.saved_at)}</p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          data-testid={`week-snapshot-load-${index}`}
                          className="btn-ghost !px-2.5 !py-1 !text-[11.5px]"
                          onClick={() => loadSnapshot(snap)}
                        >
                          불러오기
                        </button>
                        <button
                          type="button"
                          data-testid={`week-snapshot-delete-${index}`}
                          aria-label={`${snap.name} 삭제`}
                          className="btn-danger !px-2.5 !py-1 !text-[11.5px]"
                          onClick={() =>
                            setDeleteTarget({ kind: "snapshot", id: snap.id, name: snap.name, isTemplate: false })
                          }
                        >
                          삭제
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {/* 참여자 명단 모달 */}
      <CrewModal
        open={participantDay != null}
        onOpenChange={(open) => {
          if (!open) {
            setParticipantDayId(null);
            setStaffMemberId("");
          }
        }}
        title={
          participantDay
            ? `${participantDay.weekday_label}요일 · ${participantDay.training_summary}`
            : "훈련 참여자"
        }
        description={
          participantDay
            ? [
                participantDay.is_regular_run ? "🏃 정기런" : "",
                participantDay.schedule_date_label,
                formatTrainingTimesLabel(participantDay.training_time),
                participantDay.location_label ? `📍 ${participantDay.location_label}` : "",
              ]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
      >
        {participantDay ? (
          <div className="space-y-3">
            {participantDay.signups.length === 0 ? (
              <p className="rounded-xl border border-dashed border-sky-100 bg-sky-50/40 py-5 text-center text-[12.5px] text-slate-500">
                아직 참여 신청한 크루원이 없어요.
              </p>
            ) : (
              <ul className="max-h-56 space-y-1.5 overflow-y-auto" data-testid="participant-list">
                {participantDay.signups.map((signup) => {
                  const attended = participantDay.attended_member_ids.includes(signup.member_id);
                  const attendanceKey = participantDay.id ? `attendance-${participantDay.id}-${signup.member_id}` : "";
                  return (
                  <li
                    key={signup.member_id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-sky-100 bg-white px-3 py-2 text-[12.5px]"
                  >
                    <span className="font-bold text-slate-800">{signup.member_name}</span>
                    <span className="flex items-center gap-2">
                      {canEdit && participantDay.is_regular_run ? (
                        <button
                          type="button"
                          data-testid={`attendance-toggle-${signup.member_id}`}
                          aria-pressed={attended}
                          disabled={busy === attendanceKey}
                          onClick={() => void toggleAttendance(participantDay, signup.member_id)}
                          className={`rounded-lg border px-2 py-0.5 text-[11px] font-extrabold transition-colors disabled:opacity-50 ${
                            attended
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "border-sky-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700"
                          }`}
                        >
                          {attended ? "출석 인정됨 ✓" : "출석 인정"}
                        </button>
                      ) : null}
                      <span className="text-[11px] text-slate-400">{formatKstDateTime(signup.signed_at)}</span>
                      {canEdit ? (
                        <button
                          type="button"
                          aria-label={`${signup.member_name} 참여 삭제`}
                          disabled={busy === `staff-remove-${participantDay.id}-${signup.member_id}`}
                          className="rounded px-1.5 py-0.5 text-[11px] font-bold text-slate-400 hover:bg-red-50 hover:text-red-500"
                          onClick={() => staffRemoveSignup(participantDay, signup.member_id)}
                        >
                          삭제
                        </button>
                      ) : null}
                    </span>
                  </li>
                  );
                })}
              </ul>
            )}

            {canEdit ? (
              <div className="rounded-xl border border-sky-100 bg-sky-50/60 p-3">
                <p className="text-[11.5px] font-extrabold text-slate-600">참여자 추가 (대리 처리)</p>
                {addableMembers.length === 0 ? (
                  <p className="mt-1.5 text-[12px] text-slate-400">추가할 수 있는 크루원이 없습니다.</p>
                ) : (
                  <div className="mt-2 flex gap-2">
                    <select
                      data-testid="staff-add-member-select"
                      aria-label="참여자로 추가할 크루원"
                      className="field !py-1.5 !text-[12.5px]"
                      value={staffMemberId}
                      onChange={(e) => setStaffMemberId(e.target.value)}
                    >
                      <option value="">크루원 선택</option>
                      {addableMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      data-testid="staff-add-member-btn"
                      className="btn-primary shrink-0 !px-3 !py-1.5 !text-[12px]"
                      disabled={!staffMemberId || busy === `staff-add-${participantDay.id}`}
                      onClick={() => staffAddSignup(participantDay, staffMemberId)}
                    >
                      추가
                    </button>
                  </div>
                )}
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                className="btn-ghost !px-3 !py-1.5 !text-[12px]"
                onClick={() => setParticipantDayId(null)}
              >
                닫기
              </button>
              <ParticipationToggle
                testId="modal-signup-toggle"
                active={participantDay.is_signed_up}
                pending={busy === `signup-${participantDay.id}`}
                disabled={!participantDay.id}
                onToggle={() => toggleSignup(participantDay)}
              />
            </div>
          </div>
        ) : null}
      </CrewModal>

      {/* 지난 훈련 불러오기 모달 — 최근 작성된 훈련 목록 최신 날짜순 */}
      <CrewModal
        open={loadPrevOpen}
        onOpenChange={setLoadPrevOpen}
        title="📋 지난 훈련 불러오기"
        description={`최근 작성된 훈련 주차를 최신 날짜순으로 보여 줍니다. 불러올 주차를 선택하면 지금 보고 있는 주(${bundle.weekLabel})의 요일 자리에 채워집니다.`}
        maxWidthClass="max-w-lg"
      >
        <div data-testid="recent-week-modal" className="space-y-2">
          {recentWeeks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-sky-100 bg-sky-50/40 py-5 text-center text-[12.5px] text-slate-500">
              아직 저장된 지난 훈련이 없어요.
            </p>
          ) : (
            <ul className="max-h-72 space-y-1.5 overflow-y-auto" data-testid="recent-week-list">
              {recentWeeks.map((week, index) => {
                const preview = week.days
                  .filter((d) => trainingDayHasContent(d))
                  .map((d) => `${TRAINING_WEEKDAY_LABELS[d.weekday]} ${d.training_summary || d.target_distance || "훈련"}`)
                  .join(" · ");
                const isCurrent = week.weekStart === bundle.weekStart;
                return (
                  <li
                    key={week.weekStart}
                    data-testid={`recent-week-item-${index}`}
                    className="flex items-center justify-between gap-2 rounded-xl border border-sky-100 bg-white px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-extrabold text-slate-900">
                        <span className="tabular-nums">{week.weekLabel}</span>
                        {index === 0 ? (
                          <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-extrabold text-blue-700">
                            최신
                          </span>
                        ) : null}
                        {isCurrent ? (
                          <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-extrabold text-emerald-700">
                            현재 보는 주
                          </span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-snug text-slate-500">
                        {preview || "훈련 내용 없음"}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid={`recent-week-load-${index}`}
                      className="btn-primary shrink-0 !px-3 !py-1.5 !text-[11.5px]"
                      onClick={() => applyRecentWeek(week)}
                    >
                      불러오기
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </CrewModal>

      {/* 훈련 세트 저장 모달 */}
      <CrewModal
        open={templateModalOpen}
        onOpenChange={setTemplateModalOpen}
        title="💾 훈련 세트로 저장"
        description={`지금 편집 중인 ${bundle.weekLabel} 훈련표를 자주 쓰는 세트(템플릿)로 저장합니다.`}
        footer={
          <>
            <button
              type="button"
              className="btn-ghost !px-3.5 !py-2 !text-[12px]"
              disabled={busy === "save-template"}
              onClick={() => setTemplateModalOpen(false)}
            >
              취소
            </button>
            <button
              type="button"
              data-testid="template-save-confirm"
              className="btn-primary !px-3.5 !py-2 !text-[12px]"
              disabled={busy === "save-template" || !templateName.trim()}
              onClick={saveTemplate}
            >
              {busy === "save-template" ? "저장 중…" : "세트 저장"}
            </button>
          </>
        }
      >
        <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="training-template-name">
          훈련 세트 이름
        </label>
        <input
          id="training-template-name"
          data-testid="template-name-input"
          className="field"
          placeholder="예: 마라톤 대비반 주간 훈련"
          value={templateName}
          maxLength={40}
          onChange={(e) => setTemplateName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") void saveTemplate();
          }}
        />
      </CrewModal>

      {/* 삭제 확인 모달 */}
      <CrewModal
        open={deleteTarget != null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="삭제할까요?"
        description={
          deleteTarget
            ? deleteTarget.kind === "place"
              ? `저장된 장소 [${deleteTarget.name}]을(를) 목록에서 삭제합니다.`
              : `저장된 ${deleteTarget.isTemplate ? "훈련 세트" : "주간 훈련표"} [${deleteTarget.name}]을(를) 삭제합니다.`
            : undefined
        }
        footer={
          <>
            <button
              type="button"
              className="btn-ghost !px-3.5 !py-2 !text-[12px]"
              disabled={busy === "delete"}
              onClick={() => setDeleteTarget(null)}
            >
              취소
            </button>
            <button
              type="button"
              data-testid="confirm-delete-btn"
              className="btn-danger !px-3.5 !py-2 !text-[12px]"
              disabled={busy === "delete"}
              onClick={confirmDelete}
            >
              {busy === "delete" ? "삭제 중…" : "삭제"}
            </button>
          </>
        }
      >
        <p className="text-[12.5px] text-slate-500">삭제 후에는 되돌릴 수 없습니다.</p>
      </CrewModal>
    </div>
  );
}
