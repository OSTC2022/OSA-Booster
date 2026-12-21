"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { CREW_PLANS, PLAN_TRIAL_DAYS, formatKrw } from "@/lib/plans";

const COLOR_OPTIONS = ["#ff6a2a", "#3b82f6", "#22c55e", "#a855f7", "#ec4899", "#06b6d4"];

type LookupCrew = {
  crew: { id: string; name: string; tagline: string | null; color: string };
  teams: { id: string; name: string; color: string }[];
};

export function LoginView({
  initialCode,
  nextPath,
}: {
  initialCode: string;
  nextPath: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState<"identify" | "onboard">("identify");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<"join" | "create">("join");
  const [inviteCode, setInviteCode] = useState(initialCode);
  const [lookup, setLookup] = useState<LookupCrew | null>(null);
  const [teamId, setTeamId] = useState("");

  const [crewName, setCrewName] = useState("");
  const [tagline, setTagline] = useState("");
  const [color, setColor] = useState(COLOR_OPTIONS[0]);
  const [plan, setPlan] = useState("basic");

  async function postJson(url: string, body: Record<string, unknown>) {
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
  }

  async function onIdentify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const data = await postJson("/api/auth/session", { name, phone });
      if (data.needsOnboarding === true) {
        setStep("onboard");
        return;
      }
      const target = nextPath && nextPath.startsWith("/") ? nextPath : String(data.redirect || "/");
      router.push(target);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function onLookup() {
    setError(null);
    setLookup(null);
    setBusy(true);
    try {
      const code = inviteCode.trim().toUpperCase();
      const res = await fetch(`/api/crews/lookup?code=${encodeURIComponent(code)}`);
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "초대 코드를 확인해 주세요.");
      }
      setLookup({ crew: data.crew as LookupCrew["crew"], teams: data.teams as LookupCrew["teams"] });
      setInviteCode(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function onJoin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await postJson("/api/auth/join", { name, phone, inviteCode, teamId: teamId || null });
      router.push("/me");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await postJson("/api/auth/create-crew", { name, phone, crewName, tagline, color, plan });
      router.push("/crew");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="panel relative overflow-hidden p-5 sm:p-7">
      <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-ember-500/20 blur-3xl" />
      <div className="relative flex flex-col items-center text-center">
        <Image
          src="/brand/booster-logo.png"
          alt="BooSter Running Crew"
          width={176}
          height={83}
          className="h-16 w-auto"
          priority
        />
        <h1 className="mt-3 text-xl font-extrabold text-white sm:text-2xl">크루허브에 참여하세요</h1>
        <p className="mt-1 text-[13px] text-slate-400">
          이름과 전화번호만으로 간편하게 로그인·가입합니다.
        </p>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-400/35 bg-red-500/10 px-3.5 py-2.5 text-[13px] text-red-200">
          {error}
        </div>
      )}

      {step === "identify" ? (
        <form onSubmit={onIdentify} className="relative mt-6 space-y-4">
          <div>
            <label className="mb-1.5 block text-[12px] font-bold text-slate-300" htmlFor="login-name">
              이름
            </label>
            <input
              id="login-name"
              className="field"
              placeholder="예) 홍길동"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              required
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[12px] font-bold text-slate-300" htmlFor="login-phone">
              전화번호
            </label>
            <input
              id="login-phone"
              className="field"
              placeholder="010-1234-5678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              inputMode="tel"
              autoComplete="tel"
              required
            />
          </div>
          <button type="submit" className="btn-primary w-full" disabled={busy}>
            {busy ? "확인 중…" : "계속하기"}
          </button>
          <p className="text-center text-[11px] leading-relaxed text-slate-500">
            처음이면 이어서 <b className="text-slate-300">초대 코드로 크루 합류</b> 또는{" "}
            <b className="text-slate-300">새 크루 개설</b>을 진행합니다.
          </p>
        </form>
      ) : (
        <div className="relative mt-6">
          <div className="mb-1 rounded-xl border border-white/10 bg-white/4 px-3.5 py-2.5 text-[12px] text-slate-300">
            <b className="text-white">{name}</b> · {phone} — 처음 오셨네요! 아래에서 크루에 합류하거나
            새 크루를 열어 주세요.
          </div>

          <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-black/30 p-1">
            <button
              type="button"
              onClick={() => {
                setTab("join");
                setError(null);
              }}
              className={`rounded-lg py-2 text-[13px] font-bold transition-colors ${
                tab === "join" ? "bg-ember-500 text-night-950" : "text-slate-300 hover:bg-white/6"
              }`}
            >
              초대 코드로 합류
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("create");
                setError(null);
              }}
              className={`rounded-lg py-2 text-[13px] font-bold transition-colors ${
                tab === "create" ? "bg-ember-500 text-night-950" : "text-slate-300 hover:bg-white/6"
              }`}
            >
              새 크루 만들기
            </button>
          </div>

          {tab === "join" ? (
            <form onSubmit={onJoin} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-slate-300" htmlFor="invite-code">
                  초대 코드
                </label>
                <div className="flex gap-2">
                  <input
                    id="invite-code"
                    className="field uppercase"
                    placeholder="예) BOOSTER"
                    value={inviteCode}
                    onChange={(e) => {
                      setInviteCode(e.target.value.toUpperCase());
                      setLookup(null);
                    }}
                  />
                  <button
                    type="button"
                    className="btn-ghost shrink-0"
                    onClick={onLookup}
                    disabled={busy || !inviteCode.trim()}
                  >
                    크루 확인
                  </button>
                </div>
              </div>

              {lookup && (
                <div className="panel-soft p-3.5">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ background: lookup.crew.color }}
                    />
                    <span className="text-[14px] font-extrabold text-white">{lookup.crew.name}</span>
                  </div>
                  {lookup.crew.tagline && (
                    <p className="mt-1 text-[12px] text-slate-400">{lookup.crew.tagline}</p>
                  )}
                  {lookup.teams.length > 0 && (
                    <div className="mt-3">
                      <label className="mb-1.5 block text-[12px] font-bold text-slate-300" htmlFor="team-select">
                        팀 선택 (나중에 크루장이 바꿀 수 있어요)
                      </label>
                      <select
                        id="team-select"
                        className="field"
                        value={teamId}
                        onChange={(e) => setTeamId(e.target.value)}
                      >
                        <option value="">미배정</option>
                        {lookup.teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                className="btn-primary w-full"
                disabled={busy || !lookup}
              >
                {busy ? "합류 중…" : "크루 합류하기"}
              </button>
              {!lookup && (
                <p className="text-center text-[11px] text-slate-500">
                  초대 코드를 입력하고 [크루 확인]을 눌러야 합류할 수 있습니다.
                </p>
              )}
            </form>
          ) : (
            <form onSubmit={onCreate} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-slate-300" htmlFor="crew-name">
                  크루 이름
                </label>
                <input
                  id="crew-name"
                  className="field"
                  placeholder="예) 새벽 러닝클럽"
                  value={crewName}
                  onChange={(e) => setCrewName(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-slate-300" htmlFor="crew-tagline">
                  한 줄 소개 (선택)
                </label>
                <input
                  id="crew-tagline"
                  className="field"
                  placeholder="예) 매주 토요일 한강 러닝"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                />
              </div>
              <div>
                <span className="mb-1.5 block text-[12px] font-bold text-slate-300">대표 색상</span>
                <div className="flex flex-wrap gap-2">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`색상 ${c}`}
                      onClick={() => setColor(c)}
                      className={`h-8 w-8 rounded-full ring-2 ring-offset-2 ring-offset-night-900 ${
                        color === c ? "ring-white" : "ring-transparent"
                      }`}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-[12px] font-bold text-slate-300">
                  월 요금제 선택 — {PLAN_TRIAL_DAYS}일 무료 체험으로 시작
                </span>
                <div className="space-y-2">
                  {CREW_PLANS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setPlan(p.id)}
                      className={`flex w-full items-center justify-between rounded-xl border px-3.5 py-3 text-left transition-colors ${
                        plan === p.id
                          ? "border-ember-500 bg-ember-500/12"
                          : "border-white/10 bg-white/3 hover:border-white/25"
                      }`}
                    >
                      <span>
                        <span className="block text-[13px] font-extrabold text-white">
                          {p.name}{" "}
                          <span className="text-[11px] font-semibold text-slate-400">
                            {p.memberLimit === null ? "크루원 무제한" : `크루원 ${p.memberLimit}명`}
                          </span>
                        </span>
                        <span className="mt-0.5 block text-[11px] text-slate-400">{p.tagline}</span>
                      </span>
                      <span className="text-[13px] font-extrabold text-gold-300">
                        월 {formatKrw(p.priceKrw)}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <button type="submit" className="btn-primary w-full" disabled={busy}>
                {busy ? "개설 중…" : "크루 개설하고 시작하기"}
              </button>
              <p className="text-center text-[11px] leading-relaxed text-slate-500">
                {PLAN_TRIAL_DAYS}일 무료 체험 후 선택한 요금제로 월 구독이 이어집니다. 온라인 카드 결제(PG)는
                준비 중이며, 지금은 요금제 선택과 구독 상태 관리까지 제공합니다.
              </p>
            </form>
          )}

          <button
            type="button"
            className="mt-4 w-full text-center text-[12px] text-slate-400 hover:text-white"
            onClick={() => {
              setStep("identify");
              setError(null);
            }}
          >
            ← 이름·전화번호 다시 입력
          </button>
        </div>
      )}
    </div>
  );
}
