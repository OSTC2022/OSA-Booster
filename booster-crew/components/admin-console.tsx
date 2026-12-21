"use client";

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
import { ACTIVITY_CATEGORIES, CATEGORY_LABELS } from "@/lib/rules";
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
  const [startDate, setStartDate] = useState(current?.startDate ?? "2026-12-01");
  const [endDate, setEndDate] = useState(current?.endDate ?? "2026-12-31");
  const [allowedTypes, setAllowedTypes] = useState<string[]>(
    current?.allowedTypes ?? [...ACTIVITY_CATEGORIES],
  );
  const [minDistance, setMinDistance] = useState(String(current?.minDistanceKm ?? 1));
  const [dailyMax, setDailyMax] = useState(String(current?.dailyMaxKm ?? 20));
  const [weekendBonus, setWeekendBonus] = useState(String(current?.weekendBonusMultiplier ?? 1.2));
  const [isActive, setIsActive] = useState(current?.isActive ?? true);

  function loadSeason(s: SeasonView) {
    setEditId(s.id);
    setName(s.name);
    setStartDate(s.startDate);
    setEndDate(s.endDate);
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
    setStartDate("2027-01-01");
    setEndDate("2027-01-31");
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
          startDate,
          endDate,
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
                {s.startDate} ~ {s.endDate} · {s.isActive ? "활성" : "중지"}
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
              <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="season-start">
                시작일
              </label>
              <input
                id="season-start"
                type="date"
                className="field"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="season-end">
                종료일
              </label>
              <input
                id="season-end"
                type="date"
                className="field"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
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
                시즌 활성화
              </label>
            </div>
          </div>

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
                onClick={() => loadSeason(current ?? seasons[0])}
                disabled={!current}
              >
                되돌리기
              </button>
            )}
            <button type="button" className="btn-primary" disabled={busyKey === "season-save"} onClick={saveSeason}>
              {busyKey === "season-save" ? "저장 중…" : editId ? "시즌 수정 저장" : "새 시즌 만들기"}
            </button>
          </div>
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
