"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { formatKm } from "@/lib/format";
import { formatKstDateTime, formatKoreanDate } from "@/lib/kst";
import {
  CREW_PLANS,
  SUBSCRIPTION_EVENT_LABEL,
  SUBSCRIPTION_STATUS_LABEL,
  formatKrw,
  getPlan,
} from "@/lib/plans";
import { SeasonCountdown } from "@/components/season-countdown";
import { ACTIVITY_CATEGORIES, CATEGORY_LABELS } from "@/lib/rules";
import { SEASON_PHASE_LABEL, type SeasonPhase } from "@/lib/season";
import type { CrewSubscriptionStatus } from "@/lib/types";

type CrewRowView = {
  id: string;
  name: string;
  inviteCode: string;
  plan: string;
  status: CrewSubscriptionStatus;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  memberCount: number;
  ownerName: string;
  totalKm: number;
  joinedSeason: boolean;
};

type SeasonView = {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  startsAt: string;
  endsAt: string;
  startsAtLocal: string;
  endsAtLocal: string;
  status: string;
  phase: SeasonPhase;
  allowedTypes: string[];
  minDistanceKm: number;
  dailyMaxKm: number;
  weekendBonusMultiplier: number;
  isActive: boolean;
  current: boolean;
};

type Props = {
  crewRows: CrewRowView[];
  seasons: SeasonView[];
  events: { id: string; crewName: string; eventType: string; plan: string | null; note: string | null; createdAt: string }[];
  summary: {
    totalCrews: number;
    joinedCrews: number;
    trialing: number;
    active: number;
    canceled: number;
    mrr: number;
    currentSeasonName: string | null;
  };
};

const STATUSES: CrewSubscriptionStatus[] = ["trialing", "active", "canceled", "past_due"];

export function AdminConsole({ crewRows, seasons, events, summary }: Props) {
  const router = useRouter();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // 시즌 폼
  const current = seasons.find((s) => s.current) ?? seasons[0] ?? null;
  const [editId, setEditId] = useState<string>(current?.id ?? "");
  const [name, setName] = useState(current?.name ?? "");
  const [startsAtLocal, setStartsAtLocal] = useState(current?.startsAtLocal ?? "2027-01-01T00:00");
  const [endsAtLocal, setEndsAtLocal] = useState(current?.endsAtLocal ?? "2027-01-31T23:59");
  const [allowedTypes, setAllowedTypes] = useState<string[]>(
    current?.allowedTypes ?? [...ACTIVITY_CATEGORIES],
  );
  const [minDistance, setMinDistance] = useState(String(current?.minDistanceKm ?? 1));
  const [dailyMax, setDailyMax] = useState(String(current?.dailyMaxKm ?? 20));
  const [weekendBonus, setWeekendBonus] = useState(String(current?.weekendBonusMultiplier ?? 1.2));
  const [isActive, setIsActive] = useState(current?.isActive ?? true);

  const selectedSeason = seasons.find((s) => s.id === editId) ?? null;

  function loadSeason(s: SeasonView) {
    setEditId(s.id);
    setName(s.name);
    setStartsAtLocal(s.startsAtLocal);
    setEndsAtLocal(s.endsAtLocal);
    setAllowedTypes(s.allowedTypes);
    setMinDistance(String(s.minDistanceKm));
    setDailyMax(String(s.dailyMaxKm));
    setWeekendBonus(String(s.weekendBonusMultiplier));
    setIsActive(s.isActive);
    setMessage(null);
  }

  function resetSeasonForm() {
    setEditId("");
    setName("");
    setStartsAtLocal("2027-01-01T00:00");
    setEndsAtLocal("2027-01-31T23:59");
    setAllowedTypes([...ACTIVITY_CATEGORIES]);
    setMinDistance("1");
    setDailyMax("20");
    setWeekendBonus("1.2");
    setIsActive(true);
    setMessage(null);
  }

  async function post(url: string, body: Record<string, unknown>, key: string) {
    setBusyKey(key);
    setMessage(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "요청을 처리하지 못했습니다.");
      }
      return data;
    } finally {
      setBusyKey(null);
    }
  }

  async function saveSeason() {
    try {
      await post(
        "/api/admin/seasons",
        {
          action: editId ? "update" : "create",
          id: editId || undefined,
          name,
          startsAt: startsAtLocal,
          endsAt: endsAtLocal,
          allowedTypes,
          minDistanceKm: Number(minDistance),
          dailyMaxKm: Number(dailyMax),
          weekendBonusMultiplier: Number(weekendBonus),
          isActive,
        },
        "season-save",
      );
      setMessage({ type: "ok", text: editId ? "시즌을 수정했습니다." : "새 시즌을 만들었습니다." });
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "오류가 발생했습니다." });
    }
  }

  async function changeSeasonStatus(action: "start" | "end") {
    if (!editId) return;
    if (
      action === "end" &&
      !window.confirm(
        "지금 종료하면 이 시각으로 시즌 결과가 확정되고, 이후 기록은 집계되지 않습니다. 지금 종료할까요?",
      )
    ) {
      return;
    }
    try {
      await post("/api/admin/seasons", { action, id: editId }, `season-${action}`);
      setMessage({
        type: "ok",
        text: action === "start" ? "시즌을 지금 바로 시작했습니다. 지금부터 기록이 집계됩니다." : "시즌을 지금 종료하고 결과를 확정했습니다.",
      });
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "오류가 발생했습니다." });
    }
  }

  async function changeCrewStatus(crewId: string, status: string) {
    try {
      await post("/api/admin/crews", { crewId, subscriptionStatus: status }, `crew-${crewId}`);
      setMessage({ type: "ok", text: "크루 구독 상태를 바꿨습니다." });
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "오류가 발생했습니다." });
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <span className="chip text-ember-300">PLATFORM ADMIN</span>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white">크루허브 플랫폼 관리</h1>
        <p className="mt-1 text-[12px] text-slate-400">
          크루·구독 현황을 보고, 시즌과 기본 룰을 관리합니다. (원장님 전용)
        </p>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-[13px] font-semibold ${
            message.type === "ok"
              ? "border-emerald-400/40 bg-emerald-500/12 text-emerald-200"
              : "border-red-400/40 bg-red-500/12 text-red-200"
          }`}
        >
          {message.text}
        </div>
      )}

      {/* 요약 */}
      <section className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <div className="panel p-4">
          <div className="text-[10px] font-bold text-slate-400">전체 크루</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{summary.totalCrews}</div>
        </div>
        <div className="panel p-4">
          <div className="text-[10px] font-bold text-slate-400">이번 시즌 참전</div>
          <div className="mt-1 text-2xl font-extrabold text-gold-300">{summary.joinedCrews}</div>
        </div>
        <div className="panel p-4">
          <div className="text-[10px] font-bold text-slate-400">구독 중</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-300">{summary.active}</div>
        </div>
        <div className="panel p-4">
          <div className="text-[10px] font-bold text-slate-400">무료 체험</div>
          <div className="mt-1 text-2xl font-extrabold text-ember-300">{summary.trialing}</div>
        </div>
        <div className="panel p-4">
          <div className="text-[10px] font-bold text-slate-400">예상 월 구독 매출</div>
          <div className="mt-1 text-2xl font-extrabold text-white">{formatKrw(summary.mrr)}</div>
        </div>
      </section>

      {/* 크루·구독 현황 */}
      <section className="panel p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold text-white">크루 &amp; 구독 현황</h2>
          <span className="text-[11px] text-slate-400">
            {summary.currentSeasonName ? `${summary.currentSeasonName} 기준` : "진행 중인 시즌 없음"}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-[12px]">
            <thead className="text-[11px] text-slate-400">
              <tr className="border-b border-white/10">
                <th className="py-2 pr-3 font-bold">크루</th>
                <th className="py-2 pr-3 font-bold">크루장</th>
                <th className="py-2 pr-3 font-bold">멤버</th>
                <th className="py-2 pr-3 font-bold">플랜</th>
                <th className="py-2 pr-3 font-bold">구독 상태</th>
                <th className="py-2 pr-3 font-bold">체험 / 기간</th>
                <th className="py-2 pr-3 font-bold">해지 예약</th>
                <th className="py-2 pr-3 text-right font-bold">이번 시즌</th>
              </tr>
            </thead>
            <tbody>
              {crewRows.map((c) => (
                <tr key={c.id} className="border-b border-white/5">
                  <td className="py-2.5 pr-3">
                    <span className="font-bold text-white">{c.name}</span>
                    <span className="ml-1.5 font-mono text-[10px] text-slate-500">{c.inviteCode}</span>
                    {c.joinedSeason && (
                      <span className="ml-1.5 rounded-full bg-gold-400/15 px-1.5 py-0.5 text-[10px] font-bold text-gold-300">
                        참전
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">{c.ownerName}</td>
                  <td className="py-2.5 pr-3 text-slate-300">{c.memberCount}명</td>
                  <td className="py-2.5 pr-3 text-slate-300">
                    {getPlan(c.plan).name}
                    <span className="ml-1 text-[10px] text-slate-500">
                      {formatKrw(getPlan(c.plan).priceKrw)}
                    </span>
                  </td>
                  <td className="py-2.5 pr-3">
                    <select
                      aria-label={`${c.name} 구독 상태`}
                      className="field !w-28 !px-2 !py-1.5 !text-[12px]"
                      value={c.status}
                      disabled={busyKey === `crew-${c.id}`}
                      onChange={(e) => changeCrewStatus(c.id, e.target.value)}
                    >
                      {STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {SUBSCRIPTION_STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-400">
                    {c.trialEndsAt
                      ? `체험 ${formatKoreanDate(c.trialEndsAt.slice(0, 10))}까지`
                      : c.currentPeriodEnd
                        ? formatKoreanDate(c.currentPeriodEnd.slice(0, 10))
                        : "-"}
                  </td>
                  <td className="py-2.5 pr-3">
                    {c.cancelAtPeriodEnd ? (
                      <span className="text-red-300">예약됨</span>
                    ) : (
                      <span className="text-slate-500">-</span>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-mono font-bold text-gold-300">
                    {formatKm(c.totalKm)}km
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap gap-2 text-[11px] text-slate-500">
          {CREW_PLANS.map((p) => (
            <span key={p.id} className="chip text-slate-400">
              {p.name} 월 {formatKrw(p.priceKrw)} ·{" "}
              {p.memberLimit === null ? "무제한" : `${p.memberLimit}명`}
            </span>
          ))}
        </div>
      </section>

      {/* 시즌 관리 */}
      <section className="panel p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold text-white">시즌 &amp; 기본 룰 관리</h2>
          <button type="button" className="btn-ghost !px-3 !py-1.5 !text-[12px]" onClick={resetSeasonForm}>
            + 새 시즌 만들기
          </button>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {seasons.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => loadSeason(s)}
              className={`rounded-xl border px-3 py-2 text-left text-[12px] ${
                editId === s.id
                  ? "border-ember-500/60 bg-ember-500/10"
                  : "border-white/10 bg-white/3 hover:border-white/25"
              }`}
            >
              <span className="block font-extrabold text-white">{s.name}</span>
              <span className="mt-0.5 block text-[11px] text-slate-400">
                {formatKstDateTime(s.startsAt)} ~ {formatKstDateTime(s.endsAt)} ·{" "}
                <span
                  className={
                    s.phase === "active"
                      ? "font-bold text-emerald-300"
                      : s.phase === "scheduled"
                        ? "font-bold text-amber-300"
                        : "font-bold text-slate-300"
                  }
                >
                  {SEASON_PHASE_LABEL[s.phase]}
                </span>
                {s.current ? " · 현재" : ""}
              </span>
            </button>
          ))}
        </div>

        <div className="space-y-3 rounded-xl border border-white/10 bg-white/3 p-4">
          <div className="text-[12px] font-extrabold text-ember-300">
            {editId ? "시즌 수정" : "새 시즌 만들기"}
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-3">
              <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="season-name">
                시즌 이름
              </label>
              <input
                id="season-name"
                className="field"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예) 2027 크루허브 · 1월 시즌"
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="season-starts-at">
                시작 일시 (한국 시간)
              </label>
              <input
                id="season-starts-at"
                type="datetime-local"
                step={60}
                className="field"
                value={startsAtLocal}
                onChange={(e) => setStartsAtLocal(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="season-ends-at">
                종료 일시 (한국 시간)
              </label>
              <input
                id="season-ends-at"
                type="datetime-local"
                step={60}
                className="field"
                value={endsAtLocal}
                onChange={(e) => setEndsAtLocal(e.target.value)}
              />
            </div>
            <div className="flex items-end">
              <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-slate-300">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-orange-500"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                시즌 사용 (끄면 종료 처리)
              </label>
            </div>
          </div>

          {/* 예약 현황 · 수동 시작/종료 */}
          {editId && selectedSeason && (
            <div className="rounded-xl border border-ember-500/25 bg-ember-500/8 p-3.5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="text-[12px] leading-relaxed text-slate-300">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                        selectedSeason.phase === "active"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : selectedSeason.phase === "scheduled"
                            ? "bg-amber-500/20 text-amber-300"
                            : "bg-white/10 text-slate-300"
                      }`}
                    >
                      {SEASON_PHASE_LABEL[selectedSeason.phase]}
                    </span>
                    <span>
                      <b className="text-white">{formatKstDateTime(selectedSeason.startsAt)}</b> ~{" "}
                      <b className="text-white">{formatKstDateTime(selectedSeason.endsAt)}</b>
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px] text-slate-400">
                    {selectedSeason.phase === "scheduled" && (
                      <SeasonCountdown
                        targetIso={selectedSeason.startsAt}
                        prefix="시작까지"
                        className="font-bold text-amber-200"
                        doneLabel="시작 시각 도래!"
                      />
                    )}
                    {selectedSeason.phase === "active" && (
                      <SeasonCountdown
                        targetIso={selectedSeason.endsAt}
                        prefix="종료까지"
                        className="font-bold text-emerald-200"
                        doneLabel="종료 시각 도래!"
                      />
                    )}
                    <span>
                      {selectedSeason.phase === "scheduled"
                        ? "아직 시작 전 — 기록이 집계되지 않습니다. 시작 시각이 되면 자동으로 열립니다."
                        : selectedSeason.phase === "active"
                          ? "진행 중 — 시작 시각부터의 기록만 랭킹에 집계됩니다."
                          : "종료 — 결과가 확정되어 포디움(명예의 전당)에 보관됩니다."}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  {selectedSeason.phase === "scheduled" && (
                    <button
                      type="button"
                      className="btn-primary !px-3.5 !py-2 !text-[12.5px]"
                      disabled={busyKey === "season-start"}
                      onClick={() => changeSeasonStatus("start")}
                    >
                      {busyKey === "season-start" ? "시작 중…" : "▶ 지금 바로 시작"}
                    </button>
                  )}
                  {selectedSeason.phase === "active" && (
                    <button
                      type="button"
                      className="btn-danger !px-3.5 !py-2 !text-[12.5px]"
                      disabled={busyKey === "season-end"}
                      onClick={() => changeSeasonStatus("end")}
                    >
                      {busyKey === "season-end" ? "종료 중…" : "■ 지금 종료"}
                    </button>
                  )}
                  {(selectedSeason.phase === "scheduled" || selectedSeason.phase === "active") && (
                    <Link
                      href="/board"
                      className="btn-ghost !px-3.5 !py-2 !text-[12.5px]"
                    >
                      대항전 보드 보기 →
                    </Link>
                  )}
                  {selectedSeason.phase === "ended" && (
                    <Link href="/hall" className="btn-ghost !px-3.5 !py-2 !text-[12.5px]">
                      🏆 명예의 전당 보기 →
                    </Link>
                  )}
                </div>
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-400" htmlFor="season-min">
                최소 거리 (km)
              </label>
              <input
                id="season-min"
                type="number"
                step="0.1"
                className="field"
                value={minDistance}
                onChange={(e) => setMinDistance(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-400" htmlFor="season-max">
                일일 최대 인정 (km)
              </label>
              <input
                id="season-max"
                type="number"
                step="0.5"
                className="field"
                value={dailyMax}
                onChange={(e) => setDailyMax(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-bold text-slate-400" htmlFor="season-bonus">
                주말 보너스 배율
              </label>
              <input
                id="season-bonus"
                type="number"
                step="0.05"
                className="field"
                value={weekendBonus}
                onChange={(e) => setWeekendBonus(e.target.value)}
              />
            </div>
          </div>

          <div>
            <span className="mb-1 block text-[11px] font-bold text-slate-400">기본 인정 종목</span>
            <div className="flex flex-wrap gap-2">
              {ACTIVITY_CATEGORIES.map((c) => {
                const checked = allowedTypes.includes(c);
                return (
                  <label
                    key={c}
                    className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] font-semibold ${
                      checked
                        ? "border-ember-500/60 bg-ember-500/12 text-white"
                        : "border-white/12 bg-white/3 text-slate-400"
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="h-3.5 w-3.5 accent-orange-500"
                      checked={checked}
                      onChange={(e) =>
                        setAllowedTypes((prev) =>
                          e.target.checked ? [...new Set([...prev, c])] : prev.filter((x) => x !== c),
                        )
                      }
                    />
                    {CATEGORY_LABELS[c]}
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            {editId && (
              <button
                type="button"
                className="btn-ghost !text-[12px]"
                onClick={() => loadSeason(selectedSeason ?? current ?? seasons[0])}
                disabled={!current && !selectedSeason}
              >
                되돌리기
              </button>
            )}
            <button type="button" className="btn-primary" disabled={busyKey === "season-save"} onClick={saveSeason}>
              {busyKey === "season-save" ? "저장 중…" : editId ? "시즌 수정 저장" : "새 시즌 만들기"}
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-slate-500">
            · 예약: 시작 일시와 종료 일시를 저장하면 그 시각에 맞춰 자동으로 시작·종료됩니다. (한국 시간 기준)
            <br />
            · 수동: 시즌을 선택한 뒤 [지금 바로 시작]을 누르면 그 시각부터 집계가 열리고, [지금 종료]를 누르면 그
            시각으로 결과가 확정됩니다. 시작 전·종료 후에는 가민 웹훅·직접 입력 모두 랭킹에 합산되지 않습니다.
          </p>
        </div>
      </section>

      {/* 최근 구독 이벤트 */}
      <section className="panel p-5">
        <h2 className="mb-2 text-[15px] font-extrabold text-white">최근 구독 변동</h2>
        {events.length === 0 ? (
          <p className="text-[12px] text-slate-400">기록이 없습니다.</p>
        ) : (
          <ul className="space-y-1.5 text-[12px] text-slate-300">
            {events.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-x-2">
                <span className="font-bold text-white">{e.crewName}</span>
                <span className="text-slate-400">
                  {SUBSCRIPTION_EVENT_LABEL[e.eventType] ?? e.eventType}
                </span>
                {e.note && <span className="text-slate-500">— {e.note}</span>}
                <span className="ml-auto text-[11px] text-slate-500">
                  {formatKstDateTime(e.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
