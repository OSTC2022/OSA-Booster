/**
 * 크루원 투명 PNG 오버레이 스티커 — 순수 Canvas 2D 렌더러 (클라이언트 전용, React 무관)
 *
 *  · 1080×1920(인스타 스토리 9:16) 캔버스를 완전히 지우고(clearRect) 글자·막대·코스 선만 그린다 → 배경 α=0.
 *  · 사진 위에 얹는 스티커라서 사진·그라데이션 배경을 절대 칠하지 않는다.
 *  · 디자인: 사진이 주인공 — 거대한 제목·무거운 유리 박스·굵은 알약 배지 없이
 *    작은 대문자 라벨 + 또렷한 수치 + 얇은 포인트 라인만 조용히 한쪽에 얹는 미니멀 스타일.
 *  · 예외: 9번 「지도 + 기록 카드」(mapPoster)는 사진 위 스티커가 아니라 그 자체로 완성된 포스터 —
 *    OpenStreetMap 무료 표준 타일을 1080×1920 전체에 합성한다(화이트 글자=다크 지도 필터 · 블랙 글자=라이트 지도 ·
 *    타일 실패 시 테마 그라데이션 + 미세 격자로 자동 폴백).
 *  · 텍스트 테마(화이트/블랙) × 포인트 컬러(오렌지/블루/라임) × 템플릿 9종.
 *  · 타 브랜드 상표·로고·이름 없이 CREWONE 워드마크만 찍는다.
 */

import {
  STICKER_BRAND,
  STICKER_HEIGHT,
  STICKER_MAP_ATTRIBUTION,
  STICKER_MAP_DARK_FILTER,
  STICKER_SPLIT_MAX_ROWS,
  STICKER_WIDTH,
  buildStickerViewModel,
  computeSplitColumns,
  computeSplitLayout,
  computeStickerMapLayout,
  projectStickerRoute,
  splitPaceText,
  stickerAccentById,
  stickerThemeById,
  type StickerAccentId,
  type StickerRunRecord,
  type StickerTemplateId,
  type StickerTextThemeId,
  type StickerViewModel,
} from "@/lib/run-sticker";
import {
  STICKER_CANVAS_NO_HR_TITLE,
  STICKER_CANVAS_NO_MAP_SUB,
  STICKER_CANVAS_NO_MAP_TITLE,
  STICKER_CANVAS_NO_ROUTE_SUB,
  STICKER_CANVAS_NO_ROUTE_TITLE,
  STICKER_CANVAS_NO_SPLIT_SUB,
  STICKER_CANVAS_NO_SPLIT_TITLE,
} from "@/lib/run-sticker";

export type RunStickerRenderOptions = {
  template: StickerTemplateId;
  theme: StickerTextThemeId;
  accent: StickerAccentId;
  record: StickerRunRecord;
  /** 훈련 존 배지 계산용 최대심박수 (기본 175) */
  hrMax?: number | null;
};

type Ctx = CanvasRenderingContext2D;

type Draw = {
  ctx: Ctx;
  W: number;
  H: number;
  vm: StickerViewModel;
  body: string;
  fg: string;
  sub: string;
  shadow: string;
  panel: string;
  panelStroke: string;
  accent: string;
  onAccent: string;
  theme: StickerTextThemeId;
};

/* ── 저수준 헬퍼 ─────────────────────────────────────────────── */

function roundRectPath(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** 테마 글자색의 투명도 버전 — 라벨·구분선용 */
function alphaFg(d: Draw, a: number): string {
  return d.theme === "white" ? `rgba(255,255,255,${a})` : `rgba(15,23,42,${a})`;
}

function tracked(ctx: Ctx, spacing: number, fn: () => void): void {
  const c = ctx as Ctx & { letterSpacing?: string };
  const prev = c.letterSpacing;
  c.letterSpacing = `${spacing}px`;
  try {
    fn();
  } finally {
    c.letterSpacing = prev ?? "0px";
  }
}

function measure(ctx: Ctx, text: string, font: string, spacing = 0): number {
  let w = 0;
  ctx.save();
  ctx.font = font;
  if (spacing) {
    tracked(ctx, spacing, () => {
      w = ctx.measureText(text).width;
    });
  } else {
    w = ctx.measureText(text).width;
  }
  ctx.restore();
  return w;
}

function fitSize(
  ctx: Ctx,
  text: string,
  weight: number,
  baseSize: number,
  family: string,
  maxWidth: number,
  minSize = 20,
): number {
  let size = baseSize;
  ctx.save();
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && size > minSize) {
    size -= 4;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  ctx.restore();
  return size;
}

const bodyFontCache = new WeakMap<Ctx, string>();
function getBodyFont(ctx: Ctx): string {
  const cached = bodyFontCache.get(ctx);
  if (cached) return cached;
  let fam = "sans-serif";
  if (typeof window !== "undefined" && typeof document !== "undefined") {
    fam = getComputedStyle(document.body).fontFamily || "sans-serif";
  }
  bodyFontCache.set(ctx, fam);
  return fam;
}

type TextOpts = {
  font: string;
  color?: string;
  align?: CanvasTextAlign;
  baseline?: CanvasTextBaseline;
  spacing?: number;
  shadow?: boolean;
  alpha?: number;
};

/** 테마 그림자(어두운 사진=검정, 밝은 사진=흰색)가 붙은 글자 — 폭을 돌려준다 */
function drawText(d: Draw, text: string, x: number, y: number, opts: TextOpts): number {
  const { ctx } = d;
  ctx.save();
  if (opts.alpha != null) ctx.globalAlpha *= opts.alpha;
  ctx.font = opts.font;
  ctx.textAlign = opts.align ?? "center";
  ctx.textBaseline = opts.baseline ?? "alphabetic";
  ctx.fillStyle = opts.color ?? d.fg;
  if (opts.shadow !== false) {
    ctx.shadowColor = d.shadow;
    ctx.shadowBlur = d.theme === "white" ? 16 : 12;
    ctx.shadowOffsetY = d.theme === "white" ? 3 : 0;
  }
  let width = 0;
  if (opts.spacing) {
    tracked(ctx, opts.spacing, () => {
      ctx.fillText(text, x, y);
      width = ctx.measureText(text).width;
    });
  } else {
    ctx.fillText(text, x, y);
    width = ctx.measureText(text).width;
  }
  ctx.restore();
  return width;
}

/** 작은 대문자 라벨 (DISTANCE · PACE · TIME) — 넉넉한 자간 · 옅은 투명도 */
function drawLabel(
  d: Draw,
  text: string,
  x: number,
  y: number,
  opts?: { size?: number; align?: CanvasTextAlign; alpha?: number; spacing?: number; shadow?: boolean },
): void {
  const size = opts?.size ?? 24;
  drawText(d, text, x, y, {
    font: `600 ${size}px ${d.body}`,
    color: alphaFg(d, opts?.alpha ?? 0.7),
    align: opts?.align ?? "left",
    spacing: opts?.spacing ?? Math.round(size * 0.2),
    shadow: opts?.shadow ?? true,
  });
}

function fillBar(d: Draw, x: number, y: number, w: number, h: number, color: string, alpha = 1, r?: number): void {
  const { ctx } = d;
  ctx.save();
  ctx.globalAlpha = alpha;
  roundRectPath(ctx, x, y, w, h, r ?? h / 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

function fillCircle(ctx: Ctx, cx: number, cy: number, r: number, color: string): void {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

/** 얇은 구분선 (1px hairline 느낌) */
function hairline(d: Draw, x1: number, x2: number, y: number, alpha = 0.26, width = 2): void {
  const { ctx } = d;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = d.theme === "white" ? "#FFFFFF" : "#0F172A";
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y);
  ctx.lineTo(x2, y);
  ctx.stroke();
  ctx.restore();
}

/** 포인트 컬러 짧은 강조선 — 절제된 유일한 장식 */
function accentDash(d: Draw, cx: number, y: number, w = 48, h = 4, alpha = 0.95): void {
  fillBar(d, cx - w / 2, y, w, h, d.accent, alpha);
}

/** 아주 작고 절제된 브랜드 마크 */
function drawBrand(
  d: Draw,
  y: number,
  opts?: { x?: number; align?: CanvasTextAlign; size?: number; alpha?: number; shadow?: boolean },
): void {
  const size = opts?.size ?? 24;
  drawText(d, STICKER_BRAND, opts?.x ?? d.W / 2, y, {
    font: `600 ${size}px ${d.body}`,
    color: alphaFg(d, opts?.alpha ?? 0.6),
    align: opts?.align ?? "center",
    spacing: Math.round(size * 0.32),
    shadow: opts?.shadow ?? true,
  });
}

/** 거리 숫자 + 작은 km 단위 — 한 줄, 폭에 맞춰 숫자 크기 자동 축소 */
function drawDistanceValue(
  d: Draw,
  x: number,
  baseline: number,
  opts: {
    valueSize: number;
    unitSize: number;
    align: "left" | "center";
    maxWidth?: number;
    weight?: number;
    alpha?: number;
  },
): number {
  const { ctx } = d;
  const value = d.vm.distance;
  const unit = "km";
  const weight = opts.weight ?? 700;
  const unitW = measure(ctx, unit, `500 ${opts.unitSize}px ${d.body}`);
  const gap = Math.round(opts.valueSize * 0.1);
  const maxValueW = (opts.maxWidth ?? 880) - unitW - gap;
  const size = fitSize(ctx, value, weight, opts.valueSize, d.body, maxValueW, 40);
  const valueW = measure(ctx, value, `${weight} ${size}px ${d.body}`);
  const total = valueW + gap + unitW;
  const startX = opts.align === "center" ? x - total / 2 : x;
  drawText(d, value, startX, baseline, {
    font: `${weight} ${size}px ${d.body}`,
    align: "left",
    alpha: opts.alpha,
  });
  drawText(d, unit, startX + valueW + gap, baseline, {
    font: `500 ${opts.unitSize}px ${d.body}`,
    color: alphaFg(d, 0.82),
    align: "left",
    alpha: opts.alpha,
  });
  return total;
}

type InlineItem = { text: string; weight: number; size: number; color: string; spacing?: number };

/** "16.25 km · 5'21"/km · 1:27:03" 처럼 가운뎃점으로 이어지는 한 줄 — 가운데 정렬 */
function drawInlineRow(
  d: Draw,
  items: InlineItem[],
  cx: number,
  baseline: number,
  opts?: { gap?: number; maxW?: number; shadow?: boolean; dotAlpha?: number },
): void {
  const { ctx } = d;
  const maxW = opts?.maxW ?? 900;
  const shadow = opts?.shadow ?? true;
  const widths = items.map((it) =>
    measure(ctx, it.text, `${it.weight} ${it.size}px ${d.body}`, it.spacing ?? 0),
  );
  const dotSize = Math.round(Math.max(...items.map((i) => i.size)) * 0.56);
  const dotW = measure(ctx, "·", `600 ${dotSize}px ${d.body}`);
  let gap = opts?.gap ?? 20;
  const total = () => widths.reduce((a, b) => a + b, 0) + Math.max(0, items.length - 1) * (dotW + gap * 2);
  while (total() > maxW && gap > 4) gap -= 2;
  let x = cx - total() / 2;
  items.forEach((it, i) => {
    if (i > 0) {
      drawText(d, "·", x + gap + dotW / 2, baseline, {
        font: `600 ${dotSize}px ${d.body}`,
        color: alphaFg(d, opts?.dotAlpha ?? 0.45),
        shadow,
      });
      x += dotW + gap * 2;
    }
    drawText(d, it.text, x, baseline, {
      font: `${it.weight} ${it.size}px ${d.body}`,
      color: it.color,
      align: "left",
      spacing: it.spacing ?? 0,
      shadow,
    });
    x += widths[i];
  });
}

/** 데이터 없음 안내 — 무거운 점선 박스 없이 조용한 문구만 */
function drawQuietNotice(d: Draw, title: string, message: string): void {
  const { ctx } = d;
  const cx = d.W / 2;
  accentDash(d, cx, 946, 48, 4);
  const fit1 = fitSize(ctx, title, 600, 34, d.body, 880, 22);
  drawText(d, title, cx, 1026, { font: `600 ${fit1}px ${d.body}`, spacing: 8 });
  const fit2 = fitSize(ctx, message, 500, 26, d.body, 880, 18);
  drawText(d, message, cx, 1082, { font: `500 ${fit2}px ${d.body}`, color: alphaFg(d, 0.72) });
  drawBrand(d, 1690);
}

/* ── 템플릿 1: 기본 세로형 (좌측 하단 미니멀 스택) ─────────────── */

function drawVertical(d: Draw): void {
  const x = 96;
  const date = d.vm.dateDot;
  drawText(d, date, x, 884, {
    font: `500 26px ${d.body}`,
    color: alphaFg(d, 0.72),
    align: "left",
    spacing: 3,
  });

  drawLabel(d, "DISTANCE", x, 952);
  drawDistanceValue(d, x, 1074, { valueSize: 116, unitSize: 44, align: "left", maxWidth: 760 });

  accentDash(d, x + 28, 1116, 56, 4);

  drawLabel(d, "PACE", x, 1200);
  drawText(d, d.vm.paceText, x, 1268, { font: `600 58px ${d.body}`, align: "left" });

  drawLabel(d, "TIME", x, 1352);
  drawText(d, d.vm.clock, x, 1420, { font: `600 58px ${d.body}`, align: "left" });

  drawBrand(d, 1520, { x, align: "left" });
}

/* ── 템플릿 2: 미니멀 하단 바 (초슬림 1줄 스트립 · 판 없음) ──── */

function drawMinimalBar(d: Draw): void {
  const { ctx } = d;
  const cx = d.W / 2;

  accentDash(d, cx, 1492, 40, 4, 0.95);

  const items: Array<{ label: string; value: string }> = [
    { label: "DISTANCE", value: d.vm.distanceText },
    { label: "PACE", value: d.vm.paceText },
    { label: "TIME", value: d.vm.clock },
  ];
  let valueSize = 46;
  const labelFont = (s: number) => `600 ${Math.round(s * 0.44)}px ${d.body}`;
  const valueFont = (s: number) => `600 ${s}px ${d.body}`;
  const sepW = 2;
  const padX = 34;
  const measureRow = (s: number) => {
    let total = 0;
    for (const it of items) {
      const wv = measure(ctx, it.value, valueFont(s));
      const wl = measure(ctx, it.label, labelFont(s), Math.round(s * 0.1));
      total += Math.max(wv, wl) + padX * 2;
    }
    return total + sepW * (items.length - 1);
  };
  while (measureRow(valueSize) > 920 && valueSize > 26) valueSize -= 2;
  const widths = items.map((it) =>
    Math.max(measure(ctx, it.value, valueFont(valueSize)), measure(ctx, it.label, labelFont(valueSize), Math.round(valueSize * 0.1))) +
    padX * 2,
  );
  const total = widths.reduce((a, b) => a + b, 0) + sepW * (items.length - 1);
  let x = cx - total / 2;
  items.forEach((it, i) => {
    const colCx = x + widths[i] / 2;
    drawText(d, it.label, colCx, 1552, {
      font: labelFont(valueSize),
      color: alphaFg(d, 0.68),
      spacing: Math.round(valueSize * 0.1),
    });
    const vsize = fitSize(ctx, it.value, 600, valueSize, d.body, widths[i] - padX * 2, 24);
    drawText(d, it.value, colCx, 1614, { font: `600 ${vsize}px ${d.body}` });
    x += widths[i];
    if (i < items.length - 1) {
      const sx = x + sepW / 2;
      d.ctx.save();
      d.ctx.globalAlpha = 0.28;
      d.ctx.strokeStyle = d.theme === "white" ? "#FFFFFF" : "#0F172A";
      d.ctx.lineWidth = sepW;
      d.ctx.beginPath();
      d.ctx.moveTo(sx, 1538);
      d.ctx.lineTo(sx, 1616);
      d.ctx.stroke();
      d.ctx.restore();
      x += sepW;
    }
  });

  drawBrand(d, 1688, { size: 22, alpha: 0.58 });
}

/* ── 템플릿 3: 큰 숫자 히어로 (거리 하나만 감성적으로) ───────── */

function drawHeroNumber(d: Draw): void {
  const cx = d.W / 2;
  drawDistanceValue(d, cx, 1016, {
    valueSize: 310,
    unitSize: 72,
    align: "center",
    maxWidth: 940,
    weight: 700,
  });
  accentDash(d, cx, 1068, 64, 5, 0.95);
  const sub = `${d.vm.paceText} · ${d.vm.clock}`;
  drawText(d, sub, cx, 1150, {
    font: `500 44px ${d.body}`,
    color: alphaFg(d, 0.92),
    spacing: 1.5,
  });
  drawBrand(d, 1690, { alpha: 0.56 });
}

/* ── 템플릿 4: 심박 · 강도 포함 (알약 배지 없이 얇은 라인·텍스트) ── */

function drawWithHr(d: Draw): void {
  const { ctx } = d;
  const x = 96;

  drawText(d, d.vm.dateDot, x, 704, {
    font: `500 26px ${d.body}`,
    color: alphaFg(d, 0.72),
    align: "left",
    spacing: 3,
  });
  drawLabel(d, "DISTANCE", x, 768);
  drawDistanceValue(d, x, 884, { valueSize: 104, unitSize: 40, align: "left", maxWidth: 760 });
  accentDash(d, x + 28, 924, 56, 4);

  for (const col of [
    { label: "PACE", value: d.vm.paceText, cx: x },
    { label: "TIME", value: d.vm.clock, cx: 520 },
  ]) {
    drawLabel(d, col.label, col.cx, 1006);
    const size = fitSize(ctx, col.value, 600, 54, d.body, 380, 30);
    drawText(d, col.value, col.cx, 1068, { font: `600 ${size}px ${d.body}`, align: "left" });
  }

  hairline(d, x, d.W - x, 1110, 0.24);

  let y = 1172;
  if (d.vm.zone && d.vm.avgHrText) {
    const zoneText = `${d.vm.zone.label} · ${d.vm.zone.percent}%`;
    fillCircle(ctx, x + 8, y - 10, 7, d.accent);
    drawText(d, zoneText, x + 30, y, {
      font: `600 28px ${d.body}`,
      align: "left",
      spacing: 2.5,
    });
    const hrLine = d.vm.maxHrText
      ? `AVG HR ${d.vm.avgHrText} · ${d.vm.maxHrText}`
      : `AVG HR ${d.vm.avgHrText}`;
    drawText(d, hrLine, x, y + 54, {
      font: `500 29px ${d.body}`,
      color: alphaFg(d, 0.86),
      align: "left",
    });
    y += 108;
  } else {
    drawText(d, STICKER_CANVAS_NO_HR_TITLE, x, y, {
      font: `600 28px ${d.body}`,
      color: alphaFg(d, 0.8),
      align: "left",
      spacing: 4,
    });
    y += 54;
  }
  if (d.vm.extraChips.length > 0) {
    const extra = d.vm.extraChips.join(" · ");
    const extraSize = fitSize(ctx, extra, 500, 28, d.body, d.W - x * 2, 18);
    drawText(d, extra, x, y, {
      font: `500 ${extraSize}px ${d.body}`,
      color: alphaFg(d, 0.7),
      align: "left",
    });
    y += 54;
  }

  drawBrand(d, Math.max(y + 70, 1460), { x, align: "left" });
}

/* ── 템플릿 5: 날짜 · 타입 기록 블록 (판 없이 hairline 으로만) ── */

function drawRecordCard(d: Draw): void {
  const { ctx } = d;
  const x = 96;
  const right = d.W - x;

  // 연도 · 날짜 · 요일
  const year = /^(\d{4})/.exec(d.vm.dateDot)?.[1] ?? "";
  if (year) {
    drawLabel(d, year, x, 724, { size: 24, alpha: 0.64, spacing: 5 });
  }
  drawText(d, d.vm.monthDay, x, 806, {
    font: `600 76px ${d.body}`,
    align: "left",
  });
  const mw = measure(ctx, d.vm.monthDay, `600 76px ${d.body}`);
  drawText(d, d.vm.weekdayFullEn, x + mw + 22, 800, {
    font: `600 26px ${d.body}`,
    color: alphaFg(d, 0.72),
    align: "left",
    spacing: 7,
  });
  // 활동 유형 — 배지 없이 조용한 대문자 텍스트
  const actSize = fitSize(ctx, d.vm.activityLabel, 600, 26, d.body, 360, 16);
  drawText(d, d.vm.activityLabel, right, 760, {
    font: `600 ${actSize}px ${d.body}`,
    color: alphaFg(d, 0.88),
    align: "right",
    spacing: 6,
  });

  hairline(d, x, right, 848, 0.3);

  const cols: Array<{ label: string; value: string; cx: number; maxW: number }> = [
    { label: "DISTANCE", value: d.vm.distanceText, cx: x, maxW: 320 },
    { label: "PACE", value: d.vm.paceText, cx: 456, maxW: 260 },
    { label: "TIME", value: d.vm.clock, cx: 742, maxW: 250 },
  ];
  for (const c of cols) {
    drawLabel(d, c.label, c.cx, 912, { size: 22, alpha: 0.66, spacing: 4.5 });
    const size = fitSize(ctx, c.value, 600, 54, d.body, c.maxW, 28);
    drawText(d, c.value, c.cx, 984, { font: `600 ${size}px ${d.body}`, align: "left" });
  }

  let y = 1048;
  if (d.vm.hasHr && d.vm.avgHrText) {
    const hrLine = d.vm.maxHrText
      ? `AVG HR ${d.vm.avgHrText} · ${d.vm.maxHrText}`
      : `AVG HR ${d.vm.avgHrText}`;
    drawText(d, hrLine, x, y, {
      font: `500 27px ${d.body}`,
      color: alphaFg(d, 0.82),
      align: "left",
    });
    y += 50;
  }
  if (d.vm.extraChips.length > 0) {
    const extra = d.vm.extraChips.join(" · ");
    const extraSize = fitSize(ctx, extra, 500, 26, d.body, right - x, 18);
    drawText(d, extra, x, y, {
      font: `500 ${extraSize}px ${d.body}`,
      color: alphaFg(d, 0.68),
      align: "left",
    });
    y += 50;
  }

  hairline(d, x, right, y + 14, 0.18);
  drawBrand(d, y + 86, { x, align: "left", size: 22, alpha: 0.6 });
}

/* ── 템플릿 6·7: KM Splits · 랩타임 스플릿 ─────────────────── */

function drawSplits(d: Draw, kind: "km" | "lap"): void {
  const { ctx } = d;
  const cx = d.W / 2;
  const splits = kind === "km" ? d.vm.kmSplits : d.vm.lapSplits;
  const title = kind === "km" ? "KM SPLITS" : "LAP SPLITS";

  drawText(d, title, cx, 296, {
    font: `600 30px ${d.body}`,
    color: alphaFg(d, 0.9),
    spacing: 12,
  });
  accentDash(d, cx, 326, 44, 4, 0.95);
  const sub =
    kind === "km"
      ? `${d.vm.distanceText} · ${d.vm.dateShort} · ${d.vm.activityLabel}`
      : `${splits.length > 0 ? `${splits.length} LAPS` : "LAPS"} · ${d.vm.distanceText} · ${d.vm.dateShort}`;
  drawText(d, sub, cx, 384, {
    font: `500 24px ${d.body}`,
    color: alphaFg(d, 0.68),
    spacing: 2,
  });

  if (splits.length === 0) {
    // 데이터가 없으면 가짜 숫자를 만들지 않는다 — 안내 상태만 깔끔하게
    drawQuietNotice(d, STICKER_CANVAS_NO_SPLIT_TITLE, STICKER_CANVAS_NO_SPLIT_SUB);
    return;
  }

  const shown = splits.length > STICKER_SPLIT_MAX_ROWS ? splits.slice(0, STICKER_SPLIT_MAX_ROWS) : splits;
  const hasOverflow = splits.length > STICKER_SPLIT_MAX_ROWS;
  const layout = computeSplitLayout(shown.length, { hasOverflow });
  const { rowH, barH, labelSize, paceSize, startY, overflowNoteY } = layout;

  // 오른쪽 라벨이 길어도(4'08" · 0.05km 등) 막대 끝과 절대 겹치지 않게 실측 폭으로 컬럼을 동적 계산
  const paceFont = `600 ${paceSize}px ${d.body}`;
  const paceStrs = shown.map((s) => splitPaceText(s));
  const maxLabelW = Math.max(...paceStrs.map((t) => measure(ctx, t, paceFont)));
  const cols = computeSplitColumns(maxLabelW);
  const barX = cols.barX;
  const barMaxW = cols.barMaxW;
  const paceX = cols.rightEdge;
  const labelX = barX - 32;

  shown.forEach((s, i) => {
    const cy = startY + i * rowH + rowH / 2;
    const isPartial = s.isPartial;
    // 행 라벨 (1 · LAP 1) — 막대 왼쪽에 우맞춤, 왼쪽 여백(96px) 안에 들어오게 자동 축소
    const lblSize = fitSize(ctx, s.label, 500, labelSize, d.body, labelX - 96, 18);
    drawText(d, s.label, labelX, cy + 1, {
      font: `500 ${lblSize}px ${d.body}`,
      color: alphaFg(d, isPartial ? 0.5 : 0.78),
      align: "right",
      baseline: "middle",
    });
    // 얇은 막대 — 트랙·박스 없이 포인트 컬러 막대만
    const barW = Math.max(barH, (barMaxW * s.barPct) / 100);
    fillBar(d, barX, cy - barH / 2, Math.min(barW, barMaxW), barH, d.accent, isPartial ? 0.42 : 0.94, barH / 2);
    // 페이스 — 오른쪽 정렬, 가장 긴 라벨도 막대 끝에서 32px 이상 떨어짐
    const paceStr = paceStrs[i];
    drawText(d, paceStr, paceX, cy + 1, {
      font: paceFont,
      color: alphaFg(d, isPartial ? 0.55 : 0.94),
      align: "right",
      baseline: "middle",
    });
  });

  if (hasOverflow && overflowNoteY != null) {
    drawText(d, `… +${splits.length - STICKER_SPLIT_MAX_ROWS} LAPS`, cx, overflowNoteY, {
      font: `500 24px ${d.body}`,
      color: alphaFg(d, 0.62),
    });
  }
  drawBrand(d, 1690, { alpha: 0.56 });
}

/* ── 템플릿 8: GPS 코스 라인 (지도 없이 코스 선만) ─────────── */

/** 코스 선이 놓이는 세로 영역 */
const ROUTE_AREA = { x: 120, y: 360, w: 840, h: 900 } as const;

function strokeRoutePath(ctx: Ctx, pts: Array<{ x: number; y: number }>): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

function drawRoute(d: Draw): void {
  const { ctx } = d;

  const shape = projectStickerRoute(d.vm.routePoints, ROUTE_AREA);
  if (!shape) {
    // 트레드밀·좌표 없는 기록 → 가짜 코스를 만들지 않고 안내 상태만
    drawQuietNotice(d, STICKER_CANVAS_NO_ROUTE_TITLE, STICKER_CANVAS_NO_ROUTE_SUB);
    return;
  }

  const pts = shape.points;
  const lineShadow = d.theme === "white" ? "rgba(2,6,23,0.42)" : "rgba(15,23,42,0.28)";
  const halo = d.theme === "white" ? "rgba(2,6,23,0.34)" : "rgba(255,255,255,0.9)";

  // 얇고 유려한 코스 선 — 과한 네온 글로우 없이 아주 얇은 헤일로만
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.globalAlpha = 0.55;
  ctx.strokeStyle = halo;
  ctx.lineWidth = 19;
  strokeRoutePath(ctx, pts);
  ctx.restore();

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = lineShadow;
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.strokeStyle = d.accent;
  ctx.lineWidth = 11;
  strokeRoutePath(ctx, pts);
  ctx.restore();

  // 출발점 — 작은 빈 링 · 도착점 — 작은 점
  const start = pts[0];
  const end = pts[pts.length - 1];
  ctx.save();
  ctx.beginPath();
  ctx.arc(start.x, start.y, 12, 0, Math.PI * 2);
  ctx.strokeStyle = halo;
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.strokeStyle = d.accent;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.shadowColor = lineShadow;
  ctx.shadowBlur = 8;
  fillCircle(ctx, end.x, end.y, 11, halo);
  fillCircle(ctx, end.x, end.y, 8, d.accent);
  ctx.restore();

  // 바로 아래 감성적인 1줄: 16.25 km · 5'21"/km · 1:27:03
  drawInlineRow(
    d,
    [
      { text: d.vm.distanceText, weight: 600, size: 46, color: d.fg },
      { text: d.vm.paceText, weight: 500, size: 42, color: alphaFg(d, 0.9) },
      { text: d.vm.clock, weight: 500, size: 42, color: alphaFg(d, 0.9) },
    ],
    d.W / 2,
    1368,
    { gap: 18, maxW: 900 },
  );
  drawText(d, d.vm.dateDot, d.W / 2, 1424, {
    font: `500 24px ${d.body}`,
    color: alphaFg(d, 0.62),
    spacing: 3,
  });

  drawBrand(d, 1690, { alpha: 0.55 });
}

/* ── 템플릿 9: 지도 + 기록 카드 (포스터 · 실제 지도 타일) ──────── */

type StickerTileEntry = {
  status: "loading" | "loaded" | "error";
  img: HTMLImageElement | null;
  promise: Promise<void>;
};

/** 타일 캐시 — 같은 URL 은 다시 요청하지 않고, 로드 실패도 기억해 같은 실패를 반복하지 않는다 */
const stickerTileCache = new Map<string, StickerTileEntry>();

function ensureStickerTile(url: string): StickerTileEntry {
  const hit = stickerTileCache.get(url);
  if (hit) return hit;
  const entry: StickerTileEntry = { status: "loading", img: null, promise: Promise.resolve() };
  entry.promise = new Promise<void>((resolve) => {
    if (typeof Image === "undefined") {
      entry.status = "error";
      resolve();
      return;
    }
    const img = new Image();
    // Canvas 가 오염되어 저장(toBlob)이 막히지 않도록 CORS 요청 — 허용하지 않으면 onerror → 폴백 배경이 대신한다
    img.crossOrigin = "anonymous";
    img.onload = () => {
      entry.img = img;
      entry.status = img.naturalWidth > 0 ? "loaded" : "error";
      resolve();
    };
    img.onerror = () => {
      entry.status = "error";
      resolve();
    };
    img.src = url;
  });
  stickerTileCache.set(url, entry);
  return entry;
}

/** 지도 포스터 타일을 미리 불러온다 — 성공·실패 무관하게 모두 끝나면 resolve(실패 타일은 폴백 배경) */
export function preloadRunStickerMap(options: Pick<RunStickerRenderOptions, "record" | "theme">): Promise<void> {
  const layout = computeStickerMapLayout(options.record.routePoints, options.theme);
  if (!layout) return Promise.resolve();
  return Promise.all(layout.tiles.map((t) => ensureStickerTile(t.url).promise)).then(() => undefined);
}

/** 지도 타일이 없거나 실패했을 때의 폴백 — 테마에 맞는 그라데이션 + 미세 격자 + 은은한 블루 글로우 */
function paintMapFallback(d: Draw): void {
  const { ctx } = d;
  const W = d.W;
  const H = d.H;
  const g = ctx.createLinearGradient(0, 0, W, H);
  if (d.theme === "white") {
    g.addColorStop(0, "#0B1324");
    g.addColorStop(0.5, "#14233F");
    g.addColorStop(1, "#0A101E");
  } else {
    g.addColorStop(0, "#F5F9FF");
    g.addColorStop(0.5, "#E4EDFB");
    g.addColorStop(1, "#F2F6FD");
  }
  ctx.save();
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // 미세 그리드 — 지도 도면 느낌의 여백
  const step = 120;
  ctx.strokeStyle = d.theme === "white" ? "rgba(148,163,184,0.10)" : "rgba(37,99,235,0.09)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = step / 2; x < W; x += step) {
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
  }
  for (let y = step / 2; y < H; y += step) {
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  ctx.stroke();

  const radial = ctx.createRadialGradient(W / 2, H * 0.48, 60, W / 2, H * 0.48, 720);
  radial.addColorStop(0, d.theme === "white" ? "rgba(37,99,235,0.22)" : "rgba(37,99,235,0.10)");
  radial.addColorStop(1, "rgba(37,99,235,0)");
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function drawMapPoster(d: Draw): void {
  const { ctx } = d;
  const W = d.W;
  const H = d.H;
  const cx = W / 2;
  const pad = 72;

  // 0) 폴백 배경 먼저 — 타일이 로드되면 위에 덮이고, 로딩 중·실패(CORS)·타일 없음에도 절대 깨지지 않는다
  paintMapFallback(d);

  const layout = computeStickerMapLayout(d.vm.routePoints, d.theme);
  if (!layout) {
    // 트레드밀·좌표 없는 기록 → 가짜 지도를 만들지 않고 안내 상태만
    drawQuietNotice(d, STICKER_CANVAS_NO_MAP_TITLE, STICKER_CANVAS_NO_MAP_SUB);
    return;
  }

  // 1) 로드된 지도 타일 — 이음매가 생기지 않게 픽셀 경계로 정렬해 그린다
  //    화이트 글자 테마는 OSM 타일을 잉크 인버전 필터로 다크 맵으로 바꿔 그린다 (블랙 글자 = 라이트 맵 원본)
  ctx.save();
  if (d.theme === "white") ctx.filter = STICKER_MAP_DARK_FILTER;
  for (const t of layout.tiles) {
    const entry = stickerTileCache.get(t.url);
    if (!entry || entry.status !== "loaded" || !entry.img) continue;
    const x0 = Math.floor(t.dx);
    const y0 = Math.floor(t.dy);
    const x1 = Math.ceil(t.dx + layout.tileSize);
    const y1 = Math.ceil(t.dy + layout.tileSize);
    ctx.drawImage(entry.img, x0, y0, x1 - x0, y1 - y0);
  }
  ctx.restore();

  // 2) 상단·하단 가독성 그라데이션 — 미니멀 헤더·스탯을 위한 은은한 페이드
  const topFade = ctx.createLinearGradient(0, 0, 0, 420);
  topFade.addColorStop(0, d.theme === "white" ? "rgba(2,6,23,0.82)" : "rgba(248,250,255,0.92)");
  topFade.addColorStop(1, d.theme === "white" ? "rgba(2,6,23,0)" : "rgba(248,250,255,0)");
  ctx.fillStyle = topFade;
  ctx.fillRect(0, 0, W, 420);
  const botFade = ctx.createLinearGradient(0, 1160, 0, H);
  botFade.addColorStop(0, d.theme === "white" ? "rgba(2,6,23,0)" : "rgba(248,250,255,0)");
  botFade.addColorStop(0.55, d.theme === "white" ? "rgba(2,6,23,0.58)" : "rgba(248,250,255,0.8)");
  botFade.addColorStop(1, d.theme === "white" ? "rgba(2,6,23,0.95)" : "rgba(248,250,255,0.97)");
  ctx.fillStyle = botFade;
  ctx.fillRect(0, 1160, W, H - 1160);

  // 3) 상단 — 작은 날짜 · 활동 유형 · 절제된 CREWONE · 얇은 존 텍스트
  drawText(d, d.vm.dateDot, pad, 112, {
    font: `500 24px ${d.body}`,
    color: alphaFg(d, 0.78),
    align: "left",
    spacing: 2.5,
  });
  const actSize = fitSize(ctx, d.vm.activityLabel, 600, 34, d.body, 560, 22);
  drawText(d, d.vm.activityLabel, pad, 166, {
    font: `600 ${actSize}px ${d.body}`,
    color: alphaFg(d, 0.95),
    align: "left",
    spacing: 6,
  });
  drawBrand(d, 112, { x: W - pad, align: "right", size: 22, alpha: 0.72 });
  if (d.vm.zone && d.vm.avgHrText) {
    const zoneLabel = `${d.vm.zone.label} · ${d.vm.zone.percent}%`;
    const zFont = `600 23px ${d.body}`;
    const tw = measure(ctx, zoneLabel, zFont, 2);
    drawText(d, zoneLabel, W - pad, 164, {
      font: zFont,
      color: alphaFg(d, 0.9),
      align: "right",
      spacing: 2,
    });
    fillCircle(ctx, W - pad - tw - 16, 156, 6, d.accent);
  }

  // 4) 코스 — 얇은 헤일로 + 크루원 포인트 컬러 본선 (과한 글로우 없이)
  const pts = layout.points;
  const halo = d.theme === "white" ? "rgba(226,232,240,0.85)" : "rgba(255,255,255,0.96)";
  const lineShadow = d.theme === "white" ? "rgba(2,6,23,0.55)" : "rgba(15,23,42,0.3)";

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = halo;
  ctx.lineWidth = 19;
  strokeRoutePath(ctx, pts);
  ctx.restore();

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = lineShadow;
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  ctx.strokeStyle = d.accent;
  ctx.lineWidth = 10;
  strokeRoutePath(ctx, pts);
  ctx.restore();

  // 출발점 — 작은 빈 링, 도착점 — 작은 점
  const start = pts[0];
  const end = pts[pts.length - 1];
  ctx.save();
  ctx.beginPath();
  ctx.arc(start.x, start.y, 12, 0, Math.PI * 2);
  ctx.strokeStyle = halo;
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.strokeStyle = d.accent;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.shadowColor = lineShadow;
  ctx.shadowBlur = 8;
  fillCircle(ctx, end.x, end.y, 11, halo);
  fillCircle(ctx, end.x, end.y, 8, d.accent);
  ctx.restore();

  // 5) 하단 스탯 — 무거운 유리 박스 없이 hairline + 조용한 타이포
  hairline(d, pad, W - pad, 1500, 0.3);
  const stats: Array<{ label: string; value: string }> = [
    { label: "DISTANCE", value: d.vm.distanceText },
    { label: "AVG PACE", value: d.vm.paceText },
    { label: "TIME", value: d.vm.clock },
  ];
  const colW = (W - pad * 2) / stats.length;
  stats.forEach((s, i) => {
    const colCx = pad + colW * i + colW / 2;
    drawLabel(d, s.label, colCx, 1556, { size: 22, align: "center", alpha: 0.68, spacing: 4.5 });
    const size = fitSize(ctx, s.value, 600, 48, d.body, colW - 24, 26);
    drawText(d, s.value, colCx, 1626, { font: `600 ${size}px ${d.body}` });
  });

  if (d.vm.extraLine) {
    const extraSize = fitSize(ctx, d.vm.extraLine, 500, 24, d.body, W - pad * 2, 18);
    drawText(d, d.vm.extraLine, cx, 1702, {
      font: `500 ${extraSize}px ${d.body}`,
      color: alphaFg(d, 0.72),
    });
  }

  // 6) 지도 타일 크레딧 — 아주 작고 단정하게
  drawText(d, STICKER_MAP_ATTRIBUTION, cx, 1868, {
    font: `500 18px ${d.body}`,
    color: alphaFg(d, 0.55),
    spacing: 1,
    shadow: false,
  });
}

/* ── 메인 렌더 ─────────────────────────────────────────────── */

export function renderRunSticker(canvas: HTMLCanvasElement, options: RunStickerRenderOptions): void {
  const W = STICKER_WIDTH;
  const H = STICKER_HEIGHT;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  const theme = stickerThemeById(options.theme);
  const accent = stickerAccentById(options.accent);
  const vm = buildStickerViewModel(options.record, { hrMax: options.hrMax ?? 175 });
  const d: Draw = {
    ctx,
    W,
    H,
    vm,
    body: getBodyFont(ctx),
    fg: theme.color,
    sub: theme.subColor,
    shadow: theme.shadow,
    panel: theme.panel,
    panelStroke: theme.panelStroke,
    accent: accent.color,
    onAccent: accent.onColor,
    theme: options.theme,
  };

  switch (options.template) {
    case "vertical":
      drawVertical(d);
      break;
    case "minimalBar":
      drawMinimalBar(d);
      break;
    case "heroNumber":
      drawHeroNumber(d);
      break;
    case "withHr":
      drawWithHr(d);
      break;
    case "recordCard":
      drawRecordCard(d);
      break;
    case "kmSplits":
      drawSplits(d, "km");
      break;
    case "lapSplits":
      drawSplits(d, "lap");
      break;
    case "route":
      drawRoute(d);
      break;
    case "mapPoster":
      drawMapPoster(d);
      break;
    default:
      drawVertical(d);
      break;
  }
  ctx.restore();
}

export function canvasToStickerPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG 생성에 실패했습니다."));
    }, "image/png");
  });
}
