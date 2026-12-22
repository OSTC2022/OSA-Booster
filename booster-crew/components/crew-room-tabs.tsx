"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { H_CHIP_CLASS, HChipStrip, type HChipItem } from "@/components/h-scroll-chips";
import {
  normalizeRoomTabOrder,
  roomTabHref,
  roomTabLabel,
  ROOM_TAB_SHORT_LABEL,
  type RoomTabKey,
} from "@/lib/room-tabs";

export type CrewRoomTab = RoomTabKey;

/**
 * 크루방 상단 탭 — crews.room_tab_order 순서대로 한 줄 가로 슬라이드, 크루 관리는 우측 끝 고정
 *  · 크루장·운영진은 `⇄ 순서 편집`을 눌러 페이지 이동 없이 그 자리에서 탭 순서를 바꾸고 저장한다.
 *  · 모바일·터치: 각 칩의 ‹ / › 버튼, PC: 드래그 앤 드롭(HTML5 DnD)
 *  · 저장은 기존 POST /api/crew/settings (roomTabOrder) 재사용, 낙관적 UI + 실패 시 롤백
 */
export function CrewRoomTabs({
  crewId,
  active,
  canManage = false,
  memberCount,
  tabOrder,
}: {
  crewId: string;
  active: CrewRoomTab;
  canManage?: boolean;
  memberCount?: number;
  tabOrder?: unknown;
}) {
  const router = useRouter();
  const serverOrder = useMemo(() => normalizeRoomTabOrder(tabOrder), [tabOrder]);
  const serverSig = serverOrder.join(",");

  const [order, setOrder] = useState<RoomTabKey[]>(serverOrder);
  const [syncedSig, setSyncedSig] = useState(serverSig);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<RoomTabKey[]>(serverOrder);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);
  const [dragging, setDragging] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const dragIndexRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);

  // 서버에서 새 순서가 내려오면(저장 후 router.refresh 등) 편집 중이 아닐 때만 맞춘다
  if (serverSig !== syncedSig && !editing && !saving) {
    setSyncedSig(serverSig);
    setOrder(serverOrder);
  }

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    };
  }, []);

  const items: HChipItem[] = order.map((key) => ({
    key,
    href: roomTabHref(crewId, key),
    label: roomTabLabel(key, key === "members" ? memberCount : undefined),
    active: key === active,
    testId: `crew-tab-${key}`,
  }));

  function showSavedFlash() {
    setSavedFlash(true);
    if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
    flashTimerRef.current = window.setTimeout(() => {
      flashTimerRef.current = null;
      setSavedFlash(false);
    }, 2600);
  }

  function startEdit() {
    setDraft([...order]);
    setError(null);
    setSavedFlash(false);
    setDragging(null);
    setDragOver(null);
    setEditing(true);
  }

  function cancelEdit() {
    if (saving) return;
    setDraft([...order]);
    setError(null);
    setDragging(null);
    setDragOver(null);
    setEditing(false);
  }

  function moveDraft(from: number, to: number) {
    if (to < 0 || to >= draft.length || from === to) return;
    setDraft((cur) => {
      if (to < 0 || to >= cur.length || from === to) return cur;
      const next = [...cur];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setError(null);
  }

  async function saveOrder() {
    if (saving) return;
    const prev = order;
    const next = [...draft];
    setSaving(true);
    setError(null);
    // 낙관적 UI — 바로 새 순서로 바꾸고 저장 실패 시 되돌린다
    setOrder(next);
    setEditing(false);
    try {
      const res = await fetch("/api/crew/settings", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomTabOrder: next }),
      });
      const data = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || (data && data.ok === false)) {
        throw new Error(data?.error || "탭 순서를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
      showSavedFlash();
      router.refresh();
    } catch (err) {
      setOrder(prev);
      setDraft(next);
      setEditing(true);
      setError(err instanceof Error ? err.message : "탭 순서를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  }

  /* ───────────────────────── 편집 모드 — 그 자리에서 순서 편집 ───────────────────────── */
  if (editing) {
    return (
      <div
        data-testid="crew-tab-order-editor"
        onKeyDown={(e) => {
          if (e.key === "Escape") cancelEdit();
        }}
        className="min-w-0 rounded-2xl border border-blue-200 bg-blue-50/60 p-2 sm:p-2.5"
      >
        <div
          role="list"
          aria-label="크루방 탭 순서 편집"
          className="flex flex-wrap items-center gap-1.5"
        >
          {draft.map((key, index) => {
            const short = ROOM_TAB_SHORT_LABEL[key];
            const isDragging = dragging === index;
            const isOver = dragOver === index && dragging !== null && dragging !== index;
            return (
              <div
                key={key}
                role="listitem"
                draggable={!saving}
                data-testid={`crew-tab-order-chip-${key}`}
                data-index={index}
                onDragStart={(e) => {
                  dragIndexRef.current = index;
                  setDragging(index);
                  e.dataTransfer.effectAllowed = "move";
                  try {
                    e.dataTransfer.setData("text/plain", String(index));
                  } catch {
                    /* 일부 브라우저는 setData 를 거부할 수 있음 — ref 로 폴백 */
                  }
                }}
                onDragOver={(e) => {
                  if (dragIndexRef.current === null) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOver !== index) setDragOver(index);
                }}
                onDragLeave={() => {
                  if (dragOver === index) setDragOver(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const raw = dragIndexRef.current ?? Number(e.dataTransfer.getData("text/plain"));
                  dragIndexRef.current = null;
                  setDragging(null);
                  setDragOver(null);
                  if (Number.isInteger(raw)) moveDraft(raw, index);
                }}
                onDragEnd={() => {
                  dragIndexRef.current = null;
                  setDragging(null);
                  setDragOver(null);
                }}
                className={`inline-flex select-none items-center gap-1 rounded-xl border bg-white py-1 pl-2 pr-1 transition-all ${
                  isOver
                    ? "border-blue-500 ring-2 ring-blue-300"
                    : index === 0
                      ? "border-blue-300"
                      : "border-sky-200"
                } ${isDragging ? "opacity-45" : ""} ${saving ? "" : "cursor-grab active:cursor-grabbing"}`}
              >
                <span aria-hidden className="hidden text-[13px] leading-none text-slate-300 sm:inline">
                  ⠿
                </span>
                <span className="flex items-center gap-1 pl-0.5 text-[12px] font-extrabold leading-none text-slate-800">
                  {index === 0 ? (
                    <span
                      data-testid="crew-tab-order-first-badge"
                      className="rounded-full bg-blue-600 px-1.5 py-0.5 text-[9px] font-extrabold leading-none text-white"
                    >
                      첫 화면
                    </span>
                  ) : null}
                  {short}
                </span>
                <button
                  type="button"
                  data-testid={`crew-tab-order-left-${key}`}
                  aria-label={`${short} 왼쪽으로 이동`}
                  disabled={index === 0 || saving}
                  onClick={() => moveDraft(index, index - 1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200 bg-sky-50/70 text-slate-600 transition hover:border-blue-300 hover:bg-sky-100 hover:text-blue-700 disabled:opacity-30"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </button>
                <button
                  type="button"
                  data-testid={`crew-tab-order-right-${key}`}
                  aria-label={`${short} 오른쪽으로 이동`}
                  disabled={index === draft.length - 1 || saving}
                  onClick={() => moveDraft(index, index + 1)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200 bg-sky-50/70 text-slate-600 transition hover:border-blue-300 hover:bg-sky-100 hover:text-blue-700 disabled:opacity-30"
                >
                  <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M9 6l6 6-6 6" />
                  </svg>
                </button>
              </div>
            );
          })}
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-testid="crew-tab-order-cancel"
              disabled={saving}
              onClick={cancelEdit}
              className="inline-flex h-9 items-center justify-center rounded-xl border border-sky-200 bg-white px-3 text-[12px] font-bold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-40"
            >
              취소
            </button>
            <button
              type="button"
              data-testid="crew-tab-order-save"
              disabled={saving}
              onClick={() => void saveOrder()}
              className="btn-primary !h-9 !px-3.5 !py-0 !text-[12px]"
            >
              {saving ? "저장 중…" : "저장"}
            </button>
          </div>
        </div>
        <p className="mt-1.5 px-1 text-[11px] leading-relaxed text-slate-500" data-testid="crew-tab-order-hint">
          {error ? (
            <span role="alert" className="font-bold text-rose-600">
              {error}
            </span>
          ) : (
            <>
              <b className="text-slate-700">‹ ›</b> 버튼이나 드래그로 순서를 바꾸고 저장하세요. 맨 앞 탭이 크루방 첫
              화면이 되고, 크루 관리는 항상 오른쪽 끝에 고정됩니다.
            </>
          )}
        </p>
      </div>
    );
  }

  /* ───────────────────────── 기본 모드 — 탭 링크 줄 ───────────────────────── */
  return (
    <HChipStrip
      items={items}
      ariaLabel="크루방 메뉴"
      testId="crew-room-tabs"
      trailing={
        canManage ? (
          <>
            {savedFlash ? (
              <span
                role="status"
                data-testid="crew-tab-order-saved"
                className="inline-flex h-9 shrink-0 items-center gap-1 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-[12px] font-extrabold leading-none text-emerald-700"
              >
                ✓ 순서를 저장했어요
              </span>
            ) : null}
            <button
              type="button"
              onClick={startEdit}
              data-testid="crew-tab-order-edit"
              className={`${H_CHIP_CLASS} border-sky-200 bg-sky-50 !px-3 !text-[12px] text-blue-700 hover:border-blue-300 hover:bg-sky-100`}
            >
              ⇄ 순서 편집
            </button>
            <Link
              href="/crew"
              prefetch
              data-testid="crew-tab-manage"
              className={`${H_CHIP_CLASS} border-sky-100 bg-white !px-3 !text-[12px] text-slate-500 hover:border-sky-300 hover:bg-sky-50 hover:text-blue-700`}
            >
              ⚙️ 크루 관리
            </Link>
          </>
        ) : null
      }
    />
  );
}
