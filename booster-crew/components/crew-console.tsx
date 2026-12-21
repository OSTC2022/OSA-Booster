"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { CopyButton } from "@/components/copy-button";
import {
  CARD_BORDER_STYLES,
  CARD_FONT_STYLES,
  CREW_REGIONS,
  cardBorderClass,
  cardFontClass,
  canUseCardStyles,
  normalizeBorderStyle,
  normalizeFontStyle,
} from "@/lib/card-styles";
import { formatKm, formatPhone } from "@/lib/format";
import { formatKstDateTime, formatKoreanDate, isoToKstDateKey } from "@/lib/kst";
import {
  CREW_PLANS,
  PLAN_TRIAL_DAYS,
  SUBSCRIPTION_EVENT_LABEL,
  SUBSCRIPTION_STATUS_LABEL,
  formatKrw,
  getPlan,
} from "@/lib/plans";
import { ACTIVITY_CATEGORIES, CATEGORY_LABELS } from "@/lib/rules";
import type { CrewPlan, CrewSubscriptionStatus } from "@/lib/types";

type Props = {
  crew: {
    id: string;
    name: string;
    tagline: string;
    color: string;
    inviteCode: string;
    region: string;
    description: string;
    regularRunInfo: string;
    cardBorderStyle: string;
    cardFontStyle: string;
    plan: CrewPlan;
    status: CrewSubscriptionStatus;
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    trialDaysLeft: number | null;
  };
  siteUrl: string;
  teams: { id: string; name: string; color: string; memberCount: number; totalKm: number }[];
  members: {
    id: string;
    name: string;
    phone: string;
    teamId: string | null;
    crewRole: string;
    joinedAt: string;
    garminConnected: boolean;
    totalKm: number;
    runCount: number;
  }[];
  season: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    phase: "scheduled" | "active" | "ended";
    startsAt: string | null;
    endsAt: string | null;
    defaults: {
      allowedTypes: string[];
      minDistanceKm: number;
      dailyMaxKm: number;
      weekendBonusMultiplier: number;
    };
  } | null;
  entry: {
    teamTargetKm: number;
    allowedTypes: string[] | null;
    minDistanceKm: number | null;
    dailyMaxKm: number | null;
    weekendBonusMultiplier: number | null;
  } | null;
  events: { id: string; eventType: string; plan: string | null; note: string | null; createdAt: string }[];
  teamTotalById: Record<string, number>;
  justCreated?: boolean;
};

const TEAM_COLORS = ["#ff6a2a", "#3b82f6", "#22c55e", "#a855f7", "#ec4899", "#06b6d4"];

export function CrewConsole({ crew, siteUrl, teams, members, season, entry, events, justCreated = false }: Props) {
  const router = useRouter();
  const plan = getPlan(crew.plan);
  const inviteLink = `${siteUrl}/login?code=${crew.inviteCode}`;

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // 크루 정보
  const [name, setName] = useState(crew.name);
  const [tagline, setTagline] = useState(crew.tagline);
  const [color, setColor] = useState(crew.color);
  const [region, setRegion] = useState(crew.region || "기타");
  const [description, setDescription] = useState(crew.description ?? "");
  const [regularRunInfo, setRegularRunInfo] = useState(crew.regularRunInfo ?? "");
  const [cardBorder, setCardBorder] = useState(normalizeBorderStyle(crew.cardBorderStyle));
  const [cardFont, setCardFont] = useState(normalizeFontStyle(crew.cardFontStyle));
  const subscribedForStyle = canUseCardStyles(crew.status);

  // 시즌 룰
  const [useDefaults, setUseDefaults] = useState(
    entry ? entry.minDistanceKm === null && entry.dailyMaxKm === null : true,
  );
  const [targetKm, setTargetKm] = useState(String(entry?.teamTargetKm ?? 200));
  const [allowedTypes, setAllowedTypes] = useState<string[]>(
    entry?.allowedTypes ?? season?.defaults.allowedTypes ?? [...ACTIVITY_CATEGORIES],
  );
  const [minDistance, setMinDistance] = useState(
    String(entry?.minDistanceKm ?? season?.defaults.minDistanceKm ?? 1),
  );
  const [dailyMax, setDailyMax] = useState(
    String(entry?.dailyMaxKm ?? season?.defaults.dailyMaxKm ?? 20),
  );
  const [weekendBonus, setWeekendBonus] = useState(
    String(entry?.weekendBonusMultiplier ?? season?.defaults.weekendBonusMultiplier ?? 1.2),
  );

  // 팀 추가
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamColor, setNewTeamColor] = useState(TEAM_COLORS[1]);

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

  async function run(key: string, url: string, body: Record<string, unknown>, okText: string) {
    try {
      await post(url, body, key);
      setMessage({ type: "ok", text: okText });
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "오류가 발생했습니다." });
    }
  }

  const trialDaysLeft = crew.trialDaysLeft;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span
              className="rounded-full px-2.5 py-1"
              style={{ background: `${crew.color}22`, color: crew.color }}
            >
              {crew.name}
            </span>
            <span className="rounded-full bg-white/8 px-2.5 py-1 text-slate-300">
              {plan.name} · {SUBSCRIPTION_STATUS_LABEL[crew.status]}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-white">크루 관리</h1>
          <p className="mt-1 text-[12px] text-slate-400">
            크루 정보 · 월 구독 · 시즌 참전과 크루 룰 · 팀과 크루원을 관리합니다.
          </p>
        </div>
        <a href={`/crews/${crew.id}`} className="btn-ghost !text-[12px]">
          공개 크루 페이지 보기 →
        </a>
      </div>

      {justCreated && (
        <section className="panel relative overflow-hidden border-ember-500/40 p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-ember-500/20 blur-3xl" />
          <div className="relative">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-emerald-300">개설 완료</span>
              <span className="rounded-full bg-white/8 px-2.5 py-1 text-slate-300">
                {plan.name} · {PLAN_TRIAL_DAYS}일 무료 체험 시작
              </span>
            </div>
            <h2 className="mt-3 text-xl font-extrabold text-white sm:text-2xl">
              🎉 크루가 개설되었습니다! 고유 크루 코드가 발급됐어요
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-300">
              아래 크루 코드를 크루원에게 공유하세요. 크루원이 크루 코드를 입력하고 이름·전화번호만 넣으면{" "}
              <b className="text-white">{crew.name}</b> 크루방으로 바로 들어옵니다.
            </p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="flex items-center gap-3 rounded-xl border border-ember-500/40 bg-ember-500/10 px-4 py-3">
                <div>
                  <div className="text-[10px] font-bold text-ember-300">내 크루 코드</div>
                  <div className="font-mono text-3xl font-extrabold tracking-[0.22em] text-white">
                    {crew.inviteCode}
                  </div>
                </div>
                <CopyButton
                  value={crew.inviteCode}
                  label="코드 복사"
                  className="btn-primary !px-3.5 !py-2 !text-[12.5px]"
                />
              </div>
              <div className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/4 px-4 py-3">
                <div className="text-[10px] font-bold text-slate-400">크루 입장 링크</div>
                <div className="truncate text-[12px] text-slate-200">{inviteLink}</div>
                <div className="mt-1.5 flex flex-wrap gap-2">
                  <CopyButton value={inviteLink} label="링크 복사" />
                  <Link href={`/crews/${crew.id}/room`} className="btn-ghost !px-3 !py-1.5 !text-[12px]">
                    우리 크루방 입장 →
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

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

      {/* 크루 코드 & 크루 정보 */}
      <section className="panel p-5">
        <h2 className="text-[15px] font-extrabold text-white">🔑 크루 코드 &amp; 크루 정보</h2>
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3 rounded-xl border border-ember-500/35 bg-ember-500/10 px-4 py-3">
            <div>
              <div className="text-[10px] font-bold text-ember-300">크루 코드</div>
              <div className="font-mono text-2xl font-extrabold tracking-[0.2em] text-white">
                {crew.inviteCode}
              </div>
            </div>
            <CopyButton value={crew.inviteCode} label="코드 복사" />
          </div>
          <div className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/4 px-4 py-3">
            <div className="text-[10px] font-bold text-slate-400">크루 입장 링크</div>
            <div className="truncate text-[12px] text-slate-200">{inviteLink}</div>
            <div className="mt-1.5">
              <CopyButton value={inviteLink} label="링크 복사" />
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
          <div>
            <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="crew-edit-name">
              크루 이름
            </label>
            <input
              id="crew-edit-name"
              className="field"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="crew-edit-tagline">
              한 줄 소개
            </label>
            <input
              id="crew-edit-tagline"
              className="field"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="crew-edit-color">
              대표 색상
            </label>
            <input
              id="crew-edit-color"
              type="color"
              className="h-10 w-14 cursor-pointer rounded-lg border border-white/15 bg-transparent"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
          </div>
          <button
            type="button"
            className="btn-primary"
            disabled={busyKey === "settings"}
            onClick={() =>
              run(
                "settings",
                "/api/crew/settings",
                { name, tagline, color, region, description, regularRunInfo },
                "크루 정보를 저장했습니다.",
              )
            }
          >
            {busyKey === "settings" ? "저장 중…" : "정보 저장"}
          </button>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-[160px_1fr]">
          <div>
            <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="crew-edit-region">
              활동 지역
            </label>
            <select
              id="crew-edit-region"
              className="field"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
            >
              {CREW_REGIONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="crew-edit-run">
              정기런 안내
            </label>
            <input
              id="crew-edit-run"
              className="field"
              placeholder="예) 매주 토요일 07:00 · 오산 호수공원"
              value={regularRunInfo}
              onChange={(e) => setRegularRunInfo(e.target.value)}
              maxLength={120}
            />
          </div>
        </div>
        <div className="mt-3">
          <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="crew-edit-desc">
            크루 소개
          </label>
          <textarea
            id="crew-edit-desc"
            rows={3}
            className="field resize-y"
            placeholder="어떤 크루인지, 어떤 러닝을 함께하는지 자유롭게 소개해 주세요."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={500}
          />
          <div className="mt-1 text-right text-[10.5px] text-slate-500">{description.length}/500</div>
        </div>
      </section>

      {/* 구독 전용 — 크루 소개 카드 꾸미기 */}
      <section className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold text-white">🎨 크루 소개 카드 꾸미기</h2>
          <span
            className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${
              subscribedForStyle
                ? "bg-emerald-500/15 text-emerald-300"
                : "bg-white/8 text-slate-400"
            }`}
          >
            {subscribedForStyle ? "구독 전용 기능 · 사용 가능" : "🔒 구독 전용 · 잠금"}
          </span>
        </div>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
          광장의 크루 탐색 카드와 크루 소개 카드에 적용됩니다.{" "}
          {subscribedForStyle
            ? "테두리와 글씨체를 골라 우리 크루만의 분위기를 만들어 보세요."
            : "무료 체험 또는 구독 중인 크루만 적용할 수 있어요. 미리 골라 두고 구독 후 저장할 수 있습니다."}
        </p>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div>
            <div className="mb-1.5 text-[10.5px] font-bold tracking-wide text-slate-500">미리보기</div>
            <div className={`crew-card ${cardBorderClass(cardBorder)} p-4`}>
              <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-400">
                <span>📍 {region}</span>
                <span className="text-ember-200">⚡ 활성 점수</span>
              </div>
              <div className={`mt-2 truncate text-[18px] font-extrabold text-white ${cardFontClass(cardFont)}`}>
                {name || crew.name}
              </div>
              <div className="mt-0.5 truncate text-[12px] text-slate-400">{tagline || "한 줄 소개"}</div>
              <div className="mt-3 border-t border-white/8 pt-2.5 text-[11px] text-slate-400">
                크루원 {members.length}명 · 정기런 {regularRunInfo || "미등록"}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="mb-1.5 text-[11.5px] font-bold text-slate-300">테두리 테마</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CARD_BORDER_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    disabled={!subscribedForStyle}
                    onClick={() => setCardBorder(st.id)}
                    className={`rounded-xl border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                      cardBorder === st.id
                        ? "border-ember-500/70 bg-ember-500/12"
                        : "border-white/10 bg-white/3 hover:border-white/25"
                    }`}
                  >
                    <span className="block text-[12px] font-extrabold text-white">{st.label}</span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-slate-400">{st.desc}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1.5 text-[11.5px] font-bold text-slate-300">글씨체 스타일</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CARD_FONT_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    disabled={!subscribedForStyle}
                    onClick={() => setCardFont(st.id)}
                    className={`rounded-xl border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                      cardFont === st.id
                        ? "border-ember-500/70 bg-ember-500/12"
                        : "border-white/10 bg-white/3 hover:border-white/25"
                    }`}
                  >
                    <span className={`block truncate text-[13px] font-extrabold text-white ${cardFontClass(st.id)}`}>
                      {st.sample}
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-slate-400">
                      {st.label} · {st.desc}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              {!subscribedForStyle && (
                <span className="text-[11px] font-semibold text-amber-300">🔒 구독 후 적용 가능</span>
              )}
              <button
                type="button"
                className="btn-primary !py-2 !text-[12.5px]"
                disabled={!subscribedForStyle || busyKey === "card-style"}
                onClick={() =>
                  run(
                    "card-style",
                    "/api/crew/settings",
                    { cardBorderStyle: cardBorder, cardFontStyle: cardFont },
                    "크루 소개 카드 스타일을 저장했습니다.",
                  )
                }
              >
                {busyKey === "card-style" ? "저장 중…" : "꾸미기 저장"}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 구독 관리 */}
      <section className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold text-white">💳 크루 월 구독</h2>
          <span className="chip text-slate-300">
            {plan.name} · 월 {formatKrw(plan.priceKrw)} ·{" "}
            {plan.memberLimit === null ? "크루원 무제한" : `크루원 ${plan.memberLimit}명까지`}
          </span>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <div className="panel-soft p-3.5">
            <div className="text-[10px] font-bold text-slate-400">구독 상태</div>
            <div className="mt-1 text-[17px] font-extrabold text-white">
              {SUBSCRIPTION_STATUS_LABEL[crew.status]}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {crew.status === "trialing" && trialDaysLeft !== null
                ? `무료 체험 ${Math.max(0, trialDaysLeft)}일 남음 (${formatKoreanDate(crew.trialEndsAt?.slice(0, 10))}까지)`
                : crew.currentPeriodEnd
                  ? `이용 기간 ${formatKoreanDate(crew.currentPeriodEnd.slice(0, 10))}까지`
                  : "이용 기간 정보 없음"}
            </div>
          </div>
          <div className="panel-soft p-3.5">
            <div className="text-[10px] font-bold text-slate-400">해지 예약</div>
            <div className="mt-1 text-[17px] font-extrabold text-white">
              {crew.cancelAtPeriodEnd ? "해지 예약됨" : "해당 없음"}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-400">
              {crew.cancelAtPeriodEnd
                ? "현재 이용 기간이 끝나면 구독이 종료됩니다."
                : "기간 만료 후 자동 갱신됩니다."}
            </div>
          </div>
          <div className="panel-soft p-3.5">
            <div className="text-[10px] font-bold text-slate-400">구독 관리</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {crew.status !== "active" ? (
                <button
                  type="button"
                  className="btn-primary !px-3 !py-1.5 !text-[12px]"
                  disabled={busyKey === "sub-start"}
                  onClick={() =>
                    run(
                      "sub-start",
                      "/api/crew/subscription",
                      { action: "start" },
                      "구독을 시작했습니다. (PG 결제 연동 전이라 상태 기준으로 처리됩니다)",
                    )
                  }
                >
                  구독 시작
                </button>
              ) : null}
              {crew.cancelAtPeriodEnd ? (
                <button
                  type="button"
                  className="btn-ghost !px-3 !py-1.5 !text-[12px]"
                  disabled={busyKey === "sub-revoke"}
                  onClick={() =>
                    run(
                      "sub-revoke",
                      "/api/crew/subscription",
                      { action: "cancel_revoke" },
                      "해지 예약을 철회했습니다.",
                    )
                  }
                >
                  해지 철회
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-danger !px-3 !py-1.5 !text-[12px]"
                  disabled={busyKey === "sub-cancel" || crew.status === "canceled"}
                  onClick={() =>
                    run(
                      "sub-cancel",
                      "/api/crew/subscription",
                      { action: "cancel_schedule" },
                      "기간 만료 후 해지로 예약했습니다.",
                    )
                  }
                >
                  해지 예약
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          {CREW_PLANS.map((p) => {
            const current = p.id === crew.plan;
            return (
              <div
                key={p.id}
                className={`rounded-xl border p-4 ${
                  current ? "border-ember-500/60 bg-ember-500/10" : "border-white/10 bg-white/3"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[14px] font-extrabold text-white">{p.name}</span>
                  {current && (
                    <span className="rounded-full bg-ember-500 px-2 py-0.5 text-[10px] font-extrabold text-night-950">
                      현재 플랜
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xl font-extrabold text-gold-300">
                  {formatKrw(p.priceKrw)}
                  <span className="text-[11px] font-semibold text-slate-400"> /월</span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400">
                  {p.memberLimit === null ? "크루원 무제한" : `크루원 ${p.memberLimit}명까지`}
                </div>
                <ul className="mt-2 space-y-1 text-[11px] text-slate-300">
                  {p.features.map((f) => (
                    <li key={f}>· {f}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  className={`mt-3 w-full ${current ? "btn-ghost" : "btn-primary"} !py-2 !text-[12px]`}
                  disabled={current || busyKey === `plan-${p.id}`}
                  onClick={() =>
                    run(
                      `plan-${p.id}`,
                      "/api/crew/subscription",
                      { action: "change_plan", plan: p.id },
                      `${p.name} 플랜으로 변경했습니다.`,
                    )
                  }
                >
                  {current ? "사용 중" : busyKey === `plan-${p.id}` ? "변경 중…" : "이 플랜으로 변경"}
                </button>
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
          ※ 온라인 카드 결제(PG) 연동은 2단계입니다. 지금은 요금제·구독 상태·해지 예약을 관리하며, 구독
          시작은 입금 확인 후 활성 처리합니다. (플랫폼 관리자가 크루·구독 현황을 확인합니다.)
        </p>

        {events.length > 0 && (
          <div className="mt-4">
            <div className="mb-1.5 text-[11px] font-bold text-slate-400">최근 구독 기록</div>
            <ul className="space-y-1 text-[11px] text-slate-400">
              {events.slice(0, 6).map((e) => (
                <li key={e.id}>
                  · {formatKstDateTime(e.createdAt)} —{" "}
                  {SUBSCRIPTION_EVENT_LABEL[e.eventType] ?? e.eventType}
                  {e.note ? ` (${e.note})` : ""}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* 시즌 참전 + 크루 룰 */}
      <section className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold text-white">🏁 시즌 참전 &amp; 크루 룰</h2>
          {season && (
            <span className="text-[11px] text-slate-400">
              {season.name} · {formatKoreanDate(season.startDate)} ~ {formatKoreanDate(season.endDate)} ·{" "}
              <span
                className={
                  season.phase === "active"
                    ? "font-bold text-emerald-300"
                    : season.phase === "scheduled"
                      ? "font-bold text-amber-300"
                      : "font-bold text-slate-300"
                }
              >
                {season.phase === "active" ? "진행 중" : season.phase === "scheduled" ? "시작 전" : "종료"}
              </span>
            </span>
          )}
        </div>

        {!season ? (
          <p className="mt-3 text-[13px] text-slate-400">진행 중인 시즌이 없습니다.</p>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span
                className={`rounded-full px-3 py-1 text-[12px] font-extrabold ${
                  entry ? "bg-emerald-500/15 text-emerald-300" : "bg-white/8 text-slate-300"
                }`}
              >
                {season.phase === "ended"
                  ? entry
                    ? "지난 시즌 참전 (종료)"
                    : "지난 시즌 미참전 (종료)"
                  : season.phase === "scheduled"
                    ? entry
                      ? "참전 접수 완료 · 시작 전"
                      : "참전 신청 가능 · 시작 전"
                    : entry
                      ? "이번 시즌 참전 중"
                      : "이번 시즌 미참전"}
              </span>
              {season.phase === "ended" ? (
                <Link href="/hall" className="btn-ghost !px-3 !py-1.5 !text-[12px]">
                  🏆 명예의 전당에서 결과 보기 →
                </Link>
              ) : entry ? (
                <button
                  type="button"
                  className="btn-danger !px-3 !py-1.5 !text-[12px]"
                  disabled={busyKey === "season-leave"}
                  onClick={() =>
                    run(
                      "season-leave",
                      "/api/crew/season",
                      { joined: false },
                      "시즌 참전을 취소했습니다.",
                    )
                  }
                >
                  참전 취소
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary !px-3 !py-1.5 !text-[12px]"
                  disabled={busyKey === "season-join"}
                  onClick={() =>
                    run(
                      "season-join",
                      "/api/crew/season",
                      { joined: true, teamTargetKm: Number(targetKm) || 200 },
                      "이번 시즌에 참전했습니다!",
                    )
                  }
                >
                  시즌 참전하기
                </button>
              )}
            </div>

            <div className="mt-4 space-y-3 rounded-xl border border-white/10 bg-white/3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-extrabold text-white">크루 전용 룰 (시즌 기본 룰 덮어쓰기)</span>
                <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-slate-300">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-orange-500"
                    checked={useDefaults}
                    onChange={(e) => setUseDefaults(e.target.checked)}
                  />
                  시즌 기본 룰 사용 (끄면 크루 전용 룰)
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400" htmlFor="target-km">
                    팀 목표 거리 (km)
                  </label>
                  <input
                    id="target-km"
                    type="number"
                    min="0"
                    step="10"
                    className="field"
                    value={targetKm}
                    onChange={(e) => setTargetKm(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400" htmlFor="min-dist">
                    최소 거리 (km)
                  </label>
                  <input
                    id="min-dist"
                    type="number"
                    step="0.1"
                    min="0"
                    className="field"
                    disabled={useDefaults}
                    placeholder={`기본 ${season.defaults.minDistanceKm}`}
                    value={useDefaults ? "" : minDistance}
                    onChange={(e) => setMinDistance(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400" htmlFor="daily-max">
                    일일 최대 인정 (km)
                  </label>
                  <input
                    id="daily-max"
                    type="number"
                    step="0.5"
                    min="1"
                    className="field"
                    disabled={useDefaults}
                    placeholder={`기본 ${season.defaults.dailyMaxKm}`}
                    value={useDefaults ? "" : dailyMax}
                    onChange={(e) => setDailyMax(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-400" htmlFor="weekend-bonus">
                    주말 보너스 배율
                  </label>
                  <input
                    id="weekend-bonus"
                    type="number"
                    step="0.05"
                    min="1"
                    max="3"
                    className="field"
                    disabled={useDefaults}
                    placeholder={`기본 ${season.defaults.weekendBonusMultiplier}`}
                    value={useDefaults ? "" : weekendBonus}
                    onChange={(e) => setWeekendBonus(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <span className="mb-1 block text-[11px] font-bold text-slate-400">인정 종목</span>
                <div className="flex flex-wrap gap-2">
                  {ACTIVITY_CATEGORIES.map((c) => {
                    const checked = useDefaults
                      ? season.defaults.allowedTypes.includes(c)
                      : allowedTypes.includes(c);
                    return (
                      <label
                        key={c}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] font-semibold ${
                          checked
                            ? "border-ember-500/60 bg-ember-500/12 text-white"
                            : "border-white/12 bg-white/3 text-slate-400"
                        } ${useDefaults ? "opacity-70" : ""}`}
                      >
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 accent-orange-500"
                          disabled={useDefaults}
                          checked={checked}
                          onChange={(e) => {
                            setAllowedTypes((prev) =>
                              e.target.checked ? [...new Set([...prev, c])] : prev.filter((x) => x !== c),
                            );
                          }}
                        />
                        {CATEGORY_LABELS[c]}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  className="btn-primary !py-2 !text-[12px]"
                  disabled={busyKey === "season-save" || season.phase === "ended"}
                  onClick={() =>
                    run(
                      "season-save",
                      "/api/crew/season",
                      {
                        joined: true,
                        teamTargetKm: Number(targetKm) || 200,
                        allowedTypes: useDefaults ? null : allowedTypes,
                        minDistanceKm: useDefaults ? null : Number(minDistance),
                        dailyMaxKm: useDefaults ? null : Number(dailyMax),
                        weekendBonusMultiplier: useDefaults ? null : Number(weekendBonus),
                      },
                      "시즌 참전·크루 룰을 저장했습니다.",
                    )
                  }
                >
                  {busyKey === "season-save" ? "저장 중…" : "참전 & 룰 저장"}
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* 팀 & 크루원 */}
      <section className="panel p-5">
        <h2 className="text-[15px] font-extrabold text-white">⚔️ 팀 &amp; 크루원</h2>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {teams.map((t) => (
            <div key={t.id} className="panel-soft p-3.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[14px] font-extrabold text-white">
                  <span className="h-3 w-3 rounded-full" style={{ background: t.color }} />
                  {t.name}
                </span>
                <span className="text-[11px] text-slate-400">{t.memberCount}명</span>
              </div>
              <div className="mt-1 text-xl font-extrabold" style={{ color: t.color }}>
                {formatKm(t.totalKm)}
                <span className="ml-1 text-[11px] font-bold text-slate-400">km</span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-[12px] font-bold text-slate-300" htmlFor="new-team-name">
              새 팀 이름 (예: A팀)
            </label>
            <input
              id="new-team-name"
              className="field"
              value={newTeamName}
              onChange={(e) => setNewTeamName(e.target.value)}
              placeholder="팀 이름"
            />
          </div>
          <div>
            <span className="mb-1 block text-[12px] font-bold text-slate-300">색상</span>
            <div className="flex gap-1.5">
              {TEAM_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`팀 색상 ${c}`}
                  onClick={() => setNewTeamColor(c)}
                  className={`h-8 w-8 rounded-full ring-2 ring-offset-2 ring-offset-night-900 ${
                    newTeamColor === c ? "ring-white" : "ring-transparent"
                  }`}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
          <button
            type="button"
            className="btn-primary"
            disabled={busyKey === "team-add" || !newTeamName.trim()}
            onClick={async () => {
              try {
                await post(
                  "/api/crew/teams",
                  { name: newTeamName.trim(), color: newTeamColor },
                  "team-add",
                );
                setNewTeamName("");
                setMessage({ type: "ok", text: "팀을 만들었습니다." });
                router.refresh();
              } catch (err) {
                setMessage({
                  type: "err",
                  text: err instanceof Error ? err.message : "오류가 발생했습니다.",
                });
              }
            }}
          >
            {busyKey === "team-add" ? "추가 중…" : "팀 추가"}
          </button>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-[12px]">
            <thead className="text-[11px] text-slate-400">
              <tr className="border-b border-white/10">
                <th className="py-2 pr-3 font-bold">크루원</th>
                <th className="py-2 pr-3 font-bold">연락처</th>
                <th className="py-2 pr-3 font-bold">팀</th>
                <th className="py-2 pr-3 font-bold">가민</th>
                <th className="py-2 pr-3 text-right font-bold">이번 시즌</th>
                <th className="py-2 font-bold">가입</th>
              </tr>
            </thead>
            <tbody>
              {members.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    아직 크루원이 없습니다. 크루 코드를 공유해 보세요.
                  </td>
                </tr>
              ) : (
                members.map((m) => (
                  <tr key={m.id} className="border-b border-white/5">
                    <td className="py-2.5 pr-3">
                      <span className="font-bold text-white">{m.name}</span>
                      {m.crewRole !== "member" && (
                        <span className="ml-1.5 rounded-full bg-ember-500/15 px-1.5 py-0.5 text-[10px] font-bold text-ember-300">
                          크루장
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">
                      {formatPhone(m.phone)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <select
                        aria-label={`${m.name} 팀 배정`}
                        className="field !w-28 !px-2 !py-1.5 !text-[12px]"
                        value={m.teamId ?? ""}
                        onChange={async (e) => {
                          try {
                            await post(
                              "/api/crew/members",
                              { memberId: m.id, teamId: e.target.value || null },
                              `member-${m.id}`,
                            );
                            setMessage({ type: "ok", text: `${m.name} 팀을 바꿨습니다.` });
                            router.refresh();
                          } catch (err) {
                            setMessage({
                              type: "err",
                              text: err instanceof Error ? err.message : "오류가 발생했습니다.",
                            });
                          }
                        }}
                      >
                        <option value="">미배정</option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 pr-3">
                      {m.garminConnected ? (
                        <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                          ⌚ 연동됨
                        </span>
                      ) : (
                        <span className="text-slate-500">-</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono font-bold text-gold-300">
                      {formatKm(m.totalKm)}km
                      <span className="ml-1 text-[10px] font-normal text-slate-500">{m.runCount}회</span>
                    </td>
                    <td className="py-2.5 text-slate-400">
                      {formatKoreanDate(isoToKstDateKey(m.joinedAt))}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
