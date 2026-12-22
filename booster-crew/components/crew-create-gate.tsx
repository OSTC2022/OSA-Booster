"use client";

import Link from "next/link";
import { useState } from "react";

import { CreateCrewForm } from "@/components/create-crew-form";
import { CREW_CODE_MAX, CREW_CODE_MIN } from "@/lib/crew-code";

/**
 * /crew — 소속 크루가 0개인 회원이 크루 관리에 들어왔을 때 보여 주는 새 크루 개설 화면.
 *  · 파란 글씨 `+ 크루 생성` 버튼으로 개설 폼을 열고(주소에 ?create=1 이 있으면 처음부터 열림),
 *    폼은 기존 /api/crew/create 를 그대로 호출한다.
 */
export function CrewCreateGate({
  memberName,
  defaultOpen = false,
}: {
  memberName: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4">
      <section className="panel relative overflow-hidden p-5 sm:p-7" data-testid="crew-create-gate">
        <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-blue-100/70 blur-3xl" />
        <div className="relative">
          <span className="inline-flex rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-extrabold text-blue-700">
            🏃 무소속 러너
          </span>
          <h1 className="mt-2.5 text-[22px] leading-snug font-extrabold tracking-tight text-slate-900 sm:text-[26px]">
            {memberName} 님, 아직 소속 크루가 없어요
          </h1>
          <p className="mt-1.5 max-w-xl text-[13px] leading-relaxed text-slate-500">
            크루 관리 화면은 소속 크루가 있는 크루장·운영진이 이용할 수 있어요. 새 크루를 직접 만들면 내가 크루장이 되어
            크루방·주간 훈련표·대회 일정을 바로 시작할 수 있어요. 크루 코드는 영문·숫자 {CREW_CODE_MIN}~{CREW_CODE_MAX}자로
            직접 정하거나, 비우면 자동으로 발급돼요.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="crew-gate-open-create"
              aria-expanded={open}
              onClick={() => setOpen(true)}
              className="inline-flex items-center rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold text-blue-600 transition hover:bg-blue-50 hover:text-blue-700"
            >
              + 크루 생성
            </button>
            <Link href="/lounge?tab=crews" className="btn-ghost !py-2.5 !text-[12.5px]">
              🏟️ 광장에서 크루 탐색
            </Link>
            <Link href="/home" className="btn-ghost !py-2.5 !text-[12.5px]">
              홈으로
            </Link>
          </div>
        </div>
      </section>

      {open ? (
        <section className="panel p-4 sm:p-5" data-testid="create-crew-box">
          <h2 className="text-[14.5px] font-extrabold text-slate-900">✨ 새 크루 개설</h2>
          <p className="mt-1 text-[12px] text-slate-500">
            크루를 만들면 내가 크루장이 되고, 크루 코드가 자동으로 발급됩니다. 소개·지역은 개설 후 크루 관리에서 채울 수
            있어요.
          </p>
          <div className="mt-3">
            <CreateCrewForm />
          </div>
        </section>
      ) : null}
    </div>
  );
}

/**
 * /crew — 1개 크루에 소속된 일반 크루원(크루장·운영진 아님)이 크루 관리에 들어왔을 때,
 * 권한 안내 아래에 함께 보여 주는 새 크루 개설 패널. 남은 자리(최대 2개)가 있을 때만 렌더링한다.
 */
export function CrewCreatePanel({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <section className="panel p-4 sm:p-5" data-testid="crew-create-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-extrabold text-slate-900">새 크루를 직접 만들 수도 있어요</h2>
          <p className="mt-0.5 text-[12px] text-slate-500">
            크루는 최대 2개까지 가입할 수 있어요. 새 크루를 만들면 내가 그 크루의 크루장이 됩니다.
          </p>
        </div>
        <button
          type="button"
          data-testid="crew-panel-open-create"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="shrink-0 rounded-lg px-2 py-1 text-[13px] font-semibold text-blue-600 transition hover:bg-blue-50 hover:text-blue-700"
        >
          + 크루 생성
        </button>
      </div>
      {open ? (
        <div className="mt-3 border-t border-sky-100 pt-3">
          <CreateCrewForm />
        </div>
      ) : null}
    </section>
  );
}
