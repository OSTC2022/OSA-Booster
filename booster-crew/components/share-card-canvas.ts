/**
 * 크루허브 공유 카드 스튜디오 — 순수 Canvas 2D 렌더러 (클라이언트 전용, React 무관)
 *
 *  · 1080px 기준 디자인 좌표로 고화질 PNG(9:16 · 4:5 · 1:1)를 그린다.
 *  · 사진은 브라우저 로컬 이미지(ObjectURL → HTMLImageElement)만 받는다 — 서버 업로드 없음.
 *  · 템플릿 8종:
 *      무료 4종 — clean(트랜스페어런트 클린) · classic(스트라바 클래식) · cinematic(다크 시네마틱) · editorial(에디토리얼 화이트)
 *      랩타임 전용 — laps(트랙 스플릿 · 랩타임 전용, lap 데이터가 있을 때만 활성화)
 *      월간 해금 — ice100 · gold200 · obsidian300 (잠금 상태면 LOCKED 워터마크 오버레이)
 */

import {
  SHARE_RATIOS,
  formatShareClock,
  formatShareKm,
  formatSharePace,
  type ShareCardRatioId,
  type ShareLap,
  type ShareRecord,
  type ShareTemplateId,
} from "@/lib/share-card";
import { BADGE_TIERS, type BadgeTier } from "@/lib/badges";
import { SITE_NAME_EN } from "@/lib/site-brand";

/** 카드에 찍는 브랜드 마크 (도메인 문구 crewhub.co.kr 는 중복이라 넣지 않는다) */
const BRAND_MARK = SITE_NAME_EN.toUpperCase();

export type ShareDefaultBackground = "navy" | "sunset" | "track";

export type ShareBadgeStamp = {
  emoji: string;
  name: string;
  /** 50종 메탈릭 엠블럼 — 등급·마크가 있으면 금속 링 엠블럼으로 그린다 (없으면 기존 이모지 도장 호환) */
  tier?: BadgeTier;
  mark?: string | null;
  markSub?: string | null;
};

export type ShareDisplayOptions = {
  distance: boolean;
  duration: boolean;
  pace: boolean;
  heartRate: boolean;
  /** 종목명(트레드밀·야외 러닝 등) 표시 — 기본 OFF */
  activity: boolean;
  date: boolean;
  crew: boolean;
  name: boolean;
  badgeStamp: boolean;
  watermark: boolean;
};

export type ShareCardRenderOptions = {
  template: ShareTemplateId;
  ratio: ShareCardRatioId;
  record: ShareRecord;
  memberName: string;
  crewName: string;
  crewColor: string;
  show: ShareDisplayOptions;
  badgeStamp: ShareBadgeStamp | null;
  photo: HTMLImageElement | null;
  /** 0 ~ 0.9 (사진 위 어둡기) */
  photoDim: number;
  /** 사진 위치 0~100 (0=왼쪽/위, 50=가운데, 100=오른쪽/아래) */
  photoPosX: number;
  photoPosY: number;
  defaultBackground: ShareDefaultBackground;
  /** 이번 달 마일리지 (해금 템플릿 표시·검증용) */
  monthKm: number;
  /** 잠금 템플릿 미리보기(저장 불가) — LOCKED 오버레이를 그린다 */
  locked: boolean;
  lockedLabel: string | null;
};

type Ctx = CanvasRenderingContext2D;

type MetricItem = { key: string; label: string; value: string; unit: string };

type HeroInfo = { key: "distance" | "duration" | "pace"; label: string; value: string; unit: string };

type DrawCtx = {
  ctx: Ctx;
  W: number;
  H: number;
  ratio: ShareCardRatioId;
  o: ShareCardRenderOptions;
  rec: ShareRecord;
  body: string;
  mono: string;
  hero: HeroInfo | null;
  metrics: MetricItem[];
  badge: ShareBadgeStamp | null;
};

const SIDE = 76;

/* ── 저수준 헬퍼 ─────────────────────────────────────────────── */

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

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

function fitFontSize(
  ctx: Ctx,
  text: string,
  weight: number,
  baseSize: number,
  family: string,
  maxWidth: number,
  minSize = 22,
): number {
  let size = baseSize;
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && size > minSize) {
    size -= 4;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

function wrapText(ctx: Ctx, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (const ch of Array.from(text)) {
    if (cur && ctx.measureText(cur + ch).width > maxWidth) {
      out.push(cur);
      cur = ch === " " ? "" : ch;
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** 단어 경계 우선 줄바꿈 — 숫자·단위가 중간에 끊기지 않게 (잠금 안내 문구용) */
function wrapTextWords(ctx: Ctx, text: string, maxWidth: number): string[] {
  // 일반 공백에서만 줄바꿈 — NBSP( )로 묶은 “0.0 / 100km” 같은 숫자 덩어리는 함께 유지
  const words = text.split(" ").filter(Boolean);
  const out: string[] = [];
  let cur = "";
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (cur && ctx.measureText(cand).width > maxWidth) {
      out.push(cur);
      cur = w;
    } else {
      cur = cand;
    }
  }
  if (cur) out.push(cur);
  return out.flatMap((line) =>
    ctx.measureText(line).width > maxWidth ? wrapText(ctx, line, maxWidth) : [line],
  );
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

function withShadow(
  ctx: Ctx,
  color: string,
  blur: number,
  offsetY: number,
  fn: () => void,
): void {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetY = offsetY;
  fn();
  ctx.restore();
}

function fillGradientText(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  colorStops: [string, string, string],
  topY: number,
  bottomY: number,
): void {
  const g = ctx.createLinearGradient(0, topY, 0, bottomY);
  g.addColorStop(0, colorStops[0]);
  g.addColorStop(0.5, colorStops[1]);
  g.addColorStop(1, colorStops[2]);
  ctx.fillStyle = g;
  ctx.fillText(text, x, y);
}

function imgSize(img: HTMLImageElement): { w: number; h: number } {
  return { w: img.naturalWidth || img.width || 0, h: img.naturalHeight || img.height || 0 };
}

/** cover-fit 이미지 — posX/posY(0~100)로 크롭 위치를 조정한다 */
function drawImageCover(
  ctx: Ctx,
  img: HTMLImageElement,
  x: number,
  y: number,
  w: number,
  h: number,
  posX: number,
  posY: number,
): void {
  const { w: iw, h: ih } = imgSize(img);
  if (iw <= 0 || ih <= 0) return;
  const scale = Math.max(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x + (w - dw) * (clamp(posX, 0, 100) / 100);
  const dy = y + (h - dh) * (clamp(posY, 0, 100) / 100);
  ctx.drawImage(img, dx, dy, dw, dh);
}

/* ── 기본 배경 (사진 없을 때) ─────────────────────────────────── */

function drawDefaultBg(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  kind: ShareDefaultBackground,
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  if (kind === "sunset") {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, "#2e1065");
    g.addColorStop(0.34, "#7c2d12");
    g.addColorStop(0.68, "#ea580c");
    g.addColorStop(1, "#fbbf24");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    const sun = ctx.createRadialGradient(x + w * 0.72, y + h * 0.28, 0, x + w * 0.72, y + h * 0.28, w * 0.55);
    sun.addColorStop(0, "rgba(255,247,214,0.95)");
    sun.addColorStop(0.16, "rgba(254,215,170,0.65)");
    sun.addColorStop(0.55, "rgba(251,146,60,0.18)");
    sun.addColorStop(1, "rgba(251,146,60,0)");
    ctx.fillStyle = sun;
    ctx.fillRect(x, y, w, h);
    // 지평선 실루엣
    ctx.fillStyle = "rgba(28,13,52,0.45)";
    ctx.beginPath();
    ctx.moveTo(x, y + h * 0.8);
    ctx.quadraticCurveTo(x + w * 0.3, y + h * 0.72, x + w * 0.55, y + h * 0.8);
    ctx.quadraticCurveTo(x + w * 0.8, y + h * 0.86, x + w, y + h * 0.79);
    ctx.lineTo(x + w, y + h);
    ctx.lineTo(x, y + h);
    ctx.closePath();
    ctx.fill();
  } else if (kind === "track") {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, "#071a44");
    g.addColorStop(0.5, "#1e3a8a");
    g.addColorStop(1, "#0b2a6b");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    // 트랙 레인 — 아래 중앙을 중심으로 한 타원형 레인
    for (let i = 0; i < 7; i += 1) {
      ctx.beginPath();
      ctx.ellipse(
        x + w * 0.5,
        y + h * 1.08,
        w * (0.42 + i * 0.17),
        h * (0.2 + i * 0.075),
        0,
        Math.PI * 1.04,
        Math.PI * 1.96,
      );
      ctx.strokeStyle = i === 2 ? "rgba(125,211,252,0.34)" : "rgba(255,255,255,0.13)";
      ctx.lineWidth = i === 2 ? 12 : 9;
      ctx.stroke();
    }
    const glow = ctx.createRadialGradient(x + w * 0.82, y + h * 0.14, 0, x + w * 0.82, y + h * 0.14, w * 0.6);
    glow.addColorStop(0, "rgba(56,189,248,0.35)");
    glow.addColorStop(1, "rgba(56,189,248,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, w, h);
  } else {
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, "#040b1f");
    g.addColorStop(0.45, "#0a2463");
    g.addColorStop(0.8, "#1d4ed8");
    g.addColorStop(1, "#0ea5e9");
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    const glow = ctx.createRadialGradient(x + w * 0.84, y + h * 0.16, 0, x + w * 0.84, y + h * 0.16, w * 0.62);
    glow.addColorStop(0, "rgba(125,211,252,0.42)");
    glow.addColorStop(1, "rgba(125,211,252,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x, y, w, h);
    // 인터로킹 트랙 링 장식
    ctx.save();
    ctx.translate(x + w * 0.83, y + h * 0.2);
    ctx.rotate(-0.35);
    for (let i = 0; i < 3; i += 1) {
      ctx.beginPath();
      ctx.ellipse(0, 0, w * (0.22 - i * 0.05), h * (0.09 - i * 0.02), 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,255,255,${0.08 + i * 0.02})`;
      ctx.lineWidth = 18 - i * 3;
      ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawPhotoOrBg(
  d: DrawCtx,
  opts: { extraDim?: number; clip?: { x: number; y: number; w: number; h: number } } = {},
): void {
  const { ctx, W, H, o } = d;
  const clip = opts.clip ?? { x: 0, y: 0, w: W, h: H };
  ctx.save();
  ctx.beginPath();
  ctx.rect(clip.x, clip.y, clip.w, clip.h);
  ctx.clip();
  if (o.photo) {
    drawImageCover(ctx, o.photo, clip.x, clip.y, clip.w, clip.h, o.photoPosX, o.photoPosY);
    const dim = clamp(o.photoDim + (opts.extraDim ?? 0), 0, 0.92);
    if (dim > 0) {
      ctx.fillStyle = `rgba(2,6,23,${dim})`;
      ctx.fillRect(clip.x, clip.y, clip.w, clip.h);
    }
  } else {
    drawDefaultBg(ctx, clip.x, clip.y, clip.w, clip.h, o.defaultBackground);
  }
  ctx.restore();
}

/* ── 공통 데이터 계산 ─────────────────────────────────────────── */

function heroOf(o: ShareCardRenderOptions): HeroInfo | null {
  const rec = o.record;
  const show = o.show;
  if (show.distance && rec.distanceKm > 0) {
    return { key: "distance", label: "거리", value: formatShareKm(rec.distanceKm), unit: "km" };
  }
  if (show.duration && rec.durationSeconds && rec.durationSeconds > 0) {
    return { key: "duration", label: "시간", value: formatShareClock(rec.durationSeconds), unit: "" };
  }
  if (show.pace && rec.paceSecPerKm) {
    return { key: "pace", label: "평균 페이스", value: formatSharePace(rec.paceSecPerKm), unit: "/km" };
  }
  return null;
}

function allMetrics(o: ShareCardRenderOptions): MetricItem[] {
  const rec = o.record;
  const out: MetricItem[] = [];
  if (o.show.distance && rec.distanceKm > 0) {
    out.push({ key: "distance", label: "거리", value: formatShareKm(rec.distanceKm), unit: "km" });
  }
  if (o.show.duration && rec.durationSeconds && rec.durationSeconds > 0) {
    out.push({ key: "duration", label: "시간", value: formatShareClock(rec.durationSeconds), unit: "" });
  }
  if (o.show.pace && rec.paceSecPerKm) {
    out.push({ key: "pace", label: "평균 페이스", value: formatSharePace(rec.paceSecPerKm), unit: "/km" });
  }
  if (o.show.heartRate && rec.avgHr) {
    out.push({ key: "heartRate", label: "평균 심박", value: String(rec.avgHr), unit: "bpm" });
  }
  return out;
}

function badgeStampOf(o: ShareCardRenderOptions): ShareBadgeStamp | null {
  if (!o.show.badgeStamp || !o.badgeStamp) return null;
  return o.badgeStamp;
}

/* ── 공통 그리기 조각 ─────────────────────────────────────────── */

function drawBadgeSeal(
  ctx: Ctx,
  cx: number,
  cy: number,
  r: number,
  badge: ShareBadgeStamp,
  style: "light" | "ink" | "gold",
): void {
  const textColor = style === "ink" ? "#0f172a" : style === "gold" ? "#fde68a" : "#ffffff";

  if (badge.tier) {
    // 50종 메탈릭 엠블럼 스타일 — 금속 링 + 안쪽 원판 + 마크/심볼
    const meta = BADGE_TIERS[badge.tier];
    ctx.save();
    if (badge.tier === "legend" || badge.tier === "platinum") {
      ctx.shadowColor = meta.glow;
      ctx.shadowBlur = r * 0.55;
    }
    // 금속 링
    const ring = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    meta.stops.forEach((c, i) => {
      ring.addColorStop(i / Math.max(1, meta.stops.length - 1), c);
    });
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = ring;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";
    // 안쪽 원판
    const inner = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.3, r * 0.05, cx, cy, r * 0.86);
    inner.addColorStop(0, meta.innerFrom);
    inner.addColorStop(1, meta.innerTo);
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
    ctx.fillStyle = inner;
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.32)";
    ctx.lineWidth = Math.max(1.2, r * 0.03);
    ctx.stroke();
    // 상단 광택
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.8, 0, Math.PI * 2);
    ctx.clip();
    const gloss = ctx.createLinearGradient(cx - r * 0.6, cy - r, cx + r * 0.2, cy + r * 0.1);
    gloss.addColorStop(0, "rgba(255,255,255,0.38)");
    gloss.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gloss;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 1.2);
    ctx.restore();

    // 가운데 마크 or 이모지
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const mark = badge.mark ?? null;
    if (mark) {
      const size = mark.length >= 4 ? r * 0.42 : mark.length === 3 ? r * 0.5 : r * 0.62;
      ctx.font = `900 ${Math.round(size)}px ${getBodyFont(ctx)}`;
      ctx.fillStyle = meta.ink;
      ctx.fillText(mark, cx, cy + (badge.markSub ? -r * 0.12 : r * 0.02));
      if (badge.markSub) {
        ctx.font = `800 ${Math.max(8, Math.round(r * 0.21))}px ${getBodyFont(ctx)}`;
        ctx.fillStyle = meta.ink;
        ctx.globalAlpha = 0.82;
        ctx.fillText(badge.markSub, cx, cy + r * 0.34);
        ctx.globalAlpha = 1;
      }
    } else {
      ctx.font = `${Math.round(r * 0.92)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      ctx.fillText(badge.emoji, cx, cy - r * 0.02);
    }
    ctx.textBaseline = "alphabetic";
    ctx.font = `900 ${Math.max(14, Math.round(r * 0.27))}px ${getBodyFont(ctx)}`;
    ctx.fillStyle = textColor;
    ctx.fillText(badge.name, cx, cy + r + Math.max(20, r * 0.46), r * 3.2);
    ctx.restore();
    return;
  }

  // 기존 호환 — 등급 정보가 없는 예전 도장
  const ring =
    style === "ink" ? "rgba(15,23,42,0.82)" : style === "gold" ? "#f5c04d" : "rgba(255,255,255,0.92)";
  const fill =
    style === "ink"
      ? "rgba(255,255,255,0.9)"
      : style === "gold"
        ? "rgba(28,25,23,0.72)"
        : "rgba(15,23,42,0.28)";
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = ring;
  ctx.lineWidth = Math.max(3, r * 0.07);
  ctx.stroke();
  // 안쪽 점선 링
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.84, 0, Math.PI * 2);
  ctx.setLineDash([r * 0.14, r * 0.12]);
  ctx.strokeStyle = style === "ink" ? "rgba(15,23,42,0.35)" : "rgba(255,255,255,0.5)";
  ctx.lineWidth = Math.max(1.5, r * 0.035);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${Math.round(r * 0.98)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.fillText(badge.emoji, cx, cy - r * 0.04);
  ctx.textBaseline = "alphabetic";
  ctx.font = `900 ${Math.max(14, Math.round(r * 0.27))}px ${getBodyFont(ctx)}`;
  ctx.fillStyle = textColor;
  ctx.fillText(badge.name, cx, cy + r + Math.max(20, r * 0.46), r * 3.2);
  ctx.restore();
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

const MONO_FONT =
  'ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", "DejaVu Sans Mono", monospace';

function drawNameCrewInline(
  ctx: Ctx,
  o: ShareCardRenderOptions,
  x: number,
  baseline: number,
  opts: {
    nameSize: number;
    crewSize: number;
    color: string;
    crewColor: string;
    maxWidth: number;
    align?: "left" | "right" | "center";
  },
): void {
  if (!o.show.name && !o.show.crew) return;
  const body = getBodyFont(ctx);
  const align = opts.align ?? "left";
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";

  const name = o.show.name ? o.memberName : "";
  const crew = o.show.crew ? (name ? `· ${o.crewName}` : o.crewName) : "";
  const nameSize = name ? fitFontSize(ctx, name, 900, opts.nameSize, body, opts.maxWidth) : 0;
  let crewSize = crew ? opts.crewSize : 0;
  const gap = name && crew ? Math.round(opts.crewSize * 0.62) : 0;
  if (name) {
    ctx.font = `900 ${nameSize}px ${body}`;
    const nameW = ctx.measureText(name).width;
    if (crew) {
      ctx.font = `700 ${crewSize}px ${body}`;
      const crewW = ctx.measureText(crew).width;
      if (nameW + gap + crewW > opts.maxWidth && crewW > 0) {
        crewSize = Math.max(18, Math.floor(crewSize * ((opts.maxWidth - nameW - gap) / crewW)));
      }
    }
    const totalW = nameW + (crew ? gap + measureCrew(ctx, crew, crewSize, body) : 0);
    let startX = x;
    if (align === "right") startX = x - totalW;
    else if (align === "center") startX = x - totalW / 2;
    ctx.font = `900 ${nameSize}px ${body}`;
    ctx.fillStyle = opts.color;
    ctx.fillText(name, startX, baseline);
    if (crew) {
      ctx.font = `700 ${crewSize}px ${body}`;
      ctx.fillStyle = opts.crewColor;
      ctx.fillText(crew, startX + nameW + gap, baseline);
    }
  } else if (crew) {
    const crewFit = fitFontSize(ctx, crew, 700, crewSize, body, opts.maxWidth);
    const crewW = (ctx.font = `700 ${crewFit}px ${body}`, ctx.measureText(crew).width);
    let startX = x;
    if (align === "right") startX = x - crewW;
    else if (align === "center") startX = x - crewW / 2;
    ctx.fillStyle = opts.crewColor;
    ctx.fillText(crew, startX, baseline);
  }
}

function measureCrew(ctx: Ctx, crew: string, size: number, body: string): number {
  ctx.save();
  ctx.font = `700 ${size}px ${body}`;
  const w = ctx.measureText(crew).width;
  ctx.restore();
  return w;
}

function drawWatermark(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  opts: { size?: number; color: string; align?: "left" | "right" | "center"; spacing?: number },
): void {
  ctx.save();
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = opts.align ?? "left";
  ctx.font = `800 ${opts.size ?? 24}px ${getBodyFont(ctx)}`;
  ctx.fillStyle = opts.color;
  tracked(ctx, opts.spacing ?? 0, () => ctx.fillText(text, x, y));
  ctx.restore();
}

/** 벡터 자물쇠 (이모지 미지원 환경에서도 항상 보이게) */
function drawLockGlyph(ctx: Ctx, cx: number, cy: number, s: number, color: string): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(6, s * 0.13);
  ctx.lineCap = "round";
  // 고리
  ctx.beginPath();
  ctx.arc(cx, cy - s * 0.22, s * 0.3, Math.PI, 0);
  ctx.stroke();
  // 몸통
  roundRectPath(ctx, cx - s * 0.44, cy - s * 0.16, s * 0.88, s * 0.68, s * 0.16);
  ctx.fill();
  // 키홀
  ctx.fillStyle = "rgba(15,23,42,0.85)";
  ctx.beginPath();
  ctx.arc(cx, cy + s * 0.1, s * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(cx - s * 0.035, cy + s * 0.12, s * 0.07, s * 0.2);
  ctx.restore();
}

function drawLockedOverlay(ctx: Ctx, W: number, H: number, label: string): void {
  ctx.save();
  // 반투명 베일
  ctx.fillStyle = "rgba(2,6,23,0.46)";
  ctx.fillRect(0, 0, W, H);

  // 대각선 LOCKED 워터마크
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-0.42);
  ctx.font = `900 62px ${getBodyFont(ctx)}`;
  ctx.fillStyle = "rgba(255,255,255,0.13)";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let row = -6; row <= 6; row += 1) {
    const offset = row % 2 === 0 ? 0 : 260;
    for (let col = -2; col <= 2; col += 1) {
      ctx.fillText("LOCKED", col * 520 + offset, row * 190);
    }
  }
  ctx.restore();

  // 중앙 잠금 패널
  const body = getBodyFont(ctx);
  const panelW = Math.min(W - 110, 900);
  const panelH = 370;
  const px = (W - panelW) / 2;
  const py = (H - panelH) / 2;
  const labelFont = W < 1080 ? 30 : 34;
  ctx.font = `900 ${labelFont}px ${body}`;
  const lines = wrapTextWords(ctx, label, panelW - 112).slice(0, 2);

  roundRectPath(ctx, px, py, panelW, panelH, 40);
  ctx.fillStyle = "rgba(15,23,42,0.9)";
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.4)";
  ctx.lineWidth = 3;
  ctx.stroke();

  drawLockGlyph(ctx, W / 2, py + 92, 92, "#ffffff");

  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#ffffff";
  ctx.font = `900 ${labelFont}px ${body}`;
  const startY = lines.length > 1 ? py + 212 : py + 228;
  let ly = startY;
  for (const line of lines) {
    ctx.fillText(line, W / 2, ly);
    ly += labelFont + 14;
  }
  ctx.font = `700 24px ${body}`;
  ctx.fillStyle = "rgba(191,219,254,0.92)";
  ctx.fillText("달성하면 바로 해금 · 이미지 저장 가능", W / 2, py + panelH - 44);
  ctx.restore();
}

/* ── 템플릿 1: 트랜스페어런트 클린 (스트라바 시그니처) ───────────── */

function drawClean(d: DrawCtx): void {
  const { ctx, W, H, o, rec, body, mono, hero, metrics, badge, ratio } = d;
  drawPhotoOrBg(d);

  // 가독성용 상·하 그라데이션 (스트라바 특유의 '사진 위 투명 타이포')
  let g = ctx.createLinearGradient(0, 0, 0, H * 0.3);
  g.addColorStop(0, "rgba(2,6,23,0.46)");
  g.addColorStop(1, "rgba(2,6,23,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H * 0.3);
  g = ctx.createLinearGradient(0, H * 0.54, 0, H);
  g.addColorStop(0, "rgba(2,6,23,0)");
  g.addColorStop(1, "rgba(2,6,23,0.66)");
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.54, W, H * 0.46);

  // 상단 행: (종목명 ON) 활동 칩 · (종목명 OFF + 워터마크 ON) 브랜드 마크 · 날짜
  const topY = 84;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  if (o.show.activity) {
    ctx.font = `800 27px ${body}`;
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.fillText(`${rec.activityEmoji} ${rec.activityLabel}`, SIDE, topY);
  } else if (o.show.watermark) {
    drawWatermark(ctx, BRAND_MARK, SIDE, topY, {
      size: 25,
      color: "rgba(255,255,255,0.9)",
      spacing: 4,
    });
  }
  if (o.show.date) {
    ctx.textAlign = "right";
    ctx.font = `700 25px ${body}`;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillText(rec.dateLabel, W - SIDE, topY);
    ctx.textAlign = "left";
  }

  // 히어로 넘버
  const heroBase = Math.round(H * (ratio === "9:16" ? 0.5 : ratio === "4:5" ? 0.47 : 0.45));
  if (hero) {
    const unitW = hero.unit ? 150 : 0;
    const size = fitFontSize(ctx, hero.value, 900, 250, mono, W - SIDE * 2 - unitW, 76);
    ctx.font = `800 27px ${body}`;
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    tracked(ctx, 4, () => ctx.fillText(hero.label, SIDE, heroBase - Math.round(size * 0.82) - 30));
    ctx.font = `900 ${size}px ${mono}`;
    const numW = ctx.measureText(hero.value).width;
    withShadow(ctx, "rgba(2,6,23,0.55)", 30, 10, () => {
      ctx.fillStyle = "#ffffff";
      ctx.textAlign = "left";
      ctx.fillText(hero.value, SIDE, heroBase);
    });
    if (hero.unit) {
      ctx.font = `800 ${Math.round(size * 0.3)}px ${body}`;
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      ctx.textAlign = "left";
      ctx.fillText(hero.unit, SIDE + numW + 18, heroBase);
    }
  }

  // 보조 지표 행
  if (metrics.length > 0) {
    const rowY = heroBase + (ratio === "9:16" ? 150 : 128);
    let mx = SIDE;
    for (const m of metrics) {
      const valText = m.unit ? `${m.value} ${m.unit}` : m.value;
      const vsize = fitFontSize(ctx, valText, 800, 46, body, 320, 22);
      ctx.font = `700 23px ${body}`;
      ctx.fillStyle = "rgba(255,255,255,0.7)";
      ctx.textAlign = "left";
      tracked(ctx, 3, () => ctx.fillText(m.label, mx, rowY));
      ctx.font = `800 ${vsize}px ${body}`;
      ctx.fillStyle = "#ffffff";
      const vw = ctx.measureText(valText).width;
      withShadow(ctx, "rgba(2,6,23,0.5)", 16, 6, () => ctx.fillText(valText, mx, rowY + 60));
      mx += Math.max(vw, 120) + 66;
      if (mx > W - SIDE - 80) break;
    }
  }

  // 하단: 이름 · 크루 + 워터마크 + 뱃지 도장
  const footY = H - 82;
  drawNameCrewInline(ctx, o, SIDE, footY, {
    nameSize: 44,
    crewSize: 27,
    color: "#ffffff",
    crewColor: "rgba(255,255,255,0.82)",
    maxWidth: badge ? W - SIDE * 2 - 190 : W - SIDE * 2 - 190,
  });
  if (badge) {
    drawBadgeSeal(ctx, W - SIDE - 62, H - 248, 58, badge, "light");
  }
}

/* ── 템플릿 2: 스트라바 클래식 (오렌지 × 로열 블루 3단 지표 바) ────── */

function drawClassic(d: DrawCtx): void {
  const { ctx, W, H, o, rec, body, mono, badge, ratio } = d;
  drawPhotoOrBg(d, { extraDim: 0.04 });

  // 상단 그라데이션
  const topG = ctx.createLinearGradient(0, 0, 0, H * 0.28);
  topG.addColorStop(0, "rgba(2,6,23,0.48)");
  topG.addColorStop(1, "rgba(2,6,23,0)");
  ctx.fillStyle = topG;
  ctx.fillRect(0, 0, W, H * 0.28);

  const barH = ratio === "9:16" ? 620 : ratio === "4:5" ? 560 : 456;
  const barY = H - barH;

  // 사진 → 바 사이 페이드
  const fade = ctx.createLinearGradient(0, barY - 150, 0, barY);
  fade.addColorStop(0, "rgba(15,23,42,0)");
  fade.addColorStop(1, "rgba(15,23,42,0.6)");
  ctx.fillStyle = fade;
  ctx.fillRect(0, barY - 150, W, 150);

  // 로열 블루 바 + 스트라바 오렌지 스트라이프
  const bar = ctx.createLinearGradient(0, barY, 0, H);
  bar.addColorStop(0, "#1d4ed8");
  bar.addColorStop(0.55, "#1e3a8a");
  bar.addColorStop(1, "#172554");
  ctx.fillStyle = bar;
  ctx.fillRect(0, barY, W, barH);
  ctx.fillStyle = "#f95d1f";
  ctx.fillRect(0, barY, W, 16);
  // 바 우상단 대각선 오렌지 장식
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, barY + 16, W, barH - 16);
  ctx.clip();
  const diag = ctx.createLinearGradient(W - 320, barY, W, barY + 320);
  diag.addColorStop(0, "rgba(249,93,31,0.28)");
  diag.addColorStop(1, "rgba(249,93,31,0)");
  ctx.fillStyle = diag;
  ctx.beginPath();
  ctx.moveTo(W - 300, barY + 16);
  ctx.lineTo(W, barY + 16);
  ctx.lineTo(W, barY + 420);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // 상단(사진 위) 행: (종목명 ON) 활동 칩 · 브랜드 마크
  const topY = 84;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  if (o.show.activity) {
    ctx.font = `800 27px ${body}`;
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.fillText(`${rec.activityEmoji} ${rec.activityLabel}`, SIDE, topY);
  }
  if (o.show.watermark) {
    ctx.textAlign = "right";
    ctx.font = `900 28px ${body}`;
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    tracked(ctx, 4, () => ctx.fillText(BRAND_MARK, W - SIDE, topY));
    ctx.textAlign = "left";
  }

  // 바 내부 1행: 이름 · 크루 (좌) / 날짜 (우)
  const row1Y = barY + 16 + 88;
  drawNameCrewInline(ctx, o, SIDE, row1Y, {
    nameSize: 46,
    crewSize: 28,
    color: "#ffffff",
    crewColor: "rgba(191,219,254,0.92)",
    maxWidth: W - SIDE * 2 - 260,
  });
  if (o.show.date) {
    ctx.textAlign = "right";
    ctx.font = `700 25px ${body}`;
    ctx.fillStyle = "rgba(219,234,254,0.86)";
    ctx.fillText(rec.dateLabel, W - SIDE, row1Y);
    ctx.textAlign = "left";
  }

  // 지표 3단 (거리 · 시간 · 페이스 · 심박 중 켜진 항목)
  const cols = allMetrics(o);
  if (cols.length > 0) {
    const colW = (W - SIDE * 2) / cols.length;
    const labelY = row1Y + 84;
    for (let i = 0; i < cols.length; i += 1) {
      const m = cols[i];
      const x = SIDE + i * colW;
      ctx.textAlign = "left";
      ctx.font = `700 23px ${body}`;
      ctx.fillStyle = "rgba(191,219,254,0.78)";
      tracked(ctx, 2, () => ctx.fillText(m.label, x, labelY));

      const main = m.value;
      const base = cols.length >= 4 ? 58 : 76;
      const unitSize = cols.length >= 4 ? 22 : 28;
      ctx.font = `800 ${unitSize}px ${body}`;
      const unitW = m.unit ? ctx.measureText(` ${m.unit}`).width : 0;
      const vsize = fitFontSize(ctx, main, 900, base, mono, colW - 28 - unitW, 24);
      ctx.font = `900 ${vsize}px ${mono}`;
      const vw = ctx.measureText(main).width;
      const valueY = labelY + (cols.length >= 4 ? 66 : 84);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(main, x, valueY);
      if (m.unit) {
        ctx.font = `800 ${unitSize}px ${body}`;
        ctx.fillStyle = "rgba(219,234,254,0.9)";
        ctx.fillText(` ${m.unit}`, x + vw, valueY);
      }
    }
    // 세로 구분선
    ctx.strokeStyle = "rgba(191,219,254,0.2)";
    ctx.lineWidth = 2;
    for (let i = 1; i < cols.length; i += 1) {
      const x = SIDE + i * colW - 14;
      ctx.beginPath();
      ctx.moveTo(x, labelY - 12);
      ctx.lineTo(x, labelY + (cols.length >= 4 ? 76 : 96));
      ctx.stroke();
    }
  }

  // 바 하단: 뱃지 도장 (중복 도메인 문구 제거 — 브랜드 마크는 상단에 이미 표시)
  if (badge) {
    drawBadgeSeal(ctx, W - SIDE - 48, H - 108, 46, badge, "light");
  }
}

/* ── 템플릿 3: 다크 시네마틱 ──────────────────────────────────── */

function drawCinematic(d: DrawCtx): void {
  const { ctx, W, H, o, rec, body, mono, hero, metrics, badge, ratio } = d;
  drawPhotoOrBg(d, { extraDim: 0.06 });

  // 하단 그라데이션 페이드 (시네마틱 레터박스 감성)
  const g = ctx.createLinearGradient(0, H * 0.28, 0, H);
  g.addColorStop(0, "rgba(2,5,12,0)");
  g.addColorStop(0.5, "rgba(2,5,12,0.55)");
  g.addColorStop(0.82, "rgba(2,5,12,0.93)");
  g.addColorStop(1, "rgba(2,5,12,0.99)");
  ctx.fillStyle = g;
  ctx.fillRect(0, H * 0.28, W, H * 0.72);
  // 상단 얇은 비네트
  const tg = ctx.createLinearGradient(0, 0, 0, 150);
  tg.addColorStop(0, "rgba(2,5,12,0.55)");
  tg.addColorStop(1, "rgba(2,5,12,0)");
  ctx.fillStyle = tg;
  ctx.fillRect(0, 0, W, 150);

  // 상단: 트래킹 캡션 · 날짜
  const topY = 78;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 22px ${body}`;
  ctx.fillStyle = "rgba(255,255,255,0.7)";
  const topCaption = o.show.watermark ? `${BRAND_MARK} · RUN LOG` : o.show.activity ? rec.activityLabel : "";
  if (topCaption) tracked(ctx, 7, () => ctx.fillText(topCaption, SIDE, topY));
  if (o.show.date) {
    ctx.textAlign = "right";
    ctx.font = `600 23px ${body}`;
    ctx.fillStyle = "rgba(255,255,255,0.72)";
    ctx.fillText(rec.dateLabel, W - SIDE, topY);
    ctx.textAlign = "left";
  }

  const isSquare = ratio === "1:1";
  const heroBase = Math.round(H - (isSquare ? 300 : 306));
  const heroSize = hero ? fitFontSize(ctx, hero.value, 300, 196, mono, W - SIDE * 2 - 130, 72) : 0;
  const heroTop = heroBase - heroSize * 0.78;

  // eyebrow — 골드 라인 + 활동명 (종목명 토글 ON 일 때만)
  const eyebrowY = heroTop - (metrics.length > 0 ? 176 : 54);
  if (o.show.activity) {
    ctx.strokeStyle = "rgba(245,166,35,0.95)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(SIDE, eyebrowY - 9);
    ctx.lineTo(SIDE + 52, eyebrowY - 9);
    ctx.stroke();
    ctx.font = `800 24px ${body}`;
    ctx.fillStyle = "rgba(253,224,171,0.95)";
    tracked(ctx, 5, () => ctx.fillText(`${rec.activityEmoji} ${rec.activityLabel}`, SIDE + 70, eyebrowY));
  }

  if (hero) {
    ctx.font = `300 ${heroSize}px ${mono}`;
    ctx.textAlign = "left";
    const heroNumW = ctx.measureText(hero.value).width;
    withShadow(ctx, "rgba(0,0,0,0.6)", 30, 12, () => {
      ctx.fillStyle = "#ffffff";
      ctx.fillText(hero.value, SIDE, heroBase);
    });
    if (hero.unit) {
      ctx.font = `600 ${Math.round(heroSize * 0.26)}px ${body}`;
      ctx.fillStyle = "rgba(255,255,255,0.78)";
      ctx.fillText(hero.unit, SIDE + heroNumW + 16, heroBase);
    }
  }

  // 보조 지표 — 히어로 위 얇은 행
  if (metrics.length > 0) {
    const labelY = heroTop - 116;
    const valY = heroTop - 58;
    let mx = SIDE;
    for (const m of metrics) {
      const valText = m.unit ? `${m.value} ${m.unit}` : m.value;
      ctx.textAlign = "left";
      ctx.font = `700 19px ${body}`;
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      tracked(ctx, 3, () => ctx.fillText(m.label, mx, labelY));
      const vs = fitFontSize(ctx, valText, 500, 38, body, 300, 22);
      ctx.font = `500 ${vs}px ${body}`;
      ctx.fillStyle = "rgba(255,255,255,0.95)";
      const vw = ctx.measureText(valText).width;
      ctx.fillText(valText, mx, valY);
      mx += Math.max(vw, 110) + 64;
      if (mx > W - SIDE - 70) break;
    }
  }

  // 하단 이름 · 크루
  const footY = H - 104;
  drawNameCrewInline(ctx, o, SIDE, footY, {
    nameSize: 44,
    crewSize: 27,
    color: "#ffffff",
    crewColor: "rgba(255,255,255,0.72)",
    maxWidth: W - SIDE * 2 - 170,
  });
  if (badge) {
    drawBadgeSeal(ctx, W - SIDE - 54, H - 186, 52, badge, "light");
  }
}

/* ── 템플릿 4: 에디토리얼 화이트 ──────────────────────────────── */

function drawEditorial(d: DrawCtx): void {
  const { ctx, W, H, o, rec, body, mono, hero, metrics, badge, ratio } = d;
  // 종이 톤 화이트
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, W, H);
  const P = 56;

  // 상단 밴드
  const topY = 74;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `900 22px ${body}`;
  ctx.fillStyle = "#0f172a";
  const edTopCaption = o.show.watermark ? `${BRAND_MARK} · RUN` : o.show.activity ? rec.activityLabel : "";
  if (edTopCaption) tracked(ctx, 5, () => ctx.fillText(edTopCaption, P, topY));
  if (o.show.date) {
    ctx.textAlign = "right";
    ctx.font = `600 22px ${body}`;
    ctx.fillStyle = "#64748b";
    ctx.fillText(rec.dateLabel, W - P, topY);
    ctx.textAlign = "left";
  }

  // 포토 프레임
  const px = P;
  const py = 114;
  const pw = W - P * 2;
  const ph = Math.round(H * (ratio === "1:1" ? 0.42 : ratio === "9:16" ? 0.52 : 0.47));
  ctx.save();
  roundRectPath(ctx, px, py, pw, ph, 24);
  ctx.clip();
  drawPhotoOrBg(d, { extraDim: 0.02, clip: { x: px, y: py, w: pw, h: ph } });
  ctx.restore();
  roundRectPath(ctx, px, py, pw, ph, 24);
  ctx.strokeStyle = "rgba(15,23,42,0.08)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // 하단 텍스트 블록
  const heroBase = Math.max(py + ph + 176, H - 306);
  const metricsList = metrics;
  const heroAreaMax = W - P * 2;
  let heroSize = 0;
  if (hero) {
    const reserve = metricsList.length > 0 ? metricsList.length * 156 + 36 : 0;
    const heroMaxW = heroAreaMax - reserve;
    const unitW = hero.unit ? 74 : 0;
    heroSize = fitFontSize(ctx, hero.value, 900, 148, mono, Math.max(180, heroMaxW - unitW - 14), 60);
    ctx.font = `900 ${heroSize}px ${mono}`;
    const numW = ctx.measureText(hero.value).width;
    ctx.textAlign = "left";
    ctx.fillStyle = "#0f172a";
    ctx.fillText(hero.value, P, heroBase);
    if (hero.unit) {
      ctx.font = `800 ${Math.round(heroSize * 0.32)}px ${body}`;
      ctx.fillStyle = "#0f172a";
      ctx.fillText(hero.unit, P + numW + 14, heroBase);
    }
  }

  if (metricsList.length > 0) {
    const heroNumW = hero
      ? (() => {
          ctx.font = `900 ${heroSize}px ${mono}`;
          const nw = ctx.measureText(hero.value).width;
          ctx.font = `800 ${Math.round(heroSize * 0.32)}px ${body}`;
          const uw = hero.unit ? ctx.measureText(hero.unit).width + 14 : 0;
          return nw + uw;
        })()
      : 0;
    const startX = P + heroNumW + (hero ? 52 : 0);
    const avail = W - P - startX;
    const colW = avail / metricsList.length;
    ctx.textAlign = "left";
    for (let i = 0; i < metricsList.length; i += 1) {
      const m = metricsList[i];
      const x = startX + i * colW + (i > 0 ? 14 : 0);
      const valText = m.unit ? `${m.value} ${m.unit}` : m.value;
      ctx.font = `700 19px ${body}`;
      ctx.fillStyle = "#64748b";
      tracked(ctx, 2, () => ctx.fillText(m.label, x, heroBase - 64));
      const vs = fitFontSize(ctx, valText, 800, 34, body, colW - 24, 18);
      ctx.font = `800 ${vs}px ${body}`;
      ctx.fillStyle = "#0f172a";
      ctx.fillText(valText, x, heroBase - 12);
    }
  }

  // 구분선
  const divY = heroBase + 52;
  ctx.fillStyle = "rgba(15,23,42,0.14)";
  ctx.fillRect(P, divY, W - P * 2, 2);

  // 이름 · 크루
  const nameY = H - 118;
  drawNameCrewInline(ctx, o, P, nameY, {
    nameSize: 44,
    crewSize: 26,
    color: "#0f172a",
    crewColor: "#64748b",
    maxWidth: W - P * 2 - 140,
  });

  if (badge) {
    drawBadgeSeal(ctx, W - P - 46, H - 156, 44, badge, "ink");
  }
  // 하단 우측 활동 라벨 (작게) — 종목명 토글 ON 일 때만 (중복 도메인 문구 제거)
  if (o.show.activity) {
    ctx.textAlign = "right";
    ctx.font = `700 20px ${body}`;
    ctx.fillStyle = "#64748b";
    ctx.fillText(`${rec.activityEmoji} ${rec.activityLabel}`, W - P, H - 46);
    ctx.textAlign = "left";
  }
}

/* ── 템플릿 5: 트랙 스플릿 (랩타임 전용) ────────────────────────── */

function drawLaps(d: DrawCtx): void {
  const { ctx, W, H, o, rec, body, mono, hero, badge, ratio } = d;
  // 딥 틸 네이비 배경
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#041e33");
  bg.addColorStop(0.55, "#083344");
  bg.addColorStop(1, "#0c4a6e");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  if (o.photo) {
    // 상단에 사진을 부드럽게 페이드아웃하며 깔아 준다 (수평 이음새 없이)
    const fadeH = H * 0.56;
    const slices = 28;
    for (let i = 0; i < slices; i += 1) {
      const t = i / slices;
      const y0 = (fadeH / slices) * i;
      const alpha = 0.36 * Math.pow(1 - t, 1.35);
      if (alpha <= 0.004) continue;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, y0, W, fadeH / slices + 1);
      ctx.clip();
      ctx.globalAlpha = alpha;
      drawImageCover(ctx, o.photo, 0, 0, W, fadeH, o.photoPosX, o.photoPosY);
      ctx.restore();
    }
  }
  const glow = ctx.createRadialGradient(W * 0.85, H * 0.1, 0, W * 0.85, H * 0.1, W * 0.6);
  glow.addColorStop(0, "rgba(34,211,238,0.28)");
  glow.addColorStop(1, "rgba(34,211,238,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // 상단 행
  const topY = 78;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 24px ${body}`;
  ctx.fillStyle = "#67e8f9";
  tracked(ctx, 4, () => ctx.fillText("⏱ 트랙 스플릿 · 구간 페이스", SIDE, topY));
  if (o.show.date) {
    ctx.textAlign = "right";
    ctx.font = `700 24px ${body}`;
    ctx.fillStyle = "rgba(207,250,254,0.82)";
    ctx.fillText(rec.dateLabel, W - SIDE, topY);
    ctx.textAlign = "left";
  }

  const laps = rec.laps;
  if (laps.length === 0) {
    // 데이터가 없을 때의 정직한 안내 화면
    ctx.textAlign = "center";
    ctx.font = `900 46px ${body}`;
    ctx.fillStyle = "#ffffff";
    ctx.fillText("구간 스플릿 데이터가 필요한 템플릿", W / 2, H * 0.44);
    ctx.font = `700 30px ${body}`;
    ctx.fillStyle = "rgba(207,250,254,0.85)";
    ctx.fillText("스플릿 데이터가 있는 기록에서 활성화됩니다", W / 2, H * 0.44 + 62);
    ctx.font = `600 24px ${body}`;
    ctx.fillStyle = "rgba(207,250,254,0.6)";
    const lines = wrapText(ctx, "가민 활동의 구간 스플릿 데이터가 함께 저장된 러닝 기록을 선택하면 구간별 페이스 그래프와 스플릿 표가 자동으로 그려집니다.", W - 200);
    let ly = H * 0.44 + 132;
    for (const line of lines) {
      ctx.fillText(line, W / 2, ly);
      ly += 38;
    }
    ctx.textAlign = "left";
    return;
  }

  const fastest = laps.reduce((best, lap) => (lap.paceSecPerKm < best.paceSecPerKm ? lap : best), laps[0]);
  const slowest = laps.reduce((worst, lap) => (lap.paceSecPerKm > worst.paceSecPerKm ? lap : worst), laps[0]);
  const avgPace = rec.paceSecPerKm ?? laps.reduce((s, l) => s + l.durationSeconds, 0) / laps.reduce((s, l) => s + l.distanceKm, 0);
  const isSquare = ratio === "1:1";
  const isTall = ratio === "9:16";

  // 요약 히어로
  const heroBase = isSquare ? 300 : isTall ? 360 : 330;
  if (hero) {
    ctx.textAlign = "left";
    ctx.font = `800 22px ${body}`;
    ctx.fillStyle = "rgba(103,232,249,0.8)";
    tracked(ctx, 3, () => ctx.fillText(hero.label, SIDE, heroBase - 132));
    const unitW = hero.unit ? 100 : 0;
    const hs = fitFontSize(ctx, hero.value, 900, 122, mono, W * 0.52 - unitW, 64);
    ctx.font = `900 ${hs}px ${mono}`;
    const nw = ctx.measureText(hero.value).width;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(hero.value, SIDE, heroBase);
    if (hero.unit) {
      ctx.font = `800 ${Math.round(hs * 0.34)}px ${body}`;
      ctx.fillStyle = "rgba(207,250,254,0.9)";
      ctx.fillText(hero.unit, SIDE + nw + 12, heroBase);
    }
  }

  // 히어로 오른쪽 요약 지표 — 시간 · 심박 (평균 페이스는 아래 하이라이트 칩에 표시)
  const rightMetrics = allMetrics(o)
    .filter((m) => (m.key === "duration" || m.key === "heartRate") && m.key !== hero?.key)
    .slice(0, 2);
  if (rightMetrics.length > 0) {
    const colW = 200;
    let rx = W - SIDE - rightMetrics.length * colW + 24;
    ctx.textAlign = "left";
    for (const m of rightMetrics) {
      ctx.font = `700 19px ${body}`;
      ctx.fillStyle = "rgba(165,243,252,0.75)";
      ctx.fillText(m.label, rx, heroBase - 52);
      const valText = m.unit ? `${m.value} ${m.unit}` : m.value;
      const vs = fitFontSize(ctx, valText, 800, 40, body, colW - 18, 22);
      ctx.font = `800 ${vs}px ${body}`;
      ctx.fillStyle = "#ffffff";
      ctx.fillText(valText, rx, heroBase);
      rx += colW;
    }
  }
  // 뱃지 도장 — 우상단(날짜 아래)
  if (badge) {
    drawBadgeSeal(ctx, W - SIDE - 44, 158, 38, badge, "light");
  }

  // 하이라이트 칩
  const chipY = heroBase + 44;
  const chipH = 52;
  let cx = SIDE;
  const chips: { text: string; accent: boolean }[] = [
    { text: `⚡ 최고 페이스 ${formatSharePace(fastest.paceSecPerKm)}/km · ${fastest.index}구간`, accent: true },
    { text: `평균 ${formatSharePace(avgPace)}/km`, accent: false },
    { text: `구간 ${laps.length}개`, accent: false },
  ];
  for (const c of chips) {
    ctx.font = `800 23px ${body}`;
    const cw = ctx.measureText(c.text).width + 44;
    if (cx + cw > W - SIDE) break;
    roundRectPath(ctx, cx, chipY, cw, chipH, chipH / 2);
    ctx.fillStyle = c.accent ? "rgba(251,191,36,0.18)" : "rgba(34,211,238,0.12)";
    ctx.fill();
    ctx.strokeStyle = c.accent ? "rgba(251,191,36,0.7)" : "rgba(103,232,249,0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = c.accent ? "#fde68a" : "#cffafe";
    ctx.textAlign = "left";
    ctx.fillText(c.text, cx + 22, chipY + 35);
    cx += cw + 14;
  }

  // 구간별 페이스 그래프 — 막대(구간 페이스) + 꺾은선(구간별 흐름) + 구간별 페이스 라벨
  const chartTop = chipY + chipH + 54;
  const chartH = isTall ? 380 : isSquare ? 215 : 300;
  const chartLeft = SIDE;
  const chartRight = W - SIDE;
  const chartW = chartRight - chartLeft;
  const n = laps.length;
  const slot = chartW / n;
  const barW = clamp(slot * 0.58, 4, 66);
  const fastestPace = fastest.paceSecPerKm;
  const slowestPace = slowest.paceSecPerKm || fastestPace + 1;
  const barAreaH = chartH - 34; // 막대 위 페이스 라벨 자리 확보
  const points: { x: number; y: number; isBest: boolean }[] = [];
  const labelStep = n <= 18 ? 1 : Math.ceil(n / 14);
  for (let i = 0; i < n; i += 1) {
    const lap = laps[i];
    const rel = (slowestPace - lap.paceSecPerKm) / Math.max(1, slowestPace - fastestPace);
    const hRatio = 0.32 + 0.68 * clamp(rel, 0, 1);
    const bh = Math.max(18, barAreaH * hRatio);
    const bx = chartLeft + i * slot + (slot - barW) / 2;
    const by = chartTop + chartH - bh;
    const isBest = lap.index === fastest.index;
    const g = ctx.createLinearGradient(0, by, 0, by + bh);
    if (isBest) {
      g.addColorStop(0, "#fde68a");
      g.addColorStop(1, "#f59e0b");
    } else {
      g.addColorStop(0, "#67e8f9");
      g.addColorStop(1, "#0891b2");
    }
    roundRectPath(ctx, bx, by, barW, bh, Math.min(barW / 2, 12));
    ctx.fillStyle = g;
    ctx.fill();
    if (isBest) {
      ctx.strokeStyle = "rgba(253,230,138,0.9)";
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    points.push({ x: bx + barW / 2, y: by, isBest });
    // 구간별 페이스 라벨 (막대 위)
    if (i % labelStep === 0 || isBest || i === n - 1) {
      ctx.textAlign = "center";
      ctx.font = `${isBest ? 900 : 800} ${isBest ? 19 : 15}px ${mono}`;
      ctx.fillStyle = isBest ? "#fde68a" : "rgba(207,250,254,0.88)";
      ctx.fillText(formatSharePace(lap.paceSecPerKm), bx + barW / 2, by - (isBest ? 12 : 10));
    }
    if (n <= 16 || i % Math.ceil(n / 12) === 0 || i === n - 1) {
      ctx.textAlign = "center";
      ctx.font = `600 17px ${mono}`;
      ctx.fillStyle = isBest ? "rgba(253,230,138,0.9)" : "rgba(207,250,254,0.55)";
      ctx.fillText(String(lap.index), bx + barW / 2, chartTop + chartH + 28);
    }
  }
  // 꺾은선 — 구간별 페이스 흐름 (막대 꼭대기를 잇는 라인 + 점)
  if (points.length > 1) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i].x, points[i].y);
    ctx.strokeStyle = "rgba(255,255,255,0.78)";
    ctx.lineWidth = 3;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.stroke();
    for (const pt of points) {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.isBest ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = pt.isBest ? "#fde68a" : "#ffffff";
      ctx.fill();
    }
    ctx.restore();
  }
  // 기준선
  ctx.fillStyle = "rgba(207,250,254,0.18)";
  ctx.fillRect(chartLeft, chartTop + chartH, chartW, 2);
  ctx.textAlign = "left";

  // 구간 스플릿 표
  const footerH = 116;
  const tableTop = chartTop + chartH + 70;
  const tableBottom = H - footerH;
  const availH = tableBottom - tableTop;
  const headerH = 34;
  const rowsAreaH = availH - headerH;
  const hasHr = laps.some((l) => l.avgHr !== null);

  let cols = 1;
  let rowsPerCol = n;
  let minRowH = 44;
  let rowH = rowsAreaH / n;
  if (rowH < minRowH) {
    cols = 2;
    rowsPerCol = Math.ceil(n / 2);
    rowH = rowsAreaH / rowsPerCol;
    minRowH = 32;
  }
  if (rowH < minRowH) {
    rowsPerCol = Math.max(1, Math.floor(rowsAreaH / minRowH));
    rowH = rowsAreaH / rowsPerCol;
  }
  const maxShow = cols * rowsPerCol;
  let shown: (ShareLap | null)[] = laps;
  let overflow = 0;
  if (n > maxShow) {
    overflow = n - (maxShow - 1);
    shown = [...laps.slice(0, maxShow - 1), laps[n - 1]];
  }
  const fontSize = clamp(Math.round(rowH * 0.48), 17, 28);
  const colW = cols === 2 ? (W - SIDE * 2 - 28) / 2 : W - SIDE * 2;

  for (let c = 0; c < cols; c += 1) {
    const colX = SIDE + c * (colW + 28);
    // 헤더
    ctx.font = `800 ${clamp(fontSize - 4, 13, 18)}px ${body}`;
    ctx.fillStyle = "rgba(103,232,249,0.85)";
    ctx.textAlign = "left";
    const hx = [0, 0.16, 0.4, 0.65, 0.87];
    const paceX = hasHr ? hx[3] : 0.69;
    ctx.fillText("구간", colX + colW * hx[0] + 8, tableTop + 20);
    ctx.fillText("거리(km)", colX + colW * hx[1], tableTop + 20);
    ctx.fillText("시간", colX + colW * hx[2], tableTop + 20);
    ctx.fillText("페이스", colX + colW * paceX, tableTop + 20);
    if (hasHr) ctx.fillText("심박", colX + colW * hx[4], tableTop + 20);
    ctx.fillStyle = "rgba(103,232,249,0.28)";
    ctx.fillRect(colX, tableTop + headerH - 6, colW, 1.5);

    const colLaps = shown.slice(c * rowsPerCol, c * rowsPerCol + rowsPerCol);
    colLaps.forEach((lap, r) => {
      if (!lap) return;
      const rowY = tableTop + headerH + r * rowH;
      const isBest = lap.index === fastest.index;
      const isOverflowRow = overflow > 0 && c === cols - 1 && r === colLaps.length - 1;
      if (isOverflowRow) {
        ctx.font = `700 ${fontSize - 2}px ${body}`;
        ctx.fillStyle = "rgba(207,250,254,0.62)";
        ctx.fillText(`… 외 ${overflow}구간 · 마지막 ${lap.index}구간`, colX + 8, rowY + rowH * 0.68);
        return;
      }
      if (r % 2 === 0) {
        roundRectPath(ctx, colX, rowY + 3, colW, rowH - 6, 10);
        ctx.fillStyle = "rgba(255,255,255,0.045)";
        ctx.fill();
      }
      if (isBest) {
        roundRectPath(ctx, colX, rowY + 3, colW, rowH - 6, 10);
        ctx.fillStyle = "rgba(251,191,36,0.12)";
        ctx.fill();
      }
      const baseY = rowY + rowH * 0.68;
      ctx.textAlign = "left";
      ctx.font = `900 ${fontSize}px ${mono}`;
      ctx.fillStyle = isBest ? "#fde68a" : "#67e8f9";
      ctx.fillText(String(lap.index).padStart(2, "0"), colX + colW * hx[0] + 8, baseY);
      ctx.font = `700 ${fontSize}px ${mono}`;
      ctx.fillStyle = isBest ? "#fde68a" : "rgba(224,242,254,0.85)";
      ctx.fillText(formatShareKm(lap.distanceKm), colX + colW * hx[1], baseY);
      ctx.fillStyle = "#ffffff";
      ctx.fillText(formatShareClock(lap.durationSeconds), colX + colW * hx[2], baseY);
      ctx.fillStyle = isBest ? "#fde68a" : "#e0f2fe";
      ctx.fillText(`${formatSharePace(lap.paceSecPerKm)}`, colX + colW * paceX, baseY);
      if (hasHr) {
        ctx.font = `700 ${fontSize - 2}px ${mono}`;
        ctx.fillStyle = "rgba(207,250,254,0.7)";
        ctx.fillText(lap.avgHr ? `${lap.avgHr}` : "-", colX + colW * hx[4], baseY);
      }
    });
  }

  // 하단: 이름 · 크루 · 브랜드 마크 (중복 도메인 문구는 넣지 않는다)
  const footY = H - 62;
  drawNameCrewInline(ctx, o, SIDE, footY, {
    nameSize: 40,
    crewSize: 25,
    color: "#ffffff",
    crewColor: "rgba(207,250,254,0.8)",
    maxWidth: W - SIDE * 2 - 190,
  });
  if (o.show.watermark) {
    drawWatermark(ctx, BRAND_MARK, W - SIDE, footY, {
      size: 21,
      color: "rgba(207,250,254,0.75)",
      align: "right",
      spacing: 3,
    });
  }
}

/* ── 템플릿 6~8: 월간 마일리지 해금 스페셜 ───────────────────────── */

type SpecialVariant = "ice" | "gold" | "obsidian";

type SpecialPalette = {
  bg: [string, string, string, string];
  ink: string;
  sub: string;
  faint: string;
  accent: string;
  titleGrad: [string, string, string];
  crestGrad: [string, string];
  ringGrad: [string, string, string];
  frameGrad: [string, string];
  fadeColor: string;
  photoTint: string;
  clubTitle: string;
  edition: string;
  emoji: string;
};

const SPECIAL_PALETTES: Record<SpecialVariant, SpecialPalette> = {
  ice: {
    bg: ["#eaf6ff", "#c7e6ff", "#e0f2fe", "#f8fafc"],
    ink: "#0b1b3a",
    sub: "rgba(11,27,58,0.72)",
    faint: "rgba(11,27,58,0.16)",
    accent: "#0284c7",
    titleGrad: ["#0c4a6e", "#0ea5e9", "#1e3a8a"],
    crestGrad: ["#ffffff", "#bae6fd"],
    ringGrad: ["#f8fafc", "#7dd3fc", "#0369a1"],
    frameGrad: ["rgba(255,255,255,0.95)", "rgba(56,189,248,0.65)"],
    fadeColor: "#eaf6ff",
    photoTint: "rgba(186,230,253,0.34)",
    clubTitle: "100 KM CLUB",
    edition: "ICE CHROME EDITION",
    emoji: "🧊",
  },
  gold: {
    bg: ["#0c0a09", "#1c1917", "#292524", "#0c0a09"],
    ink: "#fdf6e3",
    sub: "rgba(253,230,138,0.72)",
    faint: "rgba(253,230,138,0.16)",
    accent: "#f5c04d",
    titleGrad: ["#fff7d6", "#f5c04d", "#b7791f"],
    crestGrad: ["#3f2c0f", "#16120c"],
    ringGrad: ["#fff3c4", "#f5c04d", "#a16207"],
    frameGrad: ["rgba(255,233,168,0.95)", "rgba(183,121,31,0.75)"],
    fadeColor: "#0c0a09",
    photoTint: "rgba(12,10,9,0.42)",
    clubTitle: "200 KM CLUB",
    edition: "GOLD EDITION",
    emoji: "🥇",
  },
  obsidian: {
    bg: ["#020617", "#0b1120", "#111827", "#020617"],
    ink: "#f8fafc",
    sub: "rgba(203,213,225,0.72)",
    faint: "rgba(226,232,240,0.14)",
    accent: "#a78bfa",
    titleGrad: ["#ffffff", "#c4b5fd", "#818cf8"],
    crestGrad: ["#1e1b4b", "#020617"],
    ringGrad: ["#e2e8f0", "#a78bfa", "#4338ca"],
    frameGrad: ["rgba(226,232,240,0.75)", "rgba(124,58,237,0.65)"],
    fadeColor: "#020617",
    photoTint: "rgba(2,6,23,0.56)",
    clubTitle: "300 KM CLUB",
    edition: "OBSIDIAN ELITE",
    emoji: "💎",
  },
};

function drawSpecial(d: DrawCtx, variant: SpecialVariant): void {
  const { ctx, W, H, o, rec, body, mono, hero, metrics, badge, ratio } = d;
  const pal = SPECIAL_PALETTES[variant];

  // 배경 (사진이 있으면 사진 + 틴트 → 하단은 팔레트 색으로 페이드)
  if (o.photo) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();
    drawImageCover(ctx, o.photo, 0, 0, W, H, o.photoPosX, o.photoPosY);
    const dim = clamp(o.photoDim + 0.08, 0, 0.9);
    if (dim > 0) {
      ctx.fillStyle = `rgba(2,6,23,${dim})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.fillStyle = pal.photoTint;
    ctx.fillRect(0, 0, W, H);
    const fade = ctx.createLinearGradient(0, H * 0.3, 0, H * 0.68);
    fade.addColorStop(0, "rgba(0,0,0,0)");
    // hex → rgba
    const fc = pal.fadeColor;
    const r = parseInt(fc.slice(1, 3), 16);
    const g = parseInt(fc.slice(3, 5), 16);
    const b = parseInt(fc.slice(5, 7), 16);
    fade.addColorStop(0.62, `rgba(${r},${g},${b},0.86)`);
    fade.addColorStop(1, `rgba(${r},${g},${b},1)`);
    ctx.fillStyle = fade;
    ctx.fillRect(0, H * 0.3, W, H * 0.7);
    ctx.restore();
  } else {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, pal.bg[0]);
    bg.addColorStop(0.4, pal.bg[1]);
    bg.addColorStop(0.75, pal.bg[2]);
    bg.addColorStop(1, pal.bg[3]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
  }

  // 장식 패턴
  ctx.save();
  if (variant === "ice") {
    // 크롬 광택 대각선 스트라이프
    ctx.translate(W / 2, H / 2);
    ctx.rotate(-Math.PI / 7);
    for (let i = -8; i <= 8; i += 1) {
      const x = i * 132;
      const line = ctx.createLinearGradient(x, -H, x + 54, H);
      line.addColorStop(0, "rgba(255,255,255,0)");
      line.addColorStop(0.5, i % 3 === 0 ? "rgba(255,255,255,0.36)" : "rgba(255,255,255,0.14)");
      line.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = line;
      ctx.fillRect(x, -H, i % 3 === 0 ? 22 : 8, H * 2);
    }
  } else if (variant === "gold") {
    const glow = ctx.createRadialGradient(W * 0.5, H * 0.2, 0, W * 0.5, H * 0.2, W * 0.72);
    glow.addColorStop(0, "rgba(245,192,77,0.26)");
    glow.addColorStop(1, "rgba(245,192,77,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(245,192,77,0.08)";
    ctx.lineWidth = 2;
    for (let i = -2; i <= 14; i += 1) {
      ctx.beginPath();
      ctx.moveTo(0, i * 120);
      ctx.lineTo(W, i * 120 + W * 0.5);
      ctx.stroke();
    }
  } else {
    const glow = ctx.createRadialGradient(W * 0.82, H * 0.14, 0, W * 0.82, H * 0.14, W * 0.7);
    glow.addColorStop(0, "rgba(124,58,237,0.32)");
    glow.addColorStop(1, "rgba(124,58,237,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    const glow2 = ctx.createRadialGradient(W * 0.12, H * 0.82, 0, W * 0.12, H * 0.82, W * 0.6);
    glow2.addColorStop(0, "rgba(56,189,248,0.16)");
    glow2.addColorStop(1, "rgba(56,189,248,0)");
    ctx.fillStyle = glow2;
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(167,139,250,0.07)";
    ctx.lineWidth = 2;
    for (let i = 0; i < 10; i += 1) {
      ctx.beginPath();
      ctx.moveTo(i * 140 - H * 0.2, 0);
      ctx.lineTo(i * 140 + H * 0.4, H);
      ctx.stroke();
    }
  }
  ctx.restore();

  // 프레임
  const frameInset = 34;
  const frameGrad = ctx.createLinearGradient(0, 0, W, H);
  frameGrad.addColorStop(0, pal.frameGrad[0]);
  frameGrad.addColorStop(0.5, "rgba(255,255,255,0.18)");
  frameGrad.addColorStop(1, pal.frameGrad[1]);
  roundRectPath(ctx, frameInset, frameInset, W - frameInset * 2, H - frameInset * 2, 54);
  ctx.strokeStyle = frameGrad;
  ctx.lineWidth = 4;
  ctx.stroke();
  roundRectPath(ctx, frameInset + 16, frameInset + 16, W - (frameInset + 16) * 2, H - (frameInset + 16) * 2, 42);
  ctx.strokeStyle = variant === "ice" ? "rgba(3,105,161,0.14)" : "rgba(255,255,255,0.1)";
  ctx.lineWidth = 2;
  ctx.stroke();

  const square = ratio === "1:1";
  const scale = square ? 0.84 : 1;

  // 상단 바
  const topY = 86;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.font = `800 22px ${body}`;
  ctx.fillStyle = pal.sub;
  const spTopCaption = o.show.watermark ? BRAND_MARK : o.show.activity ? rec.activityLabel : "";
  if (spTopCaption) tracked(ctx, 5, () => ctx.fillText(spTopCaption, SIDE, topY));
  if (o.show.date) {
    ctx.textAlign = "right";
    ctx.font = `700 23px ${body}`;
    ctx.fillStyle = pal.sub;
    ctx.fillText(rec.dateLabel, W - SIDE, topY);
    ctx.textAlign = "left";
  }

  // 크레스트 (원형 메달)
  const crestCy = Math.round(H * (square ? 0.2 : ratio === "9:16" ? 0.15 : 0.165));
  const R = Math.round(112 * scale);
  const ring = ctx.createLinearGradient(W / 2 - R, crestCy - R, W / 2 + R, crestCy + R);
  ring.addColorStop(0, pal.ringGrad[0]);
  ring.addColorStop(0.5, pal.ringGrad[1]);
  ring.addColorStop(1, pal.ringGrad[2]);
  ctx.beginPath();
  ctx.arc(W / 2, crestCy, R, 0, Math.PI * 2);
  const crestFill = ctx.createLinearGradient(W / 2, crestCy - R, W / 2, crestCy + R);
  crestFill.addColorStop(0, pal.crestGrad[0]);
  crestFill.addColorStop(1, pal.crestGrad[1]);
  ctx.fillStyle = crestFill;
  ctx.fill();
  ctx.strokeStyle = ring;
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(W / 2, crestCy, R - 16, 0, Math.PI * 2);
  ctx.strokeStyle = variant === "ice" ? "rgba(3,105,161,0.32)" : "rgba(255,255,255,0.32)";
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 8]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${Math.round(R * 1.02)}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
  ctx.fillText(pal.emoji, W / 2, crestCy + 4);
  ctx.textBaseline = "alphabetic";

  // 클럽 타이틀 + 에디션
  const titleSize = Math.round(74 * scale);
  ctx.textAlign = "center";
  ctx.font = `900 ${titleSize}px ${body}`;
  tracked(ctx, 4, () => {
    fillGradientText(ctx, pal.clubTitle, W / 2, crestCy + R + Math.round(titleSize * 1.06), pal.titleGrad, crestCy + R + titleSize * 0.2, crestCy + R + titleSize * 1.1);
  });
  const editionSize = Math.round(24 * scale);
  ctx.font = `800 ${editionSize}px ${body}`;
  ctx.fillStyle = pal.sub;
  tracked(ctx, 6, () => ctx.fillText(pal.edition, W / 2, crestCy + R + Math.round(titleSize * 1.06) + Math.round(editionSize * 1.75)));

  // 히어로 (오늘의 기록 거리/시간)
  const heroBase = Math.round(H * (square ? 0.63 : ratio === "9:16" ? 0.55 : 0.56));
  if (hero) {
    const labelY = heroBase - Math.round((square ? 150 : 190) * 0.86) - 26;
    ctx.font = `800 22px ${body}`;
    ctx.fillStyle = pal.sub;
    tracked(ctx, 4, () =>
      ctx.fillText(o.show.activity ? `${rec.activityEmoji} ${rec.activityLabel}` : hero.label, W / 2, labelY),
    );
    const unitW = hero.unit ? 120 : 0;
    const hs = fitFontSize(ctx, hero.value, 900, square ? 168 : 214, mono, W - SIDE * 2 - unitW, 70);
    ctx.font = `900 ${hs}px ${mono}`;
    const nw = ctx.measureText(hero.value).width;
    ctx.font = `800 ${Math.round(hs * 0.3)}px ${body}`;
    const uw = hero.unit ? ctx.measureText(hero.unit).width + 16 : 0;
    const totalW = nw + uw;
    const startX = (W - totalW) / 2;
    ctx.textAlign = "left";
    ctx.font = `900 ${hs}px ${mono}`;
    fillGradientText(ctx, hero.value, startX, heroBase, pal.titleGrad, heroBase - hs * 0.78, heroBase);
    if (hero.unit) {
      ctx.font = `800 ${Math.round(hs * 0.3)}px ${body}`;
      ctx.fillStyle = pal.ink;
      ctx.fillText(hero.unit, startX + nw + 16, heroBase);
    }
    ctx.textAlign = "center";
  }

  // 보조 지표 (2~3열, 중앙 정렬)
  if (metrics.length > 0) {
    const colW = Math.min(300, (W - SIDE * 2) / metrics.length);
    const totalW = colW * metrics.length;
    const startX = (W - totalW) / 2;
    const labelY = heroBase + (square ? 70 : 92);
    for (let i = 0; i < metrics.length; i += 1) {
      const m = metrics[i];
      const cx = startX + colW * i + colW / 2;
      ctx.textAlign = "center";
      ctx.font = `700 21px ${body}`;
      ctx.fillStyle = pal.sub;
      tracked(ctx, 2, () => ctx.fillText(m.label, cx, labelY));
      const valText = m.unit ? `${m.value} ${m.unit}` : m.value;
      const vs = fitFontSize(ctx, valText, 800, 42, body, colW - 26, 20);
      ctx.font = `800 ${vs}px ${body}`;
      ctx.fillStyle = pal.ink;
      ctx.fillText(valText, cx, labelY + 58);
    }
    // 구분 점
    ctx.fillStyle = pal.faint;
    for (let i = 1; i < metrics.length; i += 1) {
      const x = startX + colW * i;
      ctx.beginPath();
      ctx.arc(x, labelY + 20, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 이름 · 크루
  const nameY = H - (square ? 148 : 186);
  if (o.show.name || o.show.crew) {
    drawNameCrewInline(ctx, o, W / 2, nameY, {
      nameSize: 52,
      crewSize: 29,
      color: pal.ink,
      crewColor: pal.sub,
      maxWidth: W - SIDE * 2 - 120,
      align: "center",
    });
  }

  // 뱃지 도장 (우상단, 크레스트 옆)
  if (badge) {
    drawBadgeSeal(
      ctx,
      W - (square ? 108 : 132),
      Math.round(H * (square ? 0.175 : 0.155)),
      Math.round(52 * scale),
      badge,
      variant === "ice" ? "ink" : variant === "gold" ? "gold" : "light",
    );
  }

}

/* ── 메인 렌더 ───────────────────────────────────────────────── */

export function renderShareCard(canvas: HTMLCanvasElement, options: ShareCardRenderOptions): void {
  const ratioDef = SHARE_RATIOS.find((r) => r.id === options.ratio) ?? SHARE_RATIOS[1];
  const W = ratioDef.w;
  const H = ratioDef.h;
  if (canvas.width !== W) canvas.width = W;
  if (canvas.height !== H) canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  const body = getBodyFont(ctx);
  const mono = MONO_FONT;

  const hero = heroOf(options);
  const d: DrawCtx = {
    ctx,
    W,
    H,
    ratio: options.ratio,
    o: options,
    rec: options.record,
    body,
    mono,
    hero,
    metrics: allMetrics(options).filter((m) => m.key !== hero?.key),
    badge: badgeStampOf(options),
  };

  switch (options.template) {
    case "clean":
      drawClean(d);
      break;
    case "classic":
      drawClassic(d);
      break;
    case "cinematic":
      drawCinematic(d);
      break;
    case "editorial":
      drawEditorial(d);
      break;
    case "laps":
      drawLaps(d);
      break;
    case "ice100":
      drawSpecial(d, "ice");
      break;
    case "gold200":
      drawSpecial(d, "gold");
      break;
    case "obsidian300":
      drawSpecial(d, "obsidian");
      break;
    default:
      drawClean(d);
      break;
  }

  if (options.locked && options.lockedLabel) {
    drawLockedOverlay(ctx, W, H, options.lockedLabel);
  }
  ctx.restore();
}

/** ObjectURL → HTMLImageElement (실패 시 null) */
export function loadShareImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export function canvasToPngBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("PNG 생성에 실패했습니다."));
    }, "image/png");
  });
}

/** 랩타임 유무와 무관하게 랩 표시용으로 쓰는 타입 재노출 */
export type { ShareLap };
