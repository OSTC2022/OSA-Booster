"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { CrewHubMark } from "@/components/crewhub-logo";
import { CREW_REGIONS } from "@/lib/card-styles";
import { CREW_PLANS, PLAN_TRIAL_DAYS, formatKrw } from "@/lib/plans";

const COLOR_OPTIONS = ["#2563eb", "#3b82f6", "#22c55e", "#a855f7", "#ec4899", "#06b6d4"];

type LookupCrew = {
  crew: { id: string; name: string; tagline: string | null; color: string };
  teams: { id: string; name: string; color: string }[];
};

function normalizeCode(value: string): string {
  return value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}

export function LoginView({
  initialCode,
  nextPath,
  initialTab = "join",
  initialPlan = "basic",
}: {
  initialCode: string;
  nextPath: string;
  initialTab?: "join" | "create";
  initialPlan?: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState<"identify" | "onboard">("identify");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [tab, setTab] = useState<"join" | "create">(initialTab);
  const [inviteCode, setInviteCode] = useState(initialCode);
  const [lookup, setLookup] = useState<LookupCrew | null>(null);
  const [teamId, setTeamId] = useState("");

  const [crewName, setCrewName] = useState("");
  const [tagline, setTagline] = useState("");
  const [region, setRegion] = useState<string>("서울");
  const [color, setColor] = useState(COLOR_OPTIONS[0]);
  const [plan, setPlan] = useState(initialPlan);
  const [crewCode, setCrewCode] = useState("");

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

  const lookupCode = useCallback(async (raw: string) => {
    const code = normalizeCode(raw);
    if (!code) {
      setError("크루 코드를 입력해 주세요.");
      return null;
    }
    setError(null);
    setLookup(null);
    setBusy(true);
    try {
      const res = await fetch(`/api/crews/lookup?code=${encodeURIComponent(code)}`);
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "크루 코드를 확인해 주세요.");
      }
      const result = {
        crew: data.crew as LookupCrew["crew"],
        teams: data.teams as LookupCrew["teams"],
      };
      setLookup(result);
      setInviteCode(code);
      return result;
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
      return null;
    } finally {
      setBusy(false);
    }
  }, []);

  // 크루 코드 링크(/login?code=XXXX)로 들어오면 크루 정보를 미리 확인해 둔다
  useEffect(() => {
    if (!initialCode) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/crews/lookup?code=${encodeURIComponent(initialCode)}`);
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        if (cancelled || !res.ok || data.ok !== true) return;
        setLookup({
          crew: data.crew as LookupCrew["crew"],
          teams: data.teams as LookupCrew["teams"],
        });
        setInviteCode(initialCode);
      } catch {
        // 코드 확인 실패는 로그인 자체를 막지 않는다
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialCode]);

  async function onIdentify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const data = await postJson("/api/auth/session", { name, phone });
      if (data.needsOnboarding === true) {
        setStep("onboard");
        if (lookup && lookup.crew) setTab("join");
        return;
      }
      const target = nextPath && nextPath.startsWith("/") ? nextPath : String(data.redirect || "/board");
      router.push(target);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function onLookup() {
    await lookupCode(inviteCode);
  }

  async function onJoin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const data = await postJson("/api/auth/join", {
        name,
        phone,
        inviteCode: normalizeCode(inviteCode),
        teamId: teamId || null,
      });
      router.push(typeof data.redirect === "string" ? data.redirect : "/board");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
      setBusy(false);
    }
  }

  async function onCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const data = await postJson("/api/auth/create-crew", {
        name,
        phone,
        crewName,
        tagline,
        region,
        color,
        plan,
        inviteCode: crewCode ? normalizeCode(crewCode) : "",
      });
      router.push(typeof data.redirect === "string" ? data.redirect : "/crew?created=1");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
      setBusy(false);
    }
  }

  return (
    <div className="panel relative overflow-hidden p-5 sm:p-7">
      <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-sky-100 blur-3xl" />
      <div className="relative flex flex-col items-center text-center">
        <CrewHubMark className="h-14 w-14" />
        <div className="mt-1 text-[10px] font-bold tracking-[0.22em] text-blue-500">CREWHUB</div>
        <h1 className="mt-2 text-xl font-extrabold text-slate-900 sm:text-2xl">크루허브에 입장하세요</h1>
        <p className="mt-1 text-[13px] text-slate-500">
          크루 코드로 합류하거나 새 크루를 개설해 시작합니다.
        </p>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-600">
          {error}
        </div>
      )}

      {step === "identify" ? (
        <form onSubmit={onIdentify} className="relative mt-6 space-y-4">
          {initialCode && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-[12px] text-slate-700">
              {lookup ? (
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: lookup.crew.color }} />
                  <span className="min-w-0 truncate">
                    크루 코드 <b className="font-mono text-slate-900">{initialCode}</b> ·{" "}
                    <b className="text-slate-900">{lookup.crew.name}</b>
                  </span>
                </span>
              ) : (
                <span>
                  크루 코드 <b className="font-mono text-slate-900">{initialCode}</b>로 입장합니다.
                </span>
              )}
            </div>
          )}
          <div>
            <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="login-name">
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
            <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="login-phone">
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
            {busy ? "확인 중…" : lookup ? `${lookup.crew.name} 입장하기` : "계속하기"}
          </button>
          <p className="text-center text-[11px] leading-relaxed text-slate-500">
            이미 크루에 가입한 크루원이면 소속 크루방으로 바로 이동합니다.
            <br />
            처음이면 이어서 <b className="text-slate-700">크루 코드로 입장</b> 또는{" "}
            <b className="text-slate-700">새 크루 개설</b>을 진행합니다.
          </p>
        </form>
      ) : (
        <div className="relative mt-6">
          <div className="mb-1 rounded-xl border border-sky-100 bg-sky-50 px-3.5 py-2.5 text-[12px] text-slate-700">
            <b className="text-slate-900">{name}</b> · {phone} — 처음 오셨네요! 아래에서 크루 코드로 입장하거나
            새 크루를 열어 주세요.
          </div>

          <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-sky-100/70 p-1">
            <button
              type="button"
              onClick={() => {
                setTab("join");
                setError(null);
              }}
              className={`rounded-lg py-2 text-[13px] font-bold transition-colors ${
                tab === "join" ? "bg-blue-600 text-white shadow-sm" : "text-slate-700 hover:bg-sky-50"
              }`}
            >
              크루 코드로 입장
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("create");
                setError(null);
              }}
              className={`rounded-lg py-2 text-[13px] font-bold transition-colors ${
                tab === "create" ? "bg-blue-600 text-white shadow-sm" : "text-slate-700 hover:bg-sky-50"
              }`}
            >
              새 크루 만들기
            </button>
          </div>

          {tab === "join" ? (
            <form onSubmit={onJoin} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="invite-code">
                  크루 코드
                </label>
                <div className="flex gap-2">
                  <input
                    id="invite-code"
                    className="field font-mono tracking-[0.14em] uppercase"
                    placeholder="예) RUNCREW"
                    value={inviteCode}
                    onChange={(e) => {
                      setInviteCode(normalizeCode(e.target.value));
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
                    <span className="text-[14px] font-extrabold text-slate-900">{lookup.crew.name}</span>
                  </div>
                  {lookup.crew.tagline && (
                    <p className="mt-1 text-[12px] text-slate-500">{lookup.crew.tagline}</p>
                  )}
                  {lookup.teams.length > 0 && (
                    <div className="mt-3">
                      <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="team-select">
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
                  <p className="mt-2.5 text-[11px] font-semibold text-emerald-700">
                    ✓ 입장하면 <b>{lookup.crew.name}</b> 크루방으로 바로 이동합니다.
                  </p>
                </div>
              )}

              <button
                type="submit"
                className="btn-primary w-full"
                disabled={busy || !lookup}
              >
                {busy ? "입장 중…" : lookup ? `${lookup.crew.name} 크루방으로 입장` : "크루 합류하기"}
              </button>
              {!lookup && (
                <p className="text-center text-[11px] text-slate-500">
                  크루 코드를 입력하고 [크루 확인]을 눌러야 입장할 수 있습니다.
                </p>
              )}
            </form>
          ) : (
            <form onSubmit={onCreate} className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="crew-name">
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
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_140px]">
                <div>
                  <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="crew-tagline">
                    한 줄 소개 (선택)
                  </label>
                  <input
                    id="crew-tagline"
                    className="field"
                    placeholder="예) 매주 토요일 호수공원 러닝"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="crew-region">
                    활동 지역
                  </label>
                  <select
                    id="crew-region"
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
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="crew-code">
                  크루 코드 (선택)
                </label>
                <input
                  id="crew-code"
                  className="field font-mono tracking-[0.14em] uppercase"
                  placeholder="비워 두면 자동 발급 (예: RUNCREW)"
                  value={crewCode}
                  onChange={(e) => setCrewCode(normalizeCode(e.target.value))}
                  maxLength={8}
                  autoCapitalize="characters"
                  autoComplete="off"
                />
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  크루원에게 공유할 입장 코드입니다. 영문 대문자·숫자 4~8자로 원하는 코드를 정하거나, 비워 두면
                  고유 코드가 자동으로 발급됩니다.
                </p>
              </div>
              <div>
                <span className="mb-1.5 block text-[12px] font-bold text-slate-700">대표 색상</span>
                <div className="flex flex-wrap gap-2">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`색상 ${c}`}
                      onClick={() => setColor(c)}
                      className={`h-8 w-8 rounded-full ring-2 ring-offset-2 ring-offset-white ${
                        color === c ? "ring-white" : "ring-transparent"
                      }`}
                      style={{ background: c }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-[12px] font-bold text-slate-700">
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
                          ? "border-blue-500 bg-blue-50 ring-1 ring-blue-200"
                          : "border-sky-100 bg-sky-50 hover:border-sky-300"
                      }`}
                    >
                      <span>
                        <span className="block text-[13px] font-extrabold text-slate-900">
                          {p.name}{" "}
                          <span className="text-[11px] font-semibold text-slate-500">
                            {p.memberLimit === null ? "크루원 무제한" : `크루원 ${p.memberLimit}명`}
                          </span>
                        </span>
                        <span className="mt-0.5 block text-[11px] text-slate-500">{p.tagline}</span>
                      </span>
                      <span className="text-[13px] font-extrabold text-blue-600">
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
                {PLAN_TRIAL_DAYS}일 무료 체험 후 선택한 요금제로 월 구독이 이어집니다. 크루를 개설하면 고유
                크루 코드가 발급되어 바로 크루원에게 공유할 수 있습니다.
              </p>
            </form>
          )}

          <button
            type="button"
            className="mt-4 w-full text-center text-[12px] text-slate-500 hover:text-blue-700"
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
