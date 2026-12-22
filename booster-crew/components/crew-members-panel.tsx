"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { CrewModal } from "@/components/crew-modal";
import { JoinRequestsPanel } from "@/components/join-requests-panel";
import { MemberNameButton } from "@/components/member-profile-modal";
import { MemberAvatar } from "@/components/member-avatar";
import { formatKm } from "@/lib/format";
import type { PendingJoinItem } from "@/lib/join-requests";

export type RoomMemberItem = {
  id: string;
  name: string;
  avatarUrl?: string | null;
  crewRole: "owner" | "manager" | "member" | string;
  pb5k: string | null;
  pb10k: string | null;
  pbHalf: string | null;
  pbFull: string | null;
  monthlyKm: number;
  totalKm: number;
  /** 이번 달 정기런 출석 인정 횟수 */
  attendanceCount?: number;
  garminConnected: boolean;
  joinedAt: string;
};

function roleBadge(role: string) {
  if (role === "owner") {
    return (
      <span className="inline-flex items-center rounded-full bg-blue-600 px-2 py-0.5 text-[10.5px] font-extrabold text-white">
        👑 크루장
      </span>
    );
  }
  if (role === "manager") {
    return (
      <span className="inline-flex items-center rounded-full bg-sky-100 px-2 py-0.5 text-[10.5px] font-extrabold text-blue-700">
        운영진
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-bold text-slate-600">
      크루원
    </span>
  );
}

function fmtDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${g("year")}.${g("month")}.${g("day")}`;
}

export function CrewMembersPanel({
  members,
  pendingRequests,
  viewerId,
  viewerRole,
  canManage,
}: {
  members: RoomMemberItem[];
  pendingRequests: PendingJoinItem[];
  viewerId: string;
  viewerRole: string;
  canManage: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [transferTarget, setTransferTarget] = useState<{ id: string; name: string } | null>(null);
  const [transferDemote, setTransferDemote] = useState<"manager" | "member">("manager");
  const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string } | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  // 낙관적 UI 오버라이드 — 역할 변경·내보내기를 서버 새로고침 없이 즉시 반영(실패 시 롤백)
  const [roleOverrides, setRoleOverrides] = useState<Record<string, string>>({});
  const [removedIds, setRemovedIds] = useState<Record<string, boolean>>({});

  const isOwner = viewerRole === "owner";
  const q = query.trim().toLowerCase();
  const effectiveMembers = members
    .filter((m) => !removedIds[m.id])
    .map((m) => (roleOverrides[m.id] ? { ...m, crewRole: roleOverrides[m.id] } : m));
  const filtered = q ? effectiveMembers.filter((m) => m.name.toLowerCase().includes(q)) : effectiveMembers;

  async function postApi(url: string, body: Record<string, unknown>, key: string) {
    setBusy(key);
    setMsg(null);
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || data.ok !== true) {
      throw new Error(typeof data.error === "string" ? data.error : "처리하지 못했습니다.");
    }
    return data;
  }

  async function setRole(m: RoomMemberItem, role: "manager" | "member") {
    const prev = roleOverrides[m.id] ?? m.crewRole;
    // 즉시 반영 (0ms) → 실패 시 롤백
    setRoleOverrides((o) => ({ ...o, [m.id]: role }));
    setMsg(null);
    try {
      await postApi("/api/crew/roles", { action: "set-role", memberId: m.id, role }, `role-${m.id}`);
      setMsg({ type: "ok", text: role === "manager" ? `${m.name} 님을 운영진으로 임명했습니다.` : `${m.name} 님의 운영진을 해제했습니다.` });
    } catch (err) {
      setRoleOverrides((o) => ({ ...o, [m.id]: prev }));
      setMsg({ type: "err", text: err instanceof Error ? err.message : "처리하지 못했습니다." });
    } finally {
      setBusy(null);
    }
  }

  async function confirmTransfer() {
    if (!transferTarget) return;
    const target = transferTarget;
    setTransferTarget(null);
    setRoleOverrides((o) => ({ ...o, [target.id]: "owner", [viewerId]: transferDemote }));
    setMsg(null);
    try {
      await postApi(
        "/api/crew/roles",
        { action: "transfer", memberId: target.id, demoteTo: transferDemote },
        "transfer",
      );
      setMsg({
        type: "ok",
        text: `${target.name} 님에게 크루장을 넘겼습니다.${transferDemote === "member" ? " 이제 일반 크루원입니다." : " 이제 운영진입니다."}`,
      });
      router.refresh();
    } catch (err) {
      setRoleOverrides((o) => {
        const next = { ...o };
        delete next[target.id];
        delete next[viewerId];
        return next;
      });
      setMsg({ type: "err", text: err instanceof Error ? err.message : "처리하지 못했습니다." });
    } finally {
      setBusy(null);
    }
  }

  async function confirmRemove() {
    if (!removeTarget) return;
    const target = removeTarget;
    setRemoveTarget(null);
    // 즉시 목록에서 숨김 → 실패 시 롤백
    setRemovedIds((o) => ({ ...o, [target.id]: true }));
    setMsg(null);
    try {
      await postApi("/api/crew/members/remove", { memberId: target.id }, "remove");
      setMsg({ type: "ok", text: `${target.name} 님을 크루에서 내보냈습니다.` });
    } catch (err) {
      setRemovedIds((o) => {
        const next = { ...o };
        delete next[target.id];
        return next;
      });
      setMsg({ type: "err", text: err instanceof Error ? err.message : "처리하지 못했습니다." });
    } finally {
      setBusy(null);
    }
  }

  async function leaveCrew() {
    setBusy("leave");
    setMsg(null);
    try {
      const res = await fetch("/api/crew/leave", { method: "POST" });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "크루를 나가지 못했습니다.");
      }
      router.push("/home");
      router.refresh();
    } catch (err) {
      setMsg({ type: "err", text: err instanceof Error ? err.message : "크루를 나가지 못했습니다." });
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5" data-testid="crew-members-panel">
      {canManage ? <JoinRequestsPanel requests={pendingRequests} /> : null}

      <section className="panel p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-[16px] font-extrabold text-slate-900" data-testid="room-member-count">
              👥 크루 멤버 <span className="text-blue-600">{effectiveMembers.length}명</span>
            </h2>
            <p className="mt-0.5 text-[12px] text-slate-500">
              이름을 누르면 프로필이 열립니다. 이번 달·누적 거리와 가민 연동까지 한눈에 보여요.
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <input
              data-testid="member-search"
              className="field !py-2 !text-[12.5px]"
              placeholder="🔎 크루원 이름 검색"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="크루원 검색"
            />
          </div>
        </div>

        {msg ? (
          <p
            data-testid="members-panel-message"
            className={`mt-3 rounded-xl px-3 py-2 text-[12.5px] font-semibold ${
              msg.type === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600"
            }`}
          >
            {msg.text}
          </p>
        ) : null}

        {filtered.length === 0 ? (
          <p className="mt-4 rounded-xl border border-dashed border-sky-200 bg-sky-50/40 px-3 py-6 text-center text-[12.5px] text-slate-500">
            {q ? `'${query.trim()}' 이름의 크루원이 없습니다.` : "아직 크루원이 없습니다."}
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {filtered.map((m) => {
              const pbText = [
                m.pb5k ? `5K ${m.pb5k}` : null,
                m.pb10k ? `10K ${m.pb10k}` : null,
                m.pbHalf ? `하프 ${m.pbHalf}` : null,
                m.pbFull ? `풀 ${m.pbFull}` : null,
              ]
                .filter(Boolean)
                .join(" · ");
              const isSelf = m.id === viewerId;
              const canActOn = isOwner && m.crewRole !== "owner";
              const canRemove = canManage && m.crewRole !== "owner" && !isSelf && (m.crewRole !== "manager" || isOwner);
              return (
                <li
                  key={m.id}
                  data-testid={`member-row-${m.id}`}
                  className="flex flex-col gap-2.5 rounded-2xl border border-sky-100 bg-white px-3.5 py-3 sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <MemberAvatar name={m.name} avatarUrl={m.avatarUrl ?? null} size={40} testId={`member-row-avatar-${m.id}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <MemberNameButton
                          memberId={m.id}
                          name={m.name}
                          avatarUrl={m.avatarUrl ?? null}
                          showAvatar={false}
                          className="text-[13.5px] font-extrabold text-slate-900 hover:text-blue-700 hover:underline"
                        />
                        {roleBadge(m.crewRole)}
                        {isSelf ? (
                          <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-600">나</span>
                        ) : null}
                        {m.garminConnected ? (
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                            ⌚ 가민 연동
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11.5px] text-slate-500">
                        <span>
                          이번 달 <b className="text-blue-700">{formatKm(m.monthlyKm)}km</b>
                        </span>
                        <span>
                          ✅ 출석 <b className="text-emerald-700">{m.attendanceCount ?? 0}회</b>
                        </span>
                        <span>
                          누적 <b className="text-slate-800">{formatKm(m.totalKm)}km</b>
                        </span>
                        {pbText ? <span className="text-slate-600">🏅 {pbText}</span> : <span className="text-slate-400">PB 미입력</span>}
                        <span className="text-slate-400">가입 {fmtDate(m.joinedAt)}</span>
                      </div>
                    </div>
                  </div>

                  {canActOn || canRemove ? (
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {canActOn ? (
                        m.crewRole === "manager" ? (
                          <button
                            type="button"
                            data-testid={`room-demote-manager-${m.id}`}
                            disabled={busy !== null}
                            onClick={() => void setRole(m, "member")}
                            className="rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-[11.5px] font-bold text-slate-600 hover:border-sky-300 hover:text-blue-700"
                          >
                            운영진 해제
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-testid={`room-promote-manager-${m.id}`}
                            disabled={busy !== null}
                            onClick={() => void setRole(m, "manager")}
                            className="rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-[11.5px] font-bold text-slate-600 hover:border-sky-300 hover:text-blue-700"
                          >
                            운영진 임명
                          </button>
                        )
                      ) : null}
                      {canActOn ? (
                        <button
                          type="button"
                          data-testid={`room-transfer-owner-${m.id}`}
                          disabled={busy !== null}
                          onClick={() => {
                            setTransferDemote("manager");
                            setTransferTarget({ id: m.id, name: m.name });
                          }}
                          className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11.5px] font-extrabold text-blue-700 hover:bg-blue-100"
                        >
                          👑 크루장 넘기기
                        </button>
                      ) : null}
                      {canRemove ? (
                        <button
                          type="button"
                          data-testid={`room-remove-member-${m.id}`}
                          disabled={busy !== null}
                          onClick={() => setRemoveTarget({ id: m.id, name: m.name })}
                          className="rounded-lg border border-sky-200 bg-white px-2.5 py-1.5 text-[11.5px] font-bold text-slate-500 hover:border-rose-200 hover:text-rose-600"
                        >
                          내보내기
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-sky-100 pt-3">
          <span className="text-[11.5px] text-slate-400">
            {isOwner ? "크루장: 운영진 임명·크루장 넘기기·내보내기 가능" : canManage ? "운영진: 일반 크루원 내보내기 가능" : "멤버 목록은 크루원 누구나 볼 수 있어요"}
          </span>
          <button
            type="button"
            data-testid="room-leave-crew-btn"
            onClick={() => setConfirmLeave(true)}
            className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-[11.5px] font-bold text-rose-600 hover:bg-rose-50"
          >
            크루 나가기
          </button>
        </div>
      </section>

      {/* 크루장 넘기기 확인 모달 */}
      <CrewModal
        open={Boolean(transferTarget)}
        onOpenChange={(open) => {
          if (!open) setTransferTarget(null);
        }}
        maxWidthClass="max-w-md"
        title="👑 크루장 넘기기"
        description={
          transferTarget
            ? `${transferTarget.name} 님에게 크루장을 넘기면 크루 정보·시즌·크루원·운영진 관리 권한이 ${transferTarget.name} 님에게 넘어갑니다.`
            : undefined
        }
      >
        <div className="space-y-3" data-testid="room-transfer-modal">
          <div className="space-y-1.5">
            <label className="flex items-center gap-2 rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2 text-[12.5px] font-bold text-slate-700">
              <input
                type="radio"
                name="room-transfer-demote"
                data-testid="room-transfer-demote-manager"
                checked={transferDemote === "manager"}
                onChange={() => setTransferDemote("manager")}
              />
              넘긴 뒤 나는 운영진으로
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2 text-[12.5px] font-bold text-slate-700">
              <input
                type="radio"
                name="room-transfer-demote"
                data-testid="room-transfer-demote-member"
                checked={transferDemote === "member"}
                onChange={() => setTransferDemote("member")}
              />
              넘긴 뒤 나는 일반 크루원으로
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost !py-2 !text-[12.5px]" onClick={() => setTransferTarget(null)}>
              취소
            </button>
            <button
              type="button"
              data-testid="room-transfer-confirm"
              disabled={busy === "transfer"}
              onClick={() => void confirmTransfer()}
              className="btn-primary !py-2 !text-[12.5px]"
            >
              {busy === "transfer" ? "넘기는 중…" : "크루장 넘기기"}
            </button>
          </div>
        </div>
      </CrewModal>

      {/* 내보내기 확인 모달 */}
      <CrewModal
        open={Boolean(removeTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        maxWidthClass="max-w-md"
        title="크루원 내보내기"
        description={removeTarget ? `${removeTarget.name} 님을 이 크루에서 내보낼까요? 계정은 유지되고 무소속 회원이 됩니다.` : undefined}
      >
        <div className="flex justify-end gap-2" data-testid="room-remove-modal">
          <button type="button" className="btn-ghost !py-2 !text-[12.5px]" onClick={() => setRemoveTarget(null)}>
            취소
          </button>
          <button
            type="button"
            data-testid="room-remove-confirm"
            disabled={busy === "remove"}
            onClick={() => void confirmRemove()}
            className="rounded-xl bg-rose-500 px-4 py-2 text-[12.5px] font-extrabold text-white hover:bg-rose-600 disabled:opacity-50"
          >
            {busy === "remove" ? "내보내는 중…" : "내보내기"}
          </button>
        </div>
      </CrewModal>

      {/* 크루 나가기 확인 모달 */}
      <CrewModal
        open={confirmLeave}
        onOpenChange={(open) => {
          if (!open) setConfirmLeave(false);
        }}
        maxWidthClass="max-w-md"
        title="🚪 정말 크루를 나가시겠어요?"
        description="나가면 이 크루의 크루방·훈련표·대회 일정을 볼 수 없게 됩니다."
      >
        <div className="space-y-3" data-testid="room-leave-modal">
          {viewerRole === "owner" ? (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] font-semibold text-amber-800">
              {members.length > 1
                ? "먼저 다른 크루원에게 크루장을 위임한 뒤 나갈 수 있습니다."
                : "혼자 남은 크루장입니다. 나가면 이 크루의 데이터가 정리됩니다."}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-ghost !py-2 !text-[12.5px]" onClick={() => setConfirmLeave(false)}>
              취소
            </button>
            <button
              type="button"
              data-testid="room-leave-confirm"
              disabled={busy === "leave"}
              onClick={() => void leaveCrew()}
              className="rounded-xl bg-rose-500 px-4 py-2 text-[12.5px] font-extrabold text-white hover:bg-rose-600 disabled:opacity-50"
            >
              {busy === "leave" ? "나가는 중…" : "크루 나가기"}
            </button>
          </div>
        </div>
      </CrewModal>
    </div>
  );
}
