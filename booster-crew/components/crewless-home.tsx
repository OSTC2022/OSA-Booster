"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { CrewDirectory } from "@/components/crew-directory";
import { MyJoinApplications } from "@/components/my-join-applications";
import type { CrewDirectoryData } from "@/lib/crew-directory";
import { CREW_CODE_RULE_TEXT, normalizeCrewCodeInput } from "@/lib/crew-code";
import type { MyJoinApplicationItem } from "@/lib/join-requests";

export function CrewlessHome({
  memberName,
  memberStatus,
  pendingCrewName,
  applications,
  directory,
}: {
  memberName: string;
  memberStatus: "pending" | "approved" | "rejected";
  pendingCrewName: string | null;
  applications: MyJoinApplicationItem[];
  directory: CrewDirectoryData;
}) {
  const router = useRouter();
  const [showCreate, setShowCreate] = useState(false);
  const [crewName, setCrewName] = useState("");
  const [crewCode, setCrewCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const hasCrewPending = memberStatus !== "approved";

  async function createCrew(e: React.FormEvent) {
    e.preventDefault();
    if (crewName.trim().length < 2) {
      setMsg({ type: "err", text: "크루 이름을 2자 이상 입력해 주세요." });
      return;
    }
    const normalizedCode = normalizeCrewCodeInput(crewCode);
    if (normalizedCode && (normalizedCode.length < 6 || normalizedCode.length > 8)) {
      setMsg({ type: "err", text: CREW_CODE_RULE_TEXT });
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/crew/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: crewName.trim(), crewCode: normalizedCode }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "크루를 개설하지 못했습니다.");
      }
      router.push("/crew?created=1");
      router.refresh();
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "크루를 개설하지 못했습니다." });
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* 무소속 / 승인 대기 상단 카드 */}
      <section
        data-testid="crewless-home-card"
        className="panel relative overflow-hidden p-5 sm:p-6"
      >
        <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-blue-100/70 blur-3xl" />
        <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold text-blue-700">
              {hasCrewPending ? "⏳ 가입 승인 대기 중" : "🏃 무소속 러너"}
            </span>
            <h1 className="mt-2.5 text-[22px] leading-snug font-extrabold tracking-tight text-slate-900 sm:text-[26px]">
              {hasCrewPending
                ? memberStatus === "pending"
                  ? `${pendingCrewName ?? "크루"} 가입 승인을 기다리고 있어요`
                  : "이번 크루 가입이 거절되었어요"
                : `${memberName} 님, 아직 소속 크루가 없어요`}
            </h1>
            <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-slate-500">
              {hasCrewPending
                ? "크루장·운영진이 승인하면 크루방·주간 훈련표·대회 일정을 바로 이용할 수 있어요. 그동안 광장에서 다른 크루도 구경해 보세요."
                : "크루 코드 없이도 괜찮아요. 광장에서 전국 크루를 검색해 가입 신청하거나, 새 크루를 직접 개설해 함께 달려 보세요."}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Link href="/lounge?tab=crews" className="btn-ghost !py-2.5 !text-[12.5px]">
              🏟️ 광장에서 크루 탐색
            </Link>
            <button
              type="button"
              data-testid="open-create-crew"
              disabled={hasCrewPending}
              onClick={() => setShowCreate(true)}
              className="btn-primary !py-2.5 !text-[12.5px]"
            >
              ✨ 새 크루 개설
            </button>
          </div>
        </div>
      </section>

      {showCreate ? (
        <section className="panel p-4 sm:p-5" data-testid="create-crew-box">
          <h2 className="text-[14.5px] font-extrabold text-slate-900">✨ 새 크루 개설</h2>
          <p className="mt-1 text-[12px] text-slate-500">
            크루를 만들면 내가 크루장이 되고, 크루 코드가 자동으로 발급됩니다. 원하는 영문·숫자 6~8자 코드를 직접 정할 수도 있어요
            (비우면 자동 발급). 소개·지역은 개설 후 크루 관리에서 채울 수 있어요.
          </p>
          <form onSubmit={createCrew} className="mt-3 space-y-2">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                data-testid="new-crew-name"
                className="field"
                placeholder="새 크루 이름 (2~30자) — 예) 오산 러닝클럽"
                value={crewName}
                onChange={(e) => setCrewName(e.target.value)}
                maxLength={30}
              />
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                data-testid="new-crew-code"
                className="field font-mono tracking-[0.16em] uppercase sm:max-w-[300px]"
                placeholder="크루 코드 (선택 · 영문·숫자 6~8자, 비우면 자동 발급)"
                value={crewCode}
                onChange={(e) => setCrewCode(normalizeCrewCodeInput(e.target.value))}
                maxLength={8}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                aria-label="크루 코드 (선택 · 영문·숫자 6~8자)"
              />
              <button type="submit" data-testid="new-crew-create-btn" disabled={busy} className="btn-primary shrink-0 !py-2.5 !text-[12.5px]">
                {busy ? "개설 중…" : "크루 개설하기"}
              </button>
            </div>
          </form>
          <p className="mt-1.5 text-[11px] text-slate-400">
            크루 코드는 대문자로 자동 변환되고 특수문자·한글은 입력되지 않아요.
          </p>
          {msg ? <p className="mt-2 text-[12px] font-semibold text-rose-600">{msg.text}</p> : null}
        </section>
      ) : null}

      <MyJoinApplications
        items={applications}
        canApply={memberStatus === "approved"}
        showApplyForm={!hasCrewPending}
      />

      <CrewDirectory
        data={directory}
        viewer={{ loggedIn: true, myCrewId: null, memberStatus }}
      />
    </div>
  );
}
