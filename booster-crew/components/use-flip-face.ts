"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type FlipFaceSide = "front" | "back";
export type FlipPhase = "idle" | "out" | "in";

/**
 * 카드 앞/뒤 3D 플립 전환 훅
 *  · 내용 높이가 달라도 자연스럽게 이어지도록 현재 면이 rotateY 로 빠지고(200ms)
 *    반대 면이 반대 각도에서 회전하며 들어온다(340ms) — PB 플립 카드 감성.
 *  · phase: idle | out(빠지는 중) | in(들어오는 중)
 */
export function useFlipFace(initial: FlipFaceSide = "front") {
  const [side, setSide] = useState<FlipFaceSide>(initial);
  const [phase, setPhase] = useState<FlipPhase>("idle");
  const timers = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const t of timers.current) window.clearTimeout(t);
      timers.current = [];
    };
  }, []);

  const flip = useCallback(
    (next?: FlipFaceSide) => {
      if (phase !== "idle") return;
      const target: FlipFaceSide = next ?? (side === "front" ? "back" : "front");
      setPhase("out");
      timers.current.push(
        window.setTimeout(() => {
          setSide(target);
          setPhase("in");
          timers.current.push(
            window.setTimeout(() => {
              setPhase("idle");
            }, 340),
          );
        }, 200),
      );
    },
    [phase, side],
  );

  const flipClass =
    phase === "out"
      ? side === "front"
        ? "board-flip-out-front"
        : "board-flip-out-back"
      : phase === "in"
        ? side === "back"
          ? "board-flip-in-back"
          : "board-flip-in-front"
        : "";

  return { side, phase, flip, flipClass };
}
