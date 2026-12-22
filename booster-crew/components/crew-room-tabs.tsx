"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type PointerEvent as ReactPointerEvent } from "react";

import { HChipStrip, type HChipItem } from "@/components/h-scroll-chips";
import { CrewSwitcher, type SwitchCrewItem } from "@/components/crew-switcher";
import {
  normalizeRoomTabOrder,
  roomTabHref,
  roomTabLabel,
  ROOM_TAB_SHORT_LABEL,
  type RoomTabKey,
} from "@/lib/room-tabs";

export type CrewRoomTab = RoomTabKey;

/** 상단 탭 1줄/2줄 슬라이드 선택 — localStorage 에 기억해 새로고침·재접속에도 유지 */
const TAB_ROWS_STORAGE_KEY = "crewone.roomTabs.twoRow";
const rowsListeners = new Set<() => void>();
function subscribeRows(cb: () => void) {
  rowsListeners.add(cb);
  return () => {
    rowsListeners.delete(cb);
  };
}
function readRowsPreference(): boolean {
  try {
    return window.localStorage.getItem(TAB_ROWS_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * 크루방 상단 탭 — crews.room_tab_order 순서대로 한 줄 가로 슬라이드, 크루 관리 · 순서 편집 아이콘은 우측 끝 고정
 *  · 크루장·운영진은 우측 끝 `⇄` 아이콘 버튼을 눌러 페이지 이동 없이 그 자리에서 탭 순서를 바꾸고 저장한다.
 *  · 모바일·터치·PC 모두: 각 칩의 ‹ / › 버튼, 또는 칩을 눌러 끌면 포인터(터치·마우스) 기반으로 지나가는 칩과 실시간 자리 교환
 *  · 저장은 기존 POST /api/crew/settings (roomTabOrder) 재사용, 낙관적 UI + 실패 시 롤백
 */
export function CrewRoomTabs({
  crewId,
  active,
  canManage = false,
  memberCount,
  tabOrder,
  switchCrews,
  activeCrewId,
}: {
  crewId: string;
  active: CrewRoomTab;
  canManage?: boolean;
  memberCount?: number;
  tabOrder?: unknown;
  /** 소속 크루가 2개일 때 크루방에서 바로 다른 크루방으로 전환하는 칩 */
  switchCrews?: SwitchCrewItem[];
  activeCrewId?: string | null;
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
  // 상단 탭 1줄(기본) ↔ 2줄 가로 슬라이드 — 우측 끝 아이콘으로 전환, localStorage 에 저장 (서버 렌더 기본 1줄)
  const twoRow = useSyncExternalStore(subscribeRows, readRowsPreference, () => false);
  // 포인터(터치·마우스) 기반 드래그 앤 드롭 — 편집 모드 칩을 눌러 끌면 지나가는 칩과 실시간으로 자리를 바꾼다
  const [pointerDragKey, setPointerDragKey] = useState<RoomTabKey | null>(null);
  const pointerDragRef = useRef<{
    key: RoomTabKey;
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const suppressClickRef = useRef(false);
  const flashTimerRef = useRef<number | null>(null);

  // 서버에서 새 순서가 내려오면(저장 후 router.refresh 등) 편집 중이 아닐 때만 맞춘다
  if (serverSig !== syncedSig && !editing && !saving) {
    setSyncedSig(serverSig);
    setOrder(serverOrder);
  }

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) window.clearTimeout(flashTimerRef.current);
      dragCleanupRef.current?.();
    };
  }, []);

  function toggleTwoRow() {
    const next = !twoRow;
    try {
      window.localStorage.setItem(TAB_ROWS_STORAGE_KEY, next ? "1" : "0");
    } catch {
      /* 저장 실패해도 이번 화면에서는 적용 */
    }
    rowsListeners.forEach((listener) => listener());
  }

  const items: HChipItem[] = order.map((key) => ({
    key,
    href: roomTabHref(crewId, key),
    label: roomTabLabel(key, key === "members" ? memberCount : undefined),
    active: key === active,
    testId: `crew-tab-${key}`,
  }));
  // `⚙️ 크루 관리`는 오른쪽 끝 혼자 떠 있지 않고 탭 그리드 안 마지막 탭으로 들어간다 — 1줄·2줄 모드 모두 다른 탭과 줄이 맞는다
  if (canManage) {
    items.push({
      key: "manage",
      href: `/api/crew/switch?crewId=${encodeURIComponent(crewId)}&next=/crew`,
      label: "⚙️ 크루 관리",
      testId: "crew-tab-manage",
      prefetch: false,
      className: "border-sky-100 bg-white text-slate-500 hover:border-sky-300 hover:bg-sky-50 hover:text-blue-700",
    });
  }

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
    pointerDragRef.current = null;
    setPointerDragKey(null);
    setEditing(true);
  }

  function cancelEdit() {
    if (saving) return;
    setDraft([...order]);
    setError(null);
    pointerDragRef.current = null;
    setPointerDragKey(null);
    setEditing(false);
  }

  /* ── 포인터 드래그: 포인터가 올라가 있는 '다른 칩'의 현재 인덱스 ── */
  function findPointerDropIndex(clientX: number, clientY: number, dragKey: RoomTabKey): number | null {
    const root = listRef.current;
    if (!root) return null;
    const chips = Array.from(root.querySelectorAll<HTMLElement>("[data-tab-key]"));
    for (const chip of chips) {
      const key = chip.getAttribute("data-tab-key");
      if (!key || key === dragKey) continue;
      const r = chip.getBoundingClientRect();
      if (clientX >= r.left - 4 && clientX <= r.right + 4 && clientY >= r.top - 4 && clientY <= r.bottom + 4) {
        const idx = Number(chip.getAttribute("data-index"));
        if (Number.isInteger(idx)) return idx;
      }
    }
    return null;
  }

  /**
   * 칩 포인터 드래그 시작 (터치·마우스 공통)
   *  · pointerdown 은 칩 어디서나 허용(‹ › 버튼 위에서도 끌면 드래그)
   *  · 버튼은 튜명 안 움직인 일반 클릭이면 그대로 동작(그냥 칩에 포인터 캡처를 걸지 않아 click 대상이 유지된다)
   *  · 이동은 window 리스너로 추적(마우스가 칩 밖으로 나가도 계속 따라감 — 터치는 브라우저 임시 캡처 + window 버블링)
   */
  function onChipPointerDown(e: ReactPointerEvent<HTMLDivElement>, key: RoomTabKey) {
    if (saving) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    dragCleanupRef.current?.();
    const drag = { key, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false };
    pointerDragRef.current = drag;

    const onMove = (ev: PointerEvent) => {
      if (ev.pointerId !== drag.pointerId) return;
      if (!drag.moved) {
        if (Math.hypot(ev.clientX - drag.startX, ev.clientY - drag.startY) < 6) return;
        drag.moved = true;
        setPointerDragKey(drag.key);
      }
      if (ev.cancelable) ev.preventDefault();
      const overIndex = findPointerDropIndex(ev.clientX, ev.clientY, drag.key);
      if (overIndex === null) return;
      setDraft((cur) => {
        const fromIndex = cur.indexOf(drag.key);
        if (fromIndex < 0 || fromIndex === overIndex) return cur;
        const next = [...cur];
        const [moved] = next.splice(fromIndex, 1);
        next.splice(Math.min(overIndex, next.length), 0, moved);
        return next;
      });
      setError(null);
    };

    const onEnd = (ev: PointerEvent) => {
      if (ev.pointerId !== drag.pointerId) return;
      cleanup();
      if (pointerDragRef.current === drag) pointerDragRef.current = null;
      setPointerDragKey((k) => (k === drag.key ? null : k));
      // 드래그 중이었다면 손을 땔 때 따라오는 click 은 무시(버튼 오작동 방지)
      if (drag.moved) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 120);
      }
    };

    const cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      if (dragCleanupRef.current === cleanup) dragCleanupRef.current = null;
    };
    dragCleanupRef.current = cleanup;

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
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
          ref={listRef}
          role="list"
          aria-label="크루방 탭 순서 편집"
          className="flex flex-wrap items-center gap-1.5"
          onClickCapture={(e) => {
            if (suppressClickRef.current) {
              e.preventDefault();
              e.stopPropagation();
            }
          }}
        >
          {draft.map((key, index) => {
            const short = ROOM_TAB_SHORT_LABEL[key];
            const isDragging = pointerDragKey === key;
            return (
              <div
                key={key}
                role="listitem"
                data-testid={`crew-tab-order-chip-${key}`}
                data-tab-key={key}
                data-index={index}
                data-dragging={isDragging ? "true" : "false"}
                onPointerDown={(e) => onChipPointerDown(e, key)}
                style={{ touchAction: "none" }}
                className={`inline-flex select-none items-center gap-1 rounded-xl border bg-white py-1 pl-2 pr-1 transition-all ${
                  isDragging
                    ? "z-10 scale-[1.04] border-blue-500 bg-blue-50 shadow-[0_10px_24px_-12px_rgba(37,99,235,0.75)] ring-2 ring-blue-400"
                    : index === 0
                      ? "border-blue-300"
                      : "border-sky-200"
                } ${saving ? "" : "cursor-grab active:cursor-grabbing"}`}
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
              <b className="text-slate-700">‹ ›</b> 버튼을 누르거나, 칩을 누른 채로 끌어(터치·마우스) 다른 칩 위로 옮기면 바로
              자리가 바뀝니다. 맨 앞 탭이 크루방 첫 화면이 되고, ⚙️ 크루 관리 탭은 항상 탭 맨 뒤에 붙으며 순서 편집 · 1줄↔2줄 아이콘은 오른쪽 끝에 고정됩니다.
            </>
          )}
        </p>
      </div>
    );
  }

  /* ───────────────────────── 기본 모드 — 탭 링크 줄 ───────────────────────── */
  return (
    <div className="relative" data-testid="crew-room-tabs-wrap">
      <HChipStrip
        items={items}
        ariaLabel="크루방 메뉴"
        testId="crew-room-tabs"
        compact
        twoRow={twoRow}
        leading={
          switchCrews && switchCrews.length > 1 ? (
            <CrewSwitcher crews={switchCrews} activeCrewId={activeCrewId ?? crewId} variant="chips" />
          ) : undefined
        }
        trailing={
        <>
          {canManage ? (
            <>
              <button
                type="button"
                onClick={startEdit}
                data-testid="crew-tab-order-edit"
                aria-label="탭 순서 편집"
                title="순서 편집"
                className="inline-flex h-9 w-9 shrink-0 aspect-square items-center justify-center rounded-full border border-sky-200 bg-sky-50 p-0 text-blue-700 transition-colors hover:border-blue-300 hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2.4}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M4 8h13" />
                  <path d="M14 5l3 3-3 3" />
                  <path d="M20 16H7" />
                  <path d="M10 13l-3 3 3 3" />
                </svg>
              </button>
            </>
          ) : null}
          {/* 1줄 ↔ 2줄 가로 슬라이드 전환 — 글자 없는 아이콘 전용 버튼, 맨 우측 끝 */}
          <button
            type="button"
            onClick={toggleTwoRow}
            data-testid="crew-tab-rows-toggle"
            aria-pressed={twoRow}
            aria-label={twoRow ? "탭 1줄로 보기" : "탭 2줄로 보기"}
            title={twoRow ? "1줄로 보기" : "2줄로 보기"}
            className="inline-flex h-9 w-9 shrink-0 aspect-square items-center justify-center rounded-full border border-sky-200 bg-sky-50 p-0 text-blue-700 transition-colors hover:border-blue-300 hover:bg-sky-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
          >
            {twoRow ? (
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3.5" y="9" width="17" height="6" rx="1.8" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                className="h-4 w-4"
                fill="none"
                stroke="currentColor"
                strokeWidth={2.2}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="3.5" y="4" width="17" height="6" rx="1.8" />
                <rect x="3.5" y="14" width="17" height="6" rx="1.8" />
              </svg>
            )}
          </button>
        </>
      }
    />
      {savedFlash ? (
        <span
          role="status"
          data-testid="crew-tab-order-saved"
          className="absolute right-0 top-full z-20 mt-1 inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-2.5 text-[11.5px] leading-none font-extrabold text-emerald-700 shadow-sm"
        >
          ✓ 저장됨
        </span>
      ) : null}
    </div>
  );
}
