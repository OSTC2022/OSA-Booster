"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";

import { genderDigitLabel, isValidBirthDate6, isValidGenderDigit } from "@/lib/account";
import { CrewModal } from "@/components/crew-modal";
import { formatDuration, formatKm, formatKm2, formatPhone } from "@/lib/format";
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
  info: {
    birthDate6: string;
    genderDigit: string;
    address: string;
    email: string;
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
  account: { username: string; hasPassword: boolean };
  /** 무소속·승인 대기 회원 화면 — 기록/가민/수동입력 숨김 */
  crewless?: boolean;
  /** 나 말고 다른 정식 크루원 수 (크루장 탈퇴 안내) */
  otherMemberCount?: number;
};

export function MeView({
  today,
  member,
  info,
  crew,
  team,
  garmin,
  season,
  summary,
  records,
  banner,
  profile,
  account,
  crewless = false,
  otherMemberCount = 0,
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
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveBusy, setLeaveBusy] = useState(false);
  const [leaveErr, setLeaveErr] = useState<string | null>(null);

  async function confirmLeaveCrew() {
    setLeaveBusy(true);
    setLeaveErr(null);
    try {
      const res = await fetch("/api/crew/leave", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "크루를 나가지 못했습니다.");
      }
      setLeaveOpen(false);
      router.push("/home");
      router.refresh();
    } catch (err) {
      setLeaveErr(err instanceof Error ? err.message : "크루를 나가지 못했습니다.");
      setLeaveBusy(false);
    }
  }
  const [accUsername, setAccUsername] = useState(account.username);
  const [accPassword, setAccPassword] = useState("");
  const [accPassword2, setAccPassword2] = useState("");
  const [accCurrent, setAccCurrent] = useState("");
  const [accHasPassword, setAccHasPassword] = useState(account.hasPassword);
  const [accBusy, setAccBusy] = useState(false);
  const [accMsg, setAccMsg] = useState<string | null>(null);
  const [accErr, setAccErr] = useState<string | null>(null);
  // 내 기본 정보 (본인만 볼 수 있음) — 생년월일·성별·주소·이메일
  const [infoBirth6, setInfoBirth6] = useState(info.birthDate6);
  const [infoGender, setInfoGender] = useState(info.genderDigit);
  const [infoAddress, setInfoAddress] = useState(info.address);
  const [infoEmail, setInfoEmail] = useState(info.email);
  const [infoBusy, setInfoBusy] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [infoErr, setInfoErr] = useState<string | null>(null);
  const genderRef = useRef<HTMLInputElement>(null);

  async function onSaveInfo(e: React.FormEvent) {
    e.preventDefault();
    setInfoErr(null);
    setInfoMsg(null);
    if (!isValidBirthDate6(infoBirth6)) {
      setInfoErr("생년월일 앞 6자리(예: 861213)를 정확히 입력해 주세요.");
      return;
    }
    if (!isValidGenderDigit(infoGender)) {
      setInfoErr("생년월일 뒷자리 1자리(성별, 1~4)를 입력해 주세요.");
      return;
    }
    if (infoEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(infoEmail.trim())) {
      setInfoErr("이메일 형식을 확인해 주세요.");
      return;
    }
    setInfoBusy(true);
    try {
      const res = await fetch("/api/me/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          birthDate6: infoBirth6,
          genderDigit: infoGender,
          address: infoAddress,
          email: infoEmail,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "내 정보를 저장하지 못했습니다.");
      }
      setInfoMsg("내 정보를 저장했습니다.");
      router.refresh();
    } catch (err) {
      setInfoErr(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setInfoBusy(false);
    }
  }

  async function onSaveAccount(e: React.FormEvent) {
    e.preventDefault();
    setAccErr(null);
    setAccMsg(null);
    if (accPassword.length < 6) {
      setAccErr("비밀번호는 6자 이상 입력해 주세요.");
      return;
    }
    if (accPassword !== accPassword2) {
      setAccErr("비밀번호와 비밀번호 확인이 서로 달라요.");
      return;
    }
    setAccBusy(true);
    try {
      const res = await fetch("/api/auth/credentials", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: accUsername,
          password: accPassword,
          currentPassword: accCurrent,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "로그인 계정을 저장하지 못했습니다.");
      }
      setAccMsg(
        accHasPassword
          ? "로그인 계정을 변경했습니다."
          : "아이디·비밀번호를 등록했습니다. 이제 아이디로 로그인할 수 있어요.",
      );
      setAccHasPassword(true);
      setAccPassword("");
      setAccPassword2("");
      setAccCurrent("");
      router.refresh();
    } catch (err) {
      setAccErr(err instanceof Error ? err.message : "오류가 발생했습니다.");
    } finally {
      setAccBusy(false);
    }
  }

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

  return (
    <div className="space-y-5">
      {banner && (
        <div
          className={`rounded-xl border px-4 py-3 text-[13px] font-semibold ${
            banner.status === "connected"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : banner.status === "disconnected"
                ? "border-sky-200 bg-sky-50 text-slate-800"
                : "border-red-200 bg-red-50 text-red-600"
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
            </div>
            <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900">
              {member.name}
            </h1>
            <p className="mt-1 text-[12px] text-slate-500">
              {season ? season.name : "진행 중인 시즌 없음"}
            </p>
          </div>
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="panel-soft px-3 py-3 text-center">
              <div className="text-[10px] font-semibold text-slate-500">이번 시즌</div>
              <div className="mt-0.5 text-xl font-extrabold text-blue-600">
                {formatKm(summary.totalKm)}
              </div>
              <div className="text-[10px] text-slate-500">km</div>
            </div>
            <div className="panel-soft px-3 py-3 text-center">
              <div className="text-[10px] font-semibold text-slate-500">기록</div>
              <div className="mt-0.5 text-xl font-extrabold text-slate-900">{summary.runCount}</div>
              <div className="text-[10px] text-slate-500">회</div>
            </div>
            <div className="panel-soft px-3 py-3 text-center">
              <div className="text-[10px] font-semibold text-slate-500">크루 내 순위</div>
              <div className="mt-0.5 text-xl font-extrabold text-slate-900">
                {summary.rank ? `${summary.rank}위` : "-"}
              </div>
              <div className="text-[10px] text-slate-500">/{summary.memberCount}명</div>
            </div>
          </div>
        </div>
      </section>

      {/* 크루 나가기 — 확인 모달 */}
      {!crewless && (
        <section className="panel flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5" data-testid="leave-crew-section">
          <div>
            <h2 className="text-[14px] font-extrabold text-slate-900">🚪 크루 나가기</h2>
            <p className="mt-0.5 text-[12px] text-slate-500">
              크루를 나가면 무소속 회원이 되어 광장·홈에서 다른 크루를 찾아 가입 신청할 수 있어요.
            </p>
          </div>
          <button
            type="button"
            data-testid="leave-crew-btn"
            onClick={() => {
              setLeaveErr(null);
              setLeaveOpen(true);
            }}
            className="shrink-0 rounded-xl border border-rose-200 bg-white px-4 py-2 text-[12.5px] font-bold text-rose-600 transition hover:bg-rose-50"
          >
            크루 나가기
          </button>
        </section>
      )}

      <CrewModal
        open={leaveOpen}
        onOpenChange={(open) => {
          if (!leaveBusy) setLeaveOpen(open);
        }}
        maxWidthClass="max-w-md"
        title="🚪 정말 크루를 나가시겠어요?"
        description={`${crew.name}에서 나가면 크루방·훈련표·대회 일정을 볼 수 없게 됩니다.`}
      >
        <div className="space-y-3" data-testid="leave-crew-modal">
          {member.crewRole === "owner" ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] font-semibold text-amber-800">
              {otherMemberCount > 0
                ? "먼저 다른 크루원에게 크루장을 위임한 뒤 나갈 수 있습니다."
                : "혼자 남은 크루장입니다. 나가면 이 크루의 데이터가 정리됩니다."}
            </p>
          ) : null}
          {leaveErr ? (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] font-semibold text-rose-600" data-testid="leave-crew-error">
              {leaveErr}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              data-testid="leave-crew-cancel"
              disabled={leaveBusy}
              onClick={() => setLeaveOpen(false)}
              className="btn-ghost !py-2 !text-[12.5px]"
            >
              취소
            </button>
            <button
              type="button"
              data-testid="leave-crew-confirm"
              disabled={leaveBusy}
              onClick={() => void confirmLeaveCrew()}
              className="rounded-xl bg-rose-500 px-4 py-2 text-[12.5px] font-extrabold text-white transition hover:bg-rose-600 disabled:opacity-50"
            >
              {leaveBusy ? "나가는 중…" : "크루 나가기"}
            </button>
          </div>
        </div>
      </CrewModal>

      {/* 로그인 계정 — 레거시 회원도 여기서 아이디·비밀번호를 등록한다 */}
      <section id="account" className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold text-slate-900">🔐 로그인 계정</h2>
          {accHasPassword ? (
            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
              아이디 로그인 사용 중
            </span>
          ) : (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
              아이디·비밀번호 미등록
            </span>
          )}
        </div>
        <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500">
          {accHasPassword
            ? "아이디와 비밀번호를 바꾸려면 현재 비밀번호를 확인한 뒤 새 비밀번호를 입력해 주세요."
            : "아직 아이디·비밀번호가 등록되지 않았어요. 아이디와 비밀번호를 한 번 등록해 두면 다음부터 아이디로 간편하게 로그인할 수 있습니다."}
        </p>
        <form onSubmit={onSaveAccount} className="mt-3 space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="acc-username" className="mb-1 block text-[12px] font-bold text-slate-700">
                아이디 (이메일 가능)
              </label>
              <input
                id="acc-username"
                className="field"
                placeholder="영문·숫자 4자 이상"
                value={accUsername}
                onChange={(e) => setAccUsername(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                required
              />
            </div>
            <div>
              <label htmlFor="acc-password" className="mb-1 block text-[12px] font-bold text-slate-700">
                {accHasPassword ? "새 비밀번호" : "비밀번호"}
              </label>
              <input
                id="acc-password"
                type="password"
                className="field"
                placeholder="6자 이상"
                value={accPassword}
                onChange={(e) => setAccPassword(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
            <div>
              <label htmlFor="acc-password2" className="mb-1 block text-[12px] font-bold text-slate-700">
                비밀번호 확인
              </label>
              <input
                id="acc-password2"
                type="password"
                className="field"
                placeholder="다시 입력"
                value={accPassword2}
                onChange={(e) => setAccPassword2(e.target.value)}
                autoComplete="new-password"
                required
              />
            </div>
          </div>
          {accHasPassword && (
            <div className="sm:max-w-xs">
              <label htmlFor="acc-current" className="mb-1 block text-[12px] font-bold text-slate-700">
                현재 비밀번호
              </label>
              <input
                id="acc-current"
                type="password"
                className="field"
                placeholder="현재 비밀번호"
                value={accCurrent}
                onChange={(e) => setAccCurrent(e.target.value)}
                autoComplete="current-password"
                required
              />
            </div>
          )}
          {accErr && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-600">{accErr}</div>
          )}
          {accMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-700">
              {accMsg}
            </div>
          )}
          <div className="flex justify-end">
            <button type="submit" className="btn-primary !py-2 !text-[13px]" disabled={accBusy}>
              {accBusy ? "저장 중…" : accHasPassword ? "계정 변경" : "아이디·비밀번호 등록"}
            </button>
          </div>
        </form>
      </section>

      {/* 내 기본 정보 — 본인만 볼 수 있음 (다른 크루원·공개 API에 노출되지 않음) */}
      <section id="my-info" className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold text-slate-900">🪪 내 기본 정보</h2>
          <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-slate-600">
            🔒 본인에게만 보여요
          </span>
        </div>
        <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500">
          생년월일·성별·주소·이메일은 본인만 확인할 수 있고, 다른 크루원의 프로필 카드에는 공개되지 않습니다. 주소는 경품
          이벤트·대회 안내에, 이메일은 비밀번호 찾기 안내에 활용됩니다.
        </p>
        <form onSubmit={onSaveInfo} className="mt-3 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="info-birth6" className="mb-1 block text-[12px] font-bold text-slate-700">
                생년월일 <span className="font-normal text-slate-400">(앞 6자리 - 뒷자리 1자리 성별)</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="info-birth6"
                  className="field max-w-[150px] font-mono tracking-[0.18em]"
                  placeholder="861213"
                  inputMode="numeric"
                  maxLength={6}
                  value={infoBirth6}
                  onChange={(e) => {
                    const next = e.target.value.replace(/[^0-9]/g, "").slice(0, 6);
                    setInfoBirth6(next);
                    if (next.length === 6) genderRef.current?.focus();
                  }}
                  required
                />
                <span className="text-[18px] font-extrabold text-slate-400">-</span>
                <input
                  ref={genderRef}
                  id="info-gender"
                  className="field w-[54px] max-w-[54px] text-center font-mono"
                    style={{ width: 54, maxWidth: 54 }}
                  placeholder="1"
                  inputMode="numeric"
                  maxLength={1}
                  value={infoGender}
                  onChange={(e) => setInfoGender(e.target.value.replace(/[^0-9]/g, "").slice(0, 1))}
                  aria-label="주민등록번호 뒷자리 1자리 (성별)"
                  required
                />
                <span className="text-[11.5px] text-slate-400">
                  {genderDigitLabel(infoGender)} {infoGender ? `(1·3 남성 · 2·4 여성)` : "1·3 남성 · 2·4 여성"}
                </span>
              </div>
            </div>
            <div>
              <label htmlFor="info-email" className="mb-1 block text-[12px] font-bold text-slate-700">
                이메일 <span className="font-normal text-slate-400">(선택 · 비밀번호 찾기용)</span>
              </label>
              <input
                id="info-email"
                type="email"
                className="field"
                placeholder="예) runner@example.com"
                value={infoEmail}
                onChange={(e) => setInfoEmail(e.target.value)}
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="info-address" className="mb-1 block text-[12px] font-bold text-slate-700">
                주소 <span className="font-normal text-slate-400">(선택)</span>
              </label>
              <input
                id="info-address"
                className="field"
                placeholder="예) 경기도 오산시 오산로 393"
                value={infoAddress}
                onChange={(e) => setInfoAddress(e.target.value)}
                autoComplete="street-address"
                maxLength={200}
              />
            </div>
            <div>
              <span className="mb-1 block text-[12px] font-bold text-slate-700">연락처</span>
              <div className="field cursor-default bg-slate-50 font-mono text-slate-700">{formatPhone(member.phone)}</div>
            </div>
          </div>
          {infoErr && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-600">{infoErr}</div>
          )}
          {infoMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-700">
              {infoMsg}
            </div>
          )}
          <div className="flex justify-end">
            <button type="submit" className="btn-primary !py-2 !text-[13px]" disabled={infoBusy}>
              {infoBusy ? "저장 중…" : "내 정보 저장"}
            </button>
          </div>
        </form>
      </section>

      {/* 내 프로필 (다른 크루원에게 보이는 카드) */}
      <section className="panel p-5">
        <h2 className="text-[15px] font-extrabold text-slate-900">
          🙋 내 프로필{" "}
          <span className="text-[11px] font-semibold text-slate-500">
            — 크루원이 내 이름을 누르면 이 프로필이 보입니다
          </span>
        </h2>
        <form onSubmit={onSaveProfile} className="mt-3 space-y-3">
          <div>
            <label htmlFor="prof-bio" className="mb-1 block text-[12px] font-bold text-slate-700">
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
              <label htmlFor="prof-pb5k" className="mb-1 block text-[12px] font-bold text-slate-700">
                PB 5K
              </label>
              <input id="prof-pb5k" className="field" maxLength={20} placeholder="예) 19:30" value={pb5k} onChange={(e) => setPb5k(e.target.value)} />
            </div>
            <div>
              <label htmlFor="prof-pb10k" className="mb-1 block text-[12px] font-bold text-slate-700">
                PB 10K
              </label>
              <input id="prof-pb10k" className="field" maxLength={20} placeholder="예) 41:20" value={pb10k} onChange={(e) => setPb10k(e.target.value)} />
            </div>
            <div>
              <label htmlFor="prof-pbhalf" className="mb-1 block text-[12px] font-bold text-slate-700">
                PB 하프
              </label>
              <input id="prof-pbhalf" className="field" maxLength={20} placeholder="예) 1:32:10" value={pbHalf} onChange={(e) => setPbHalf(e.target.value)} />
            </div>
            <div>
              <label htmlFor="prof-pbfull" className="mb-1 block text-[12px] font-bold text-slate-700">
                PB 풀코스
              </label>
              <input id="prof-pbfull" className="field" maxLength={20} placeholder="예) 3:15:00" value={pbFull} onChange={(e) => setPbFull(e.target.value)} />
            </div>
          </div>
          {profileErr && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-600">
              {profileErr}
            </div>
          )}
          {profileMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-700">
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

      {!crewless && (
      <>
      <div className="grid gap-4 lg:grid-cols-2">
        {/* 가민 연동 */}
        <section className="panel p-5">
          <h2 className="text-[15px] font-extrabold text-slate-900">⌚ 가민 자동 연동</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
            가민 커넥트 시계에 저장한 러닝이 <b className="text-slate-800">크루허브 룰</b>에 맞춰 자동으로
            인증됩니다. 원스텝(onesteptc.com)과 가민 연동을 함께 쓰는 경우 양쪽에 각자의 룰로 동시에
            반영됩니다.
          </p>

          <div
            className={`mt-4 flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3 ${
              garmin.connected
                ? "border-emerald-200 bg-emerald-50"
                : "border-sky-200 bg-sky-50"
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[13px] font-bold text-slate-900">
                <span
                  className={`inline-block h-2.5 w-2.5 rounded-full ${
                    garmin.connected ? "bg-emerald-500" : "bg-slate-500"
                  }`}
                />
                {garmin.connected ? "가민 자동 연동 중" : "가민 연동 안 됨"}
              </div>
              <div className="mt-0.5 truncate text-[11px] text-slate-500">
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
          <h2 className="text-[15px] font-extrabold text-slate-900">✍️ 직접 입력 (비가민 러너)</h2>
          {!season || !season.joined || season.phase !== "active" ? (
            <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[12px] text-amber-700">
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
                  <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="rec-date">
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
                  <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="rec-type">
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
                  <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="rec-distance">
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
                  <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="rec-minutes">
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
                <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="rec-memo">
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
              <div className="rounded-xl bg-sky-50 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
                적용 룰 · 최소 {season.rules.minDistanceKm}km · 일일 최대 {season.rules.dailyMaxKm}km ·
                주말 {season.rules.weekendBonusMultiplier}배
              </div>
              {formError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-600">
                  {formError}
                </div>
              )}
              {formSuccess && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-[12px] text-emerald-700">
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
          <h2 className="text-[15px] font-extrabold text-slate-900">내 기록</h2>
          <span className="text-[11px] text-slate-500">{records.length}개</span>
        </div>
        {records.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-slate-500">아직 기록이 없습니다.</p>
        ) : (
          <ul className="divide-y divide-sky-100">
            {records.map((log) => {
              const garminLog = log.source === "garmin";
              return (
                <li key={log.id} className="flex items-center gap-3 py-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-50 text-base">
                    {CATEGORY_EMOJI[log.activity_type as keyof typeof CATEGORY_EMOJI] ?? "🏃"}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-1.5 text-[13px]">
                      <span className="font-bold text-slate-900">
                        {formatKoreanDate(log.activity_date)}
                      </span>
                      <span className="text-[11px] text-slate-500">
                        {categoryLabel(log.activity_type)}
                      </span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                          garminLog
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-amber-50 text-amber-600"
                        }`}
                      >
                        {garminLog ? "⌚ 가민 자동 인증" : "✍️ 직접 입력"}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[11px] text-slate-500">
                      {log.duration_seconds ? `${formatDuration(log.duration_seconds)} · ` : ""}
                      {log.rule_note ? `${log.rule_note}` : ""}
                      {log.memo ? ` · ${log.memo}` : ""}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-mono text-[14px] font-bold text-blue-600">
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
                      className="ml-1 shrink-0 rounded-lg px-2 py-1 text-[11px] text-slate-500 hover:bg-sky-50 hover:text-red-600"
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
      </>
      )}

    </div>
  );
}
