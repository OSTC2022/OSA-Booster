"use client";

import { useEffect, useState } from "react";

import { formatRemaining } from "@/lib/season";

function formatParts(targetMs: number, nowMs: number): string {
  const diff = targetMs - nowMs;
  if (diff <= 0) return "00:00:00";
  const { days, hours, minutes, seconds } = formatRemaining(diff);
  const hh = String(hours).padStart(2, "0");
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return days > 0 ? `${days}일 ${hh}:${mm}:${ss}` : `${hh}:${mm}:${ss}`;
}

/** 시즌 시작/종료 시각까지 실시간 카운트다운 (1초마다 갱신) */
export function SeasonCountdown({
  targetIso,
  prefix,
  className = "",
  doneLabel = "시작!",
}: {
  targetIso: string | null | undefined;
  prefix?: string;
  className?: string;
  doneLabel?: string;
}) {
  const targetMs = targetIso ? new Date(targetIso).getTime() : NaN;
  const valid = Number.isFinite(targetMs);
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    if (!valid) return;
    const tick = () => setNowMs(Date.now());
    const timeout = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(interval);
    };
  }, [valid]);

  if (!valid) return null;
  const text = nowMs === null ? "…" : targetMs - nowMs <= 0 ? doneLabel : formatParts(targetMs, nowMs);

  return (
    <span className={className}>
      {prefix ? `${prefix} ` : ""}
      <span className="font-mono tabular-nums">{text}</span>
    </span>
  );
}
