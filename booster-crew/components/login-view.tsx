"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { PhoneInput } from "@/components/phone-input";
import { CrewHubMark } from "@/components/crewhub-logo";
import { PASSWORD_MIN, USERNAME_MIN } from "@/lib/account";
import { CREW_REGIONS } from "@/lib/card-styles";
import { CREW_PLANS, PLAN_TRIAL_DAYS, formatKrw } from "@/lib/plans";

const COLOR_OPTIONS = ["#2563eb", "#0ea5e9", "#22c55e", "#a855f7", "#ec4899", "#f59e0b"];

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
  initialTab = "login",
  initialMode = "join",
  initialPlan = "basic",
}: {
  initialCode: string;
  nextPath: string;
  initialTab?: "login" | "signup";
  initialMode?: "join" | "create";
  initialPlan?: string;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"login" | "signup">(initialTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // ── 로그인 탭 ──────────────────────────────────────────────
  const [loginUsername, setLoginUsername] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [remember, setRemember] = useState(true);
  const [legacyOpen, setLegacyOpen] = useState(false);
  const [legacyName, setLegacyName] = useState("");
  const [legacyPhone, setLegacyPhone] = useState("");

  // ── 회원가입 탭 ────────────────────────────────────────────
  const [mode, setMode] = useState<"join" | "create">(initialMode);
  const [signupUsername, setSignupUsername] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupPassword2, setSignupPassword2] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [rememberSignup] = useState(true);

  const [inviteCode, setInviteCode] = useState(initialCode);
  const [lookup, setLookup] = useState<LookupCrew | null>(null);
  const [lookupBusy, setLookupBusy] = useState(false);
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
    setLookupBusy(true);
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
      setLookupBusy(false);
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
        // 코드 확인 실패는 가입 자체를 막지 않는다
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [initialCode]);

  function goAfterAuth(data: Record<string, unknown>) {
    const fallback = typeof data.redirect === "string" ? data.redirect : "/home";
    const target = nextPath && nextPath.startsWith("/") ? nextPath : fallback;
    router.push(target);
    router.refresh();
  }

  async function onLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!loginUsername.trim() || !loginPassword) {
      setError("아이디와 비밀번호를 입력해 주세요.");
      return;
    }
    setBusy(true);
    try {
      const data = await postJson("/api/auth/login", {
        username: loginUsername,
        password: loginPassword,
        remember,
      });
      goAfterAuth(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "로그인하지 못했습니다.");
      setBusy(false);
    }
  }

  async function onLegacyLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const data = await postJson("/api/auth/session", {
        name: legacyName,
        phone: legacyPhone,
        remember: true,
      });
      if (data.needsOnboarding === true) {
        setError("등록된 기존 회원 정보가 없습니다. [회원가입] 탭에서 새로 가입해 주세요.");
        setBusy(false);
        return;
      }
      goAfterAuth(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "입장하지 못했습니다.");
      setBusy(false);
    }
  }

  async function onSignup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const uname = signupUsername.trim().toLowerCase();
    if (uname.length < USERNAME_MIN) {
      setError("아이디는 4자 이상 입력해 주세요. (이메일 주소도 아이디로 쓸 수 있어요)");
      return;
    }
    if (signupPassword.length < PASSWORD_MIN) {
      setError(`비밀번호는 ${PASSWORD_MIN}자 이상 입력해 주세요.`);
      return;
    }
    if (signupPassword !== signupPassword2) {
      setError("비밀번호와 비밀번호 확인이 서로 달라요.");
      return;
    }
    if (mode === "join" && normalizeCode(inviteCode).length < 4) {
      setError("크루 코드를 입력해 주세요.");
      return;
    }
    if (mode === "create" && crewName.trim().length < 2) {
      setError("크루 이름을 2자 이상 입력해 주세요.");
      return;
    }
    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        username: uname,
        password: signupPassword,
        name,
        phone,
        remember: rememberSignup,
        mode,
      };
      if (mode === "join") {
        payload.inviteCode = normalizeCode(inviteCode);
        payload.teamId = teamId || null;
      } else {
        payload.crewName = crewName;
        payload.tagline = tagline;
        payload.region = region;
        payload.color = color;
        payload.plan = plan;
        payload.inviteCode = crewCode ? normalizeCode(crewCode) : "";
      }
      const data = await postJson("/api/auth/signup", payload);
      goAfterAuth(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "회원가입하지 못했습니다.");
      setBusy(false);
    }
  }

  const tabClass = (active: boolean) =>
    `flex-1 rounded-lg py-2.5 text-[13.5px] font-extrabold transition-colors ${
      active ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-sky-50"
    }`;

  return (
    <div className="panel relative overflow-hidden p-5 sm:p-7">
      <div className="pointer-events-none absolute -right-20 -top-24 h-56 w-56 rounded-full bg-sky-100 blur-3xl" />
      <div className="relative flex flex-col items-center text-center">
        <CrewHubMark className="h-12 w-12" />
        <div className="mt-1.5 text-[10px] font-bold tracking-[0.22em] text-blue-500">CREWHUB</div>
        <h1 className="mt-1.5 text-xl font-extrabold text-slate-900 sm:text-2xl">
          {tab === "login" ? "크루허브 로그인" : "크루허브 회원가입"}
        </h1>
        <p className="mt-1 text-[13px] text-slate-500">
          {tab === "login"
            ? "아이디와 비밀번호로 내 크루 허브에 들어가세요."
            : "계정을 만들고 크루에 합류하거나 새 크루를 개설하세요."}
        </p>
      </div>

      <div className="relative mt-5 grid grid-cols-2 gap-1 rounded-xl bg-sky-100/70 p-1" role="tablist">
        <button
          type="button"
          id="tab-login"
          role="tab"
          aria-selected={tab === "login"}
          onClick={() => {
            setTab("login");
            setError(null);
          }}
          className={tabClass(tab === "login")}
        >
          로그인
        </button>
        <button
          type="button"
          id="tab-signup"
          role="tab"
          aria-selected={tab === "signup"}
          onClick={() => {
            setTab("signup");
            setError(null);
          }}
          className={tabClass(tab === "signup")}
        >
          회원가입
        </button>
      </div>

      {error && (
        <div className="relative mt-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] text-red-600">
          {error}
        </div>
      )}

      {tab === "login" ? (
        <div className="relative mt-5 space-y-4">
          {initialCode && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-[12px] text-slate-700">
              크루 코드 <b className="font-mono text-slate-900">{initialCode}</b>
              {lookup ? ` · ${lookup.crew.name}` : ""} 초대 링크로 들어왔어요. 계정이 없으면 [회원가입] 탭에서 코드가 미리
              채워진 채로 가입할 수 있습니다.
            </div>
          )}
          <form id="login-form" onSubmit={onLogin} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="login-username">
                아이디 (또는 이메일)
              </label>
              <input
                id="login-username"
                className="field"
                placeholder="아이디 또는 이메일"
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
              />
            </div>
            <div>
              <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="login-password">
                비밀번호
              </label>
              <input
                id="login-password"
                type="password"
                className="field"
                placeholder="비밀번호"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-[12.5px] font-semibold text-slate-600">
              <input
                id="login-remember"
                type="checkbox"
                className="h-4 w-4 accent-blue-600"
                checked={remember}
                onChange={(e) => setRemember(e.target.checked)}
              />
              로그인 상태 유지 <span className="font-normal text-slate-400">(60일)</span>
            </label>
            <button id="login-submit" type="submit" className="btn-primary w-full" disabled={busy}>
              {busy ? "로그인 중…" : "로그인"}
            </button>
          </form>

          <div className="rounded-xl border border-sky-100 bg-sky-50/70 px-3.5 py-3">
            <button
              type="button"
              id="legacy-toggle"
              onClick={() => {
                setLegacyOpen((v) => !v);
                setError(null);
              }}
              className="flex w-full items-center justify-between text-left text-[12.5px] font-bold text-slate-700"
            >
              기존 회원은 이름·연락처로 입장
              <span className="text-slate-400">{legacyOpen ? "▲" : "▼"}</span>
            </button>
            {legacyOpen && (
              <form id="legacy-form" onSubmit={onLegacyLogin} className="mt-3 space-y-3">
                <p className="text-[11.5px] leading-relaxed text-slate-500">
                  예전에 이름·연락처로 가입한 회원용입니다. 들어온 뒤 <b className="text-slate-700">내 기록</b>에서
                  아이디·비밀번호를 등록하면 다음부터 아이디로 로그인할 수 있어요.
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="legacy-name">
                      이름
                    </label>
                    <input
                      id="legacy-name"
                      className="field"
                      placeholder="예) 홍길동"
                      value={legacyName}
                      onChange={(e) => setLegacyName(e.target.value)}
                      autoComplete="name"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="legacy-phone">
                      연락처
                    </label>
                    <PhoneInput
                      id="legacy-phone"
                      className="field"
                      placeholder="010-1234-5678"
                      value={legacyPhone}
                      onValueChange={setLegacyPhone}
                      required
                    />
                  </div>
                </div>
                <button id="legacy-submit" type="submit" className="btn-ghost w-full !py-2.5 !text-[13px]" disabled={busy}>
                  {busy ? "확인 중…" : "기존 회원으로 입장"}
                </button>
              </form>
            )}
          </div>

          <p className="text-center text-[12px] text-slate-500">
            아직 계정이 없나요?{" "}
            <button
              type="button"
              className="font-bold text-blue-600 hover:underline"
              onClick={() => {
                setTab("signup");
                setError(null);
              }}
            >
              회원가입 →
            </button>
          </p>
        </div>
      ) : (
        <div className="relative mt-5">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-sky-100/70 p-1">
            <button
              type="button"
              id="signup-mode-join"
              onClick={() => {
                setMode("join");
                setError(null);
              }}
              className={tabClass(mode === "join")}
            >
              크루 코드로 합류
            </button>
            <button
              type="button"
              id="signup-mode-create"
              onClick={() => {
                setMode("create");
                setError(null);
              }}
              className={tabClass(mode === "create")}
            >
              새 크루 개설
            </button>
          </div>

          <form id="signup-form" onSubmit={onSignup} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="signup-username">
                  아이디 <span className="font-normal text-slate-400">(이메일 가능)</span>
                </label>
                <input
                  id="signup-username"
                  className="field"
                  placeholder="영문·숫자 4자 이상"
                  value={signupUsername}
                  onChange={(e) => setSignupUsername(e.target.value)}
                  autoComplete="username"
                  autoCapitalize="none"
                  spellCheck={false}
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="signup-name">
                  이름
                </label>
                <input
                  id="signup-name"
                  className="field"
                  placeholder="예) 홍길동"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="signup-password">
                  비밀번호
                </label>
                <input
                  id="signup-password"
                  type="password"
                  className="field"
                  placeholder={`${PASSWORD_MIN}자 이상`}
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  autoComplete="new-password"
                  required
                />
              </div>
              <div>
                <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="signup-password2">
                  비밀번호 확인
                </label>
                <input
                  id="signup-password2"
                  type="password"
                  className="field"
                  placeholder="다시 입력"
                  value={signupPassword2}
                  onChange={(e) => setSignupPassword2(e.target.value)}
                  autoComplete="new-password"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="signup-phone">
                  연락처
                </label>
                <PhoneInput
                  id="signup-phone"
                  className="field"
                  placeholder="010-1234-5678"
                  value={phone}
                  onValueChange={setPhone}
                  required
                />
                <p className="mt-1 text-[11px] text-slate-400">숫자만 입력해도 010-0000-0000 형식으로 자동 변환됩니다.</p>
              </div>
            </div>

            {mode === "join" ? (
              <div className="space-y-3 rounded-2xl border border-sky-100 bg-sky-50/60 p-3.5">
                <div>
                  <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="signup-invite-code">
                    크루 코드
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="signup-invite-code"
                      className="field font-mono uppercase tracking-[0.14em]"
                      placeholder="예) RUNCREW"
                      value={inviteCode}
                      onChange={(e) => {
                        setInviteCode(normalizeCode(e.target.value));
                        setLookup(null);
                      }}
                      autoCapitalize="characters"
                      autoComplete="off"
                    />
                    <button
                      type="button"
                      id="signup-lookup-btn"
                      className="btn-ghost shrink-0"
                      onClick={() => lookupCode(inviteCode)}
                      disabled={lookupBusy || !inviteCode.trim()}
                    >
                      {lookupBusy ? "확인 중…" : "크루 확인"}
                    </button>
                  </div>
                </div>

                {lookup && (
                  <div className="rounded-xl border border-sky-100 bg-white p-3">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ background: lookup.crew.color }} />
                      <span className="text-[13.5px] font-extrabold text-slate-900">{lookup.crew.name}</span>
                      {lookup.crew.tagline && (
                        <span className="min-w-0 truncate text-[11.5px] text-slate-500">· {lookup.crew.tagline}</span>
                      )}
                    </div>
                    {lookup.teams.length > 0 && (
                      <div className="mt-2.5">
                        <label className="mb-1 block text-[11.5px] font-bold text-slate-600" htmlFor="signup-team">
                          팀 선택 (나중에 크루장이 바꿀 수 있어요)
                        </label>
                        <select
                          id="signup-team"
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
              </div>
            ) : (
              <div className="space-y-3 rounded-2xl border border-sky-100 bg-sky-50/60 p-3.5">
                <div className="grid gap-3 sm:grid-cols-[1fr_130px]">
                  <div>
                    <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="signup-crew-name">
                      크루 이름
                    </label>
                    <input
                      id="signup-crew-name"
                      className="field"
                      placeholder="예) 새벽 러닝클럽"
                      value={crewName}
                      onChange={(e) => setCrewName(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="signup-crew-region">
                      활동 지역
                    </label>
                    <select
                      id="signup-crew-region"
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
                  <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="signup-crew-tagline">
                    한 줄 소개 (선택)
                  </label>
                  <input
                    id="signup-crew-tagline"
                    className="field"
                    placeholder="예) 매주 토요일 호수공원 러닝"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
                  <div>
                    <label className="mb-1.5 block text-[12px] font-bold text-slate-700" htmlFor="signup-crew-code">
                      크루 코드 (선택)
                    </label>
                    <input
                      id="signup-crew-code"
                      className="field font-mono uppercase tracking-[0.14em]"
                      placeholder="비워 두면 자동 발급"
                      value={crewCode}
                      onChange={(e) => setCrewCode(normalizeCode(e.target.value))}
                      maxLength={8}
                      autoCapitalize="characters"
                      autoComplete="off"
                    />
                  </div>
                  <div>
                    <span className="mb-1.5 block text-[12px] font-bold text-slate-700">대표 색상</span>
                    <div className="flex h-[42px] items-center gap-1.5">
                      {COLOR_OPTIONS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`색상 ${c}`}
                          onClick={() => setColor(c)}
                          className={`h-7 w-7 rounded-full ring-2 ring-offset-2 ring-offset-white ${
                            color === c ? "ring-blue-500" : "ring-transparent"
                          }`}
                          style={{ background: c }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
                <div>
                  <span className="mb-1.5 block text-[12px] font-bold text-slate-700">
                    월 요금제 — {PLAN_TRIAL_DAYS}일 무료 체험으로 시작
                  </span>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {CREW_PLANS.map((p) => (
                      <button
                        key={p.id}
                        id={`signup-plan-${p.id}`}
                        type="button"
                        onClick={() => setPlan(p.id)}
                        className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${
                          plan === p.id
                            ? "border-blue-500 bg-white ring-1 ring-blue-200"
                            : "border-sky-100 bg-white/70 hover:border-sky-300"
                        }`}
                      >
                        <span className="block text-[12.5px] font-extrabold text-slate-900">{p.name}</span>
                        <span className="mt-0.5 block text-[10.5px] font-semibold text-slate-500">
                          {p.memberLimit === null ? "인원 무제한" : `${p.memberLimit}명`}
                        </span>
                        <span className="mt-1 block text-[12px] font-extrabold text-blue-600">
                          월 {formatKrw(p.priceKrw)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <button id="signup-submit" type="submit" className="btn-primary w-full" disabled={busy}>
              {busy
                ? "가입 중…"
                : mode === "join"
                  ? lookup
                    ? `${lookup.crew.name}에 합류하고 시작하기`
                    : "회원가입하고 크루에 합류하기"
                  : "회원가입하고 새 크루 개설하기"}
            </button>
            <p className="text-center text-[11px] leading-relaxed text-slate-500">
              가입하면 바로 <b className="text-slate-700">크루허브 메인 홈</b>으로 이동합니다. 비밀번호는 암호화해
              안전하게 저장됩니다.
            </p>
          </form>

          <p className="mt-4 text-center text-[12px] text-slate-500">
            이미 계정이 있나요?{" "}
            <button
              type="button"
              className="font-bold text-blue-600 hover:underline"
              onClick={() => {
                setTab("login");
                setError(null);
              }}
            >
              로그인 →
            </button>
          </p>
        </div>
      )}
    </div>
  );
}
