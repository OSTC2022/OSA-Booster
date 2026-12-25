/**
 * 크루원 투명 PNG 오버레이 스티커 — 순수 Canvas 2D 렌더러 (클라이언트 전용, React 무관)
 *
 *  · 1080×1920(인스타 스토리 9:16) 캔버스를 완전히 지우고(clearRect) 글자·막대·배지·코스 선만 그린다 → 배경 α=0.
 *  · 사진 위에 얹는 스티커라서 사진·그라데이션 배경을 절대 칠하지 않는다.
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
  computeSplitLayout,
  computeStickerMapLayout,
  projectStickerRoute,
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
};

/** 테마 그림자(어두운 사진=검정, 밝은 사진=흰색)가 붙은 글자 — 폭을 돌려준다 */
function drawText(d: Draw, text: string, x: number, y: number, opts: TextOpts): number {
  const { ctx } = d;
  ctx.save();
  ctx.font = opts.font;
  ctx.textAlign = opts.align ?? "center";
  ctx.textBaseline = opts.baseline ?? "alphabetic";
  ctx.fillStyle = opts.color ?? d.fg;
  if (opts.shadow !== false) {
    ctx.shadowColor = d.shadow;
    ctx.shadowBlur = d.theme === "white" ? 22 : 16;
    ctx.shadowOffsetY = d.theme === "white" ? 5 : 0;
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

function fillBar(d: Draw, x: number, y: number, w: number, h: number, color: string, alpha = 1): void {
  const { ctx } = d;
  ctx.save();
  ctx.globalAlpha = alpha;
  roundRectPath(ctx, x, y, w, h, h / 2);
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

function drawPill(
  d: Draw,
  text: string,
  cx: number,
  cy: number,
  opts: { font: string; fill: string; color: string; h?: number; padX?: number; stroke?: string },
): number {
  const { ctx } = d;
  const h = opts.h ?? 58;
  const padX = opts.padX ?? 30;
  ctx.save();
  ctx.font = opts.font;
  const textW = ctx.measureText(text).width;
  ctx.restore();
  const w = Math.min(d.W - 80, textW + padX * 2);
  ctx.save();
  roundRectPath(ctx, cx - w / 2, cy - h / 2, w, h, h / 2);
  ctx.fillStyle = opts.fill;
  ctx.fill();
  if (opts.stroke) {
    ctx.lineWidth = 3;
    ctx.strokeStyle = opts.stroke;
    ctx.stroke();
  }
  ctx.font = opts.font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = opts.color;
  ctx.fillText(text, cx, cy + 2);
  ctx.restore();
  return w;
}

function drawBrand(d: Draw, y: number, opts?: { x?: number; align?: CanvasTextAlign; color?: string; size?: number }): void {
  drawText(d, STICKER_BRAND, opts?.x ?? d.W / 2, y, {
    font: `800 ${opts?.size ?? 34}px ${d.body}`,
    color: opts?.color ?? d.sub,
    align: opts?.align ?? "center",
    spacing: 12,
  });
}

/** 초대형 거리 숫자 + km 단위 — 한 줄 가운데 정렬, 폭에 맞춰 자동 축소 */
function drawDistanceHero(d: Draw, baseline: number, baseSize: number, unitSize: number, maxWidth: number): void {
  const { ctx } = d;
  const value = d.vm.distance;
  const unit = "km";
  ctx.save();
  ctx.font = `800 ${unitSize}px ${d.body}`;
  const unitW = ctx.measureText(unit).width;
  ctx.restore();
  const gap = Math.round(unitSize * 0.28);
  const size = fitSize(ctx, value, 900, baseSize, d.body, maxWidth - unitW - gap, 56);
  ctx.save();
  ctx.font = `900 ${size}px ${d.body}`;
  const valueW = ctx.measureText(value).width;
  ctx.restore();
  const total = valueW + gap + unitW;
  const startX = d.W / 2 - total / 2;
  drawText(d, value, startX, baseline, { font: `900 ${size}px ${d.body}`, align: "left" });
  drawText(d, unit, startX + valueW + gap, baseline, { font: `800 ${unitSize}px ${d.body}`, align: "left" });
}

/* ── 템플릿 1: 기본 세로형 ─────────────────────────────────── */

function drawVertical(d: Draw): void {
  const cx = d.W / 2;
  drawText(d, `${d.vm.dateDot} · ${d.vm.activityLabel}`, cx, 744, {
    font: `800 30px ${d.body}`,
    color: d.sub,
    spacing: 2,
  });
  drawDistanceHero(d, 1000, 250, 64, 900);
  fillBar(d, cx - 60, 1034, 120, 12, d.accent);

  drawText(d, "PACE", cx - 192, 1128, { font: `700 26px ${d.body}`, color: d.sub, spacing: 3 });
  drawText(d, d.vm.paceText, cx - 192, 1196, { font: `900 52px ${d.body}` });
  drawText(d, "TIME", cx + 192, 1128, { font: `700 26px ${d.body}`, color: d.sub, spacing: 3 });
  drawText(d, d.vm.clock, cx + 192, 1196, { font: `900 52px ${d.body}` });

  drawBrand(d, 1500);
}

/* ── 템플릿 2: 미니멀 하단 바 ──────────────────────────────── */

function drawMinimalBar(d: Draw): void {
  const { ctx } = d;
  const x = 54;
  const y = 1528;
  const w = 972;
  const h = 120;
  ctx.save();
  ctx.shadowColor = d.theme === "white" ? "rgba(2,6,23,0.35)" : "rgba(2,6,23,0.18)";
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 8;
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = d.panel;
  ctx.fill();
  ctx.restore();

  fillCircle(ctx, x + 58, y + h / 2, 11, d.accent);

  const main = `${d.vm.distanceText} · ${d.vm.pace} · ${d.vm.clock}`;
  const brandLeft = x + w - 46 - 176;
  const maxMainW = Math.max(200, brandLeft - (x + 88) - 18);
  const size = fitSize(ctx, main, 900, 40, d.body, maxMainW, 22);
  drawText(d, main, x + 88, y + h / 2 + 1, {
    font: `900 ${size}px ${d.body}`,
    align: "left",
    baseline: "middle",
    shadow: false,
  });
  drawText(d, STICKER_BRAND, x + w - 46, y + h / 2 + 1, {
    font: `800 22px ${d.body}`,
    color: d.sub,
    align: "right",
    baseline: "middle",
    spacing: 5,
    shadow: false,
  });
}

/* ── 템플릿 3: 큰 숫자 히어로 ──────────────────────────────── */

function drawHeroNumber(d: Draw): void {
  const cx = d.W / 2;
  drawText(d, d.vm.dateDot, cx, 620, { font: `800 32px ${d.body}`, color: d.sub, spacing: 4 });
  drawDistanceHero(d, 1040, 420, 96, 940);
  fillBar(d, cx - 80, 1082, 160, 14, d.accent);
  drawText(d, `PACE ${d.vm.paceText} · ${d.vm.clock}`, cx, 1190, { font: `800 46px ${d.body}` });
  drawText(d, d.vm.activityLabel, cx, 1256, { font: `700 30px ${d.body}`, color: d.sub, spacing: 2 });
  drawBrand(d, 1500);
}

/* ── 템플릿 4: 심박 · 강도 포함 ─────────────────────────────── */

function drawWithHr(d: Draw): void {
  const { ctx } = d;
  const cx = d.W / 2;
  drawText(d, `${d.vm.dateDot} · ${d.vm.activityLabel}`, cx, 620, {
    font: `800 30px ${d.body}`,
    color: d.sub,
    spacing: 2,
  });
  drawDistanceHero(d, 872, 220, 60, 900);
  fillBar(d, cx - 54, 906, 108, 12, d.accent);

  drawText(d, "PACE", cx - 192, 996, { font: `700 26px ${d.body}`, color: d.sub, spacing: 3 });
  drawText(d, d.vm.paceText, cx - 192, 1062, { font: `900 52px ${d.body}` });
  drawText(d, "TIME", cx + 192, 996, { font: `700 26px ${d.body}`, color: d.sub, spacing: 3 });
  drawText(d, d.vm.clock, cx + 192, 1062, { font: `900 52px ${d.body}` });

  if (d.vm.zone && d.vm.avgHrText) {
    drawPill(d, `${d.vm.zone.label} · ${d.vm.zone.percent}%`, cx, 1176, {
      font: `800 30px ${d.body}`,
      fill: d.accent,
      color: d.onAccent,
      h: 62,
      padX: 34,
    });
    const hrLine = d.vm.maxHrText
      ? `AVG HR ${d.vm.avgHrText} · ${d.vm.maxHrText}`
      : `AVG HR ${d.vm.avgHrText}`;
    drawText(d, hrLine, cx, 1256, { font: `800 34px ${d.body}` });
  } else {
    drawPill(d, STICKER_CANVAS_NO_HR_TITLE, cx, 1196, {
      font: `800 30px ${d.body}`,
      fill: d.panel,
      color: d.fg,
      h: 62,
      padX: 34,
      stroke: d.panelStroke,
    });
  }
  // 케이던스 · 칼로리 · ↑오르막 / ↓내리막 — 값이 있는 것만 깔끔하게 한 줄 (트레드밀에서도 표시)
  if (d.vm.extraChips.length > 0) {
    const extra = d.vm.extraChips.join(" · ");
    const extraSize = fitSize(ctx, extra, 700, 30, d.body, 920, 20);
    drawText(d, extra, cx, 1326, { font: `700 ${extraSize}px ${d.body}`, color: d.sub });
  }
  drawBrand(d, 1500);
}

/* ── 템플릿 5: 날짜 · 타입 기록 카드 ──────────────────────── */

function drawRecordCard(d: Draw): void {
  const { ctx } = d;
  const x = 84;
  const y = 556;
  const w = 912;
  const h = 760;
  const r = 56;

  ctx.save();
  ctx.shadowColor = d.theme === "white" ? "rgba(2,6,23,0.35)" : "rgba(2,6,23,0.18)";
  ctx.shadowBlur = 30;
  ctx.shadowOffsetY = 10;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fillStyle = d.panel;
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  ctx.lineWidth = 3;
  ctx.strokeStyle = d.panelStroke;
  ctx.stroke();
  ctx.restore();

  const pad = 58;

  // 큰 날짜 12.22 + 요일
  const dateSize = 96;
  drawText(d, d.vm.monthDay, x + pad, y + 152, {
    font: `900 ${dateSize}px ${d.body}`,
    align: "left",
    shadow: false,
  });
  ctx.save();
  ctx.font = `900 ${dateSize}px ${d.body}`;
  const dateW = ctx.measureText(d.vm.monthDay).width;
  ctx.restore();
  drawText(d, d.vm.weekdayFullEn, x + pad + dateW + 22, y + 144, {
    font: `800 40px ${d.body}`,
    color: d.sub,
    align: "left",
    shadow: false,
  });

  // 활동 유형 배지 (러닝/트레드밀)
  const pillFont = `800 28px ${d.body}`;
  ctx.save();
  ctx.font = pillFont;
  const pillW = Math.min(430, ctx.measureText(d.vm.activityLabel).width + 52);
  ctx.restore();
  drawPill(d, d.vm.activityLabel, x + w - pad - pillW / 2, y + 98, {
    font: pillFont,
    fill: d.accent,
    color: d.onAccent,
    h: 52,
    padX: 26,
  });

  // 구분선
  ctx.save();
  ctx.strokeStyle = d.panelStroke;
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.moveTo(x + pad, y + 230);
  ctx.lineTo(x + w - pad, y + 230);
  ctx.stroke();
  ctx.restore();

  // 핵심 수치 3칸
  const cols: { label: string; value: string; dx: number; maxW: number }[] = [
    { label: "DISTANCE", value: d.vm.distanceText, dx: 0, maxW: 280 },
    { label: "PACE", value: d.vm.paceText, dx: 292, maxW: 250 },
    { label: "TIME", value: d.vm.clock, dx: 566, maxW: 230 },
  ];
  for (const c of cols) {
    drawText(d, c.label, x + pad + c.dx, y + 320, {
      font: `700 26px ${d.body}`,
      color: d.sub,
      align: "left",
      spacing: 2,
      shadow: false,
    });
    const size = fitSize(ctx, c.value, 900, 52, d.body, c.maxW, 26);
    drawText(d, c.value, x + pad + c.dx, y + 396, {
      font: `900 ${size}px ${d.body}`,
      align: "left",
      shadow: false,
    });
  }

  if (d.vm.hasHr && d.vm.avgHrText) {
    const hrLine = d.vm.maxHrText
      ? `AVG HR ${d.vm.avgHrText} · ${d.vm.maxHrText}`
      : `AVG HR ${d.vm.avgHrText}`;
    drawText(d, hrLine, x + pad, y + 506, {
      font: `800 30px ${d.body}`,
      color: d.sub,
      align: "left",
      shadow: false,
    });
  }

  drawBrand(d, y + h - 54, { x: x + w - pad, align: "right", size: 26, color: d.sub });
}

/* ── 공통: 데이터 없음 안내 박스 ───────────────────────────── */

/** 투명 배경 위 점선 안내 박스 — 스플릿·GPS 코스 공용 */
function drawNoticeBox(d: Draw, title: string, message: string): void {
  const { ctx } = d;
  const cx = d.W / 2;
  const bx = 90;
  const by = 740;
  const bw = 900;
  const bh = 360;
  ctx.save();
  roundRectPath(ctx, bx, by, bw, bh, 44);
  ctx.fillStyle = d.panel;
  ctx.fill();
  ctx.setLineDash([16, 12]);
  ctx.lineWidth = 4;
  ctx.strokeStyle = d.panelStroke;
  ctx.stroke();
  ctx.restore();
  fillBar(d, cx - 36, by + 74, 72, 10, d.accent);
  const fit1 = fitSize(ctx, title, 800, 40, d.body, bw - 90, 24);
  drawText(d, title, cx, by + 182, { font: `800 ${fit1}px ${d.body}`, shadow: false });
  const fit2 = fitSize(ctx, message, 700, 28, d.body, bw - 90, 18);
  drawText(d, message, cx, by + 246, { font: `700 ${fit2}px ${d.body}`, color: d.sub, shadow: false });
  drawBrand(d, 1600);
}

/* ── 템플릿 6·7: KM Splits · 랩타임 스플릿 ─────────────────── */

function drawSplits(d: Draw, kind: "km" | "lap"): void {
  const cx = d.W / 2;
  const splits = kind === "km" ? d.vm.kmSplits : d.vm.lapSplits;
  const title = kind === "km" ? "KM SPLITS" : "LAP SPLITS";

  drawText(d, title, cx, 300, { font: `900 48px ${d.body}`, spacing: 10 });
  fillBar(d, cx - 70, 330, 140, 10, d.accent);
  const sub =
    kind === "km"
      ? `${d.vm.distanceText} · ${d.vm.dateShort} · ${d.vm.activityLabel}`
      : `${splits.length > 0 ? `${splits.length} LAPS` : "LAPS"} · ${d.vm.distanceText} · ${d.vm.dateShort}`;
  drawText(d, sub, cx, 400, { font: `800 30px ${d.body}`, color: d.sub, spacing: 1 });

  if (splits.length === 0) {
    // 데이터가 없으면 가짜 숫자를 만들지 않는다 — 안내 상태만 깔끔하게
    drawNoticeBox(d, STICKER_CANVAS_NO_SPLIT_TITLE, STICKER_CANVAS_NO_SPLIT_SUB);
    return;
  }

  const shown = splits.length > STICKER_SPLIT_MAX_ROWS ? splits.slice(0, STICKER_SPLIT_MAX_ROWS) : splits;
  // 막대 간격을 좁혀(행 피치 ≈33% 축소) 블록 전체를 제목과 로고 사이 세로 중앙에 모은다
  const hasOverflow = splits.length > STICKER_SPLIT_MAX_ROWS;
  const layout = computeSplitLayout(shown.length, { hasOverflow });
  const { rowH, barH, labelSize, paceSize, startY, overflowNoteY } = layout;
  const barX = 236;
  const barMaxW = 584; // 236 → 820
  const trackColor = d.theme === "white" ? "#FFFFFF" : "#0F172A";

  shown.forEach((s, i) => {
    const cy = startY + i * rowH + rowH / 2;
    const isPartial = s.isPartial;
    // 행 라벨 (1 · 1랩)
    drawText(d, s.label, barX - 34, cy + 2, {
      font: `800 ${labelSize}px ${d.body}`,
      color: isPartial ? d.sub : d.fg,
      align: "right",
      baseline: "middle",
    });
    // 트랙 + 막대
    fillBar(d, barX, cy - barH / 2, barMaxW, barH, trackColor, d.theme === "white" ? 0.16 : 0.12);
    fillBar(d, barX, cy - barH / 2, Math.max(barH, (barMaxW * s.barPct) / 100), barH, d.accent, isPartial ? 0.62 : 1);
    // 페이스
    const paceStr = isPartial ? `${s.paceLabel} · ${s.distanceKm}km` : s.paceLabel;
    drawText(d, paceStr, 1012, cy + 2, {
      font: `800 ${paceSize}px ${d.body}`,
      color: isPartial ? d.sub : d.fg,
      align: "right",
      baseline: "middle",
    });
  });

  if (hasOverflow && overflowNoteY != null) {
    drawText(d, `… +${splits.length - STICKER_SPLIT_MAX_ROWS} LAPS`, cx, overflowNoteY, {
      font: `700 26px ${d.body}`,
      color: d.sub,
    });
  }
  drawBrand(d, 1672);
}

/* ── 템플릿 8: GPS 코스 라인 (지도 없이 코스 선만) ─────────── */

/** 코스 선이 놓이는 세로 영역 — 상단 부제(y≈400) 아래 · 하단 CREWONE(y≈1600) 위 */
const ROUTE_AREA = { x: 110, y: 470, w: 860, h: 980 } as const;

function strokeRoutePath(ctx: Ctx, pts: Array<{ x: number; y: number }>): void {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i += 1) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

function drawRoute(d: Draw): void {
  const { ctx } = d;
  const cx = d.W / 2;

  drawText(d, "GPS COURSE", cx, 300, { font: `900 48px ${d.body}`, spacing: 10 });
  fillBar(d, cx - 70, 330, 140, 10, d.accent);
  const sub = `${d.vm.distanceText} · ${d.vm.pace} · ${d.vm.dateShort}`;
  drawText(d, sub, cx, 400, { font: `800 30px ${d.body}`, color: d.sub, spacing: 1 });

  const shape = projectStickerRoute(d.vm.routePoints, ROUTE_AREA);
  if (!shape) {
    // 트레드밀·좌표 없는 기록 → 가짜 코스를 만들지 않고 안내 상태만
    drawNoticeBox(d, STICKER_CANVAS_NO_ROUTE_TITLE, STICKER_CANVAS_NO_ROUTE_SUB);
    return;
  }

  const pts = shape.points;
  // 코스 선이 어떤 사진 위에서도 또렷하게 보이도록 테마 대비 외곽(헤일로)을 먼저 깐다
  const halo = d.theme === "white" ? "rgba(2,6,23,0.42)" : "rgba(255,255,255,0.92)";
  const lineShadow = d.theme === "white" ? "rgba(2,6,23,0.55)" : "rgba(15,23,42,0.32)";

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = halo;
  ctx.lineWidth = 34;
  strokeRoutePath(ctx, pts);
  ctx.restore();

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = lineShadow;
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 5;
  ctx.strokeStyle = d.accent;
  ctx.lineWidth = 18;
  strokeRoutePath(ctx, pts);
  ctx.restore();

  // 출발점 — 속이 빈 원(링), 도착점 — 포인트 컬러를 채운 원
  const start = pts[0];
  const end = pts[pts.length - 1];
  ctx.save();
  ctx.shadowColor = lineShadow;
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.arc(start.x, start.y, 22, 0, Math.PI * 2);
  ctx.strokeStyle = halo;
  ctx.lineWidth = 28;
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(start.x, start.y, 22, 0, Math.PI * 2);
  ctx.strokeStyle = d.accent;
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.shadowColor = lineShadow;
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  fillCircle(ctx, end.x, end.y, 25, halo);
  fillCircle(ctx, end.x, end.y, 17, d.accent);
  ctx.restore();

  drawBrand(d, 1600);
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

  // 0) 폴백 배경 먼저 — 타일이 로드되면 위에 덮이고, 로딩 중·실패(CORS)·타일 없음에도 절대 깨지지 않는다
  paintMapFallback(d);

  const layout = computeStickerMapLayout(d.vm.routePoints, d.theme);
  if (!layout) {
    // 트레드밀·좌표 없는 기록 → 가짜 지도를 만들지 않고 안내 상태만
    drawNoticeBox(d, STICKER_CANVAS_NO_MAP_TITLE, STICKER_CANVAS_NO_MAP_SUB);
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

  // 2) 상단·하단 가독성 그라데이션
  const topFade = ctx.createLinearGradient(0, 0, 0, 560);
  topFade.addColorStop(0, d.theme === "white" ? "rgba(2,6,23,0.86)" : "rgba(248,250,255,0.94)");
  topFade.addColorStop(1, d.theme === "white" ? "rgba(2,6,23,0)" : "rgba(248,250,255,0)");
  ctx.fillStyle = topFade;
  ctx.fillRect(0, 0, W, 560);
  const botFade = ctx.createLinearGradient(0, 1180, 0, H);
  botFade.addColorStop(0, d.theme === "white" ? "rgba(2,6,23,0)" : "rgba(248,250,255,0)");
  botFade.addColorStop(0.62, d.theme === "white" ? "rgba(2,6,23,0.72)" : "rgba(248,250,255,0.86)");
  botFade.addColorStop(1, d.theme === "white" ? "rgba(2,6,23,0.94)" : "rgba(248,250,255,0.96)");
  ctx.fillStyle = botFade;
  ctx.fillRect(0, 1180, W, H - 1180);

  // 3) 상단 — 날짜 · 러닝 타입 · CREWONE 워터마크 · 훈련 존 배지
  drawText(d, d.vm.dateDot, 64, 128, { font: `800 30px ${d.body}`, color: d.sub, align: "left", spacing: 2 });
  const actSize = fitSize(ctx, d.vm.activityLabel, 900, 68, d.body, 520, 40);
  drawText(d, d.vm.activityLabel, 64, 214, { font: `900 ${actSize}px ${d.body}`, align: "left" });
  drawBrand(d, 126, { x: 1016, align: "right", size: 28 });
  if (d.vm.zone && d.vm.avgHrText) {
    const zoneLabel = `${d.vm.zone.label} · ${d.vm.zone.percent}%`;
    ctx.save();
    ctx.font = `800 27px ${d.body}`;
    const tw = ctx.measureText(zoneLabel).width;
    ctx.restore();
    const pw = Math.min(W - 128, tw + 60);
    drawPill(d, zoneLabel, 1016 - pw / 2, 212, {
      font: `800 27px ${d.body}`,
      fill: d.accent,
      color: d.onAccent,
      h: 56,
      padX: 30,
    });
  }

  // 4) 코스 — 글로우 + 헤일로 + 크루원 블루 본선 (Web Mercator → cos(위도) 보정 자동)
  const pts = layout.points;
  const halo = d.theme === "white" ? "rgba(226,232,240,0.9)" : "rgba(255,255,255,0.96)";
  const lineShadow = d.theme === "white" ? "rgba(2,6,23,0.65)" : "rgba(15,23,42,0.35)";

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.globalAlpha = 0.5;
  ctx.shadowColor = d.accent;
  ctx.shadowBlur = 40;
  ctx.strokeStyle = d.accent;
  ctx.lineWidth = 26;
  strokeRoutePath(ctx, pts);
  ctx.restore();

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.globalAlpha = 0.96;
  ctx.strokeStyle = halo;
  ctx.lineWidth = 34;
  strokeRoutePath(ctx, pts);
  ctx.restore();

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.shadowColor = lineShadow;
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  ctx.strokeStyle = d.accent;
  ctx.lineWidth = 17;
  strokeRoutePath(ctx, pts);
  ctx.restore();

  // 출발점 — 속이 빈 원(링), 도착점 — 포인트 컬러를 채운 원
  const start = pts[0];
  const end = pts[pts.length - 1];
  ctx.save();
  ctx.shadowColor = lineShadow;
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.arc(start.x, start.y, 22, 0, Math.PI * 2);
  ctx.strokeStyle = halo;
  ctx.lineWidth = 28;
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.arc(start.x, start.y, 22, 0, Math.PI * 2);
  ctx.strokeStyle = d.accent;
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.restore();
  ctx.save();
  ctx.shadowColor = lineShadow;
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  fillCircle(ctx, end.x, end.y, 27, halo);
  fillCircle(ctx, end.x, end.y, 18, d.accent);
  ctx.restore();

  // 5) 하단 플로팅 유리(Glass) 스탯 카드 — 1줄: 거리 · 평균 페이스 · 시간  /  컴팩트 줄: 평균 심박 · 케이던스 · 칼로리 · ↑오르막 / ↓내리막
  const extraLine = d.vm.extraLine;
  const barX = 54;
  const barW = 972;
  const barH = extraLine ? 276 : 210;
  const barR = 46;
  const barBottom = 1722;
  const barY = barBottom - barH;
  ctx.save();
  ctx.shadowColor = "rgba(2,6,23,0.35)";
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 12;
  roundRectPath(ctx, barX, barY, barW, barH, barR);
  ctx.fillStyle = d.theme === "white" ? "rgba(15,23,42,0.66)" : "rgba(255,255,255,0.88)";
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRectPath(ctx, barX, barY, barW, barH, barR);
  ctx.lineWidth = 3;
  ctx.strokeStyle = d.theme === "white" ? "rgba(255,255,255,0.24)" : "rgba(15,23,42,0.10)";
  ctx.stroke();
  ctx.restore();

  const stats: Array<{ label: string; value: string }> = [
    { label: "DISTANCE", value: d.vm.distanceText },
    { label: "AVG PACE", value: d.vm.paceText },
    { label: "TIME", value: d.vm.clock },
  ];

  const padX = 42;
  const colW = (barW - padX * 2) / stats.length;
  stats.forEach((s, i) => {
    const colCx = barX + padX + colW * i + colW / 2;
    if (i > 0) {
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = d.panelStroke;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(barX + padX + colW * i, barY + 48);
      ctx.lineTo(barX + padX + colW * i, barY + barH - 48);
      ctx.stroke();
      ctx.restore();
    }
    drawText(d, s.label, colCx, barY + 68, {
      font: `700 25px ${d.body}`,
      color: d.sub,
      spacing: 1.5,
      shadow: false,
    });
    const size = fitSize(ctx, s.value, 900, 46, d.body, colW - 18, 24);
    drawText(d, s.value, colCx, barY + 150, { font: `900 ${size}px ${d.body}`, shadow: false });
  });

  if (extraLine) {
    // 컴팩트 줄 — 구분선 아래 한 줄, 폭에 맞춰 글자 크기 자동 축소
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = d.panelStroke;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(barX + padX, barY + 190);
    ctx.lineTo(barX + barW - padX, barY + 190);
    ctx.stroke();
    ctx.restore();
    const extraSize = fitSize(ctx, extraLine, 700, 27, d.body, barW - padX * 2 - 8, 18);
    drawText(d, extraLine, cx, barY + 240, {
      font: `700 ${extraSize}px ${d.body}`,
      color: d.sub,
      shadow: false,
    });
  }

  // 6) 지도 타일 크레딧 — 아주 작고 단정하게
  drawText(d, STICKER_MAP_ATTRIBUTION, cx, 1808, {
    font: `600 22px ${d.body}`,
    color: d.sub,
    spacing: 1,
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
