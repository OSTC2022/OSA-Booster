"use client";

import { useState } from "react";

import { MemberAvatar } from "@/components/member-avatar";
import type { BlockedMemberItem } from "@/lib/blocks";

/** /account — 차단한 회원 관리 (조용한 차단 목록 + 차단 해제) */
export function BlockedMembersPanel({ items }: { items: BlockedMemberItem[] }) {
  const [list, setList] = useState<BlockedMemberItem[]>(items);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function unblock(member: BlockedMemberItem) {
    if (busy) return;
    setBusy(member.id);
    setMsg(null);
    const prev = list;
    // 낙관적 반영 — 클릭 즉시 목록에서 사라진다
    setList((cur) => cur.filter((m) => m.id !== member.id));
    try {
      const res = await fetch(`/api/members/${member.id}/block`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blocked: false }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "차단을 해제하지 못했습니다.");
      }
      setMsg({ type: "ok", text: `${member.name} 님 차단을 해제했습니다. 이제 이 회원의 글과 댓글이 다시 보여요.` });
    } catch (err) {
      setList(prev);
      setMsg({ type: "err", text: err instanceof Error ? err.message : "차단을 해제하지 못했습니다." });
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="panel p-5" data-testid="blocked-members-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-[15px] font-extrabold text-slate-900">🚫 차단한 회원 관리</h2>
        <span className="rounded-full bg-sky-50 px-2.5 py-1 text-[10.5px] font-bold text-slate-500">
          {list.length}명
        </span>
      </div>
      <p className="mt-1.5 text-[12px] leading-relaxed text-slate-500">
        차단한 회원의 글과 댓글은 내 화면에서만 보이지 않습니다. 상대방에게는 알려지지 않습니다.
      </p>
      {msg ? (
        <p
          data-testid="blocked-members-msg"
          className={`mt-2 rounded-xl px-3 py-2 text-[12px] font-semibold ${
            msg.type === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600"
          }`}
        >
          {msg.text}
        </p>
      ) : null}
      {list.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-sky-200 bg-sky-50/40 px-3 py-5 text-center text-[12px] text-slate-500">
          아직 차단한 회원이 없습니다. 회원 프로필 카드나 게시글 ⋯ 메뉴에서 차단할 수 있어요.
        </p>
      ) : (
        <ul className="mt-3 divide-y divide-sky-50" data-testid="blocked-members-list">
          {list.map((m) => (
            <li key={m.id} className="flex items-center justify-between gap-2 py-2.5">
              <span className="flex min-w-0 items-center gap-2.5">
                <MemberAvatar name={m.name} avatarUrl={m.avatarUrl} size={32} ring={false} />
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-extrabold text-slate-900">{m.name}</span>
                  <span className="block text-[10.5px] text-slate-400">차단한 회원</span>
                </span>
              </span>
              <button
                type="button"
                data-testid={`unblock-member-${m.id}`}
                disabled={busy === m.id}
                onClick={() => void unblock(m)}
                className="shrink-0 rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-[12px] font-extrabold text-slate-600 transition hover:border-blue-300 hover:text-blue-700 disabled:opacity-50"
              >
                {busy === m.id ? "해제 중…" : "차단 해제"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
