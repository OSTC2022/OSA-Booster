"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { AvatarCropModal } from "@/components/avatar-crop-modal";
import { BackButton } from "@/components/back-button";
import { CopyButton } from "@/components/copy-button";
import { CrewAvatar } from "@/components/crew-avatar";
import { CrewBadgeBoard } from "@/components/crew-badge-board";
import { CrewLiveHeroCard, type CrewLiveHeroStat } from "@/components/crew-live-hero-card";
import { H_CHIP_ACTIVE, H_CHIP_CLASS_COMPACT, H_CHIP_IDLE } from "@/components/h-scroll-chips";
import { JoinRequestsPanel } from "@/components/join-requests-panel";
import { MemberAvatar } from "@/components/member-avatar";
import { compressCoverImage } from "@/components/image-uploader";
import { CreateCrewForm } from "@/components/create-crew-form";
import { CrewCodeReveal } from "@/components/crew-code-reveal";
import { CrewModal } from "@/components/crew-modal";
import {
  CARD_BORDER_STYLES,
  CARD_FONT_STYLES,
  cardBorderClass,
  cardFontClass,
  canUseCardStyles,
  normalizeBorderStyle,
  normalizeFontStyle,
} from "@/lib/card-styles";
import { CREW_DESCRIPTION_MAX, normalizeInstagramHandle } from "@/lib/account";
import {
  parseCrewCardCustomization,
  resolveCrewCardCustomization,
  type CrewCardCustomization,
} from "@/lib/crew-card-custom";
import { normalizeCrewCodeInput, validateCustomCrewCode } from "@/lib/crew-code";
import { formatKm, formatPhone } from "@/lib/format";
import { formatKoreanDate, isoToKstDateKey } from "@/lib/kst";
import { CREW_APPROVAL_THRESHOLD, CREW_PLANS, getPlan } from "@/lib/plans";
import { MAX_EXTRA_REGIONS, PROVINCES, citiesOfProvince, normalizeProvince, regionLabel, type CrewRegionEntry } from "@/lib/regions";
import { ACTIVITY_CATEGORIES, CATEGORY_LABELS } from "@/lib/rules";
import type { PendingJoinItem } from "@/lib/join-requests";
import { countEarnedCrewBadges, type CrewBadgeResult, type CrewBadgeStats } from "@/lib/crew-badges";
import type { CrewApprovalStatus, CrewPlan, CrewSubscriptionStatus } from "@/lib/types";



type Props = {
  crew: {
    id: string;
    name: string;
    tagline: string;
    color: string;
    avatarUrl: string;
    /** 크루방 히어로 카드 커버(단체사진) 이미지 URL — 없으면 빈 문자열 */
    coverImageUrl?: string;
    inviteCode: string;
    region: string;
    regionCity: string;
    mainSpot: string;
    extraRegions?: CrewRegionEntry[];
    approvalStatus: CrewApprovalStatus;
    description: string;
    regularRunInfo: string;
    instagramHandle?: string;
    cardBorderStyle: string;
    cardFontStyle: string;
    /** MY CREW 카드 꾸미기 (상단 바·글로우·대표 뱃지) — 서버에서 해석한 저장값 */
    cardCustomization?: CrewCardCustomization;
    plan: CrewPlan;
    status: CrewSubscriptionStatus;
    trialEndsAt: string | null;
    currentPeriodEnd: string | null;
    cancelAtPeriodEnd: boolean;
    trialDaysLeft: number | null;
    /** 신규 크루원 모집 여부 — false 면 '모집 마감' 배지 + '크루원 다시 받기' 버튼 */
    acceptingMembers: boolean;
  };
  siteUrl: string;
  teams: { id: string; name: string; color: string; memberCount: number; totalKm: number }[];
  members: {
    id: string;
    name: string;
    avatarUrl?: string | null;
    phone: string;
    teamId: string | null;
    crewRole: string;
    joinedAt: string;
    garminConnected: boolean;
    totalKm: number;
    runCount: number;
  }[];
  season: {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    phase: "scheduled" | "active" | "ended";
    startsAt: string | null;
    endsAt: string | null;
    defaults: {
      allowedTypes: string[];
      minDistanceKm: number;
      dailyMaxKm: number;
      weekendBonusMultiplier: number;
    };
  } | null;
  entry: {
    teamTargetKm: number;
    allowedTypes: string[] | null;
    minDistanceKm: number | null;
    dailyMaxKm: number | null;
    weekendBonusMultiplier: number | null;
  } | null;
  justCreated?: boolean;
  /** 로그인한 본인(크루원 id·역할) — 역할 관리 버튼 표시용 */
  viewerId: string;
  viewerRole: string;
  /** 플랫폼 총괄 관리자 — 크루장이 아니어도 멤버 탭에서 직급 변경·크루장 지정 가능 */
  viewerIsAdmin?: boolean;
  /** 플랫폼 총관리자 보기 중 표시할 크루 이름 — 상단에 "← 크루 관리 (총관리자 보기: ○○)" 배너 표시 */
  adminViewingCrew?: string | null;
  /** 새 크루를 더 만들 수 있는 회원(최대 2개, 0~1개 가입) — 헤더에 파란 글씨 `+ 크루 생성` 표시 */
  canCreateCrew?: boolean;
  /** /crew?create=1 — 새 크루 개설 폼을 열어 둔 채 시작 */
  openCreateForm?: boolean;
  /** /crew?tab=approvals · tab=badges — 특정 탭을 연 상태로 시작 */
  initialTab?: ConsoleTab;
  /** 멤버·승인 탭의 가입 신청 관리 */
  pendingJoinRequests: PendingJoinItem[];
  /** 크루 전용 단체 뱃지(31종) 판정 결과 */
  crewBadges: CrewBadgeResult[];
  crewBadgeStats: CrewBadgeStats;
  /** /crew 최상단 MY CREW 라이브 미리보기 카드용 서버 지표 */
  liveHero: {
    viewerName: string;
    teamName: string | null;
    teamColor: string | null;
    roleLabel: string | null;
    memberCount: number;
    memberAvatars: { id: string; name: string; avatarUrl: string | null }[];
    todayRunnerCount: number;
    sub3Count: number;
    monthlyKm: number;
    monthlyTargetKm: number;
    seasonKm: number;
    seasonRank: number | null;
    stats: CrewLiveHeroStat[];
    glow: "blue" | "gold" | null;
    /** 이 크루가 로그인 회원의 메인(대항전 대표) 크루인지 — undefined 면 미리보기 별표 숨김 */
    isCompetitionCrew?: boolean;
  };
};

export type ConsoleTab = "approvals" | "info" | "members" | "teams" | "badges" | "settings";
const CONSOLE_TABS: readonly { key: ConsoleTab; label: string }[] = [
  { key: "approvals", label: "가입 승인" },
  { key: "info", label: "기본정보·사진" },
  { key: "members", label: "멤버·역할" },
  { key: "teams", label: "팀·챌린지" },
  { key: "badges", label: "뱃지" },
  { key: "settings", label: "설정" },
];

type InfoSubTab = "code" | "photo" | "basic";
const INFO_SUBTABS: readonly { key: InfoSubTab; label: string }[] = [
  { key: "code", label: "코드·링크" },
  { key: "photo", label: "사진·커버" },
  { key: "basic", label: "기본 정보" },
];

const TEAM_COLORS = ["#2563eb", "#3b82f6", "#22c55e", "#a855f7", "#ec4899", "#06b6d4"];

export function CrewConsole({
  crew,
  siteUrl,
  teams,
  members,
  season,
  entry,
  justCreated = false,
  viewerId,
  viewerRole,
  viewerIsAdmin = false,
  adminViewingCrew = null,
  canCreateCrew = false,
  openCreateForm = false,
  initialTab,
  pendingJoinRequests,
  crewBadges,
  crewBadgeStats,
  liveHero,
}: Props) {
  const router = useRouter();
  const isOwner = viewerRole === "owner";
  /** 직급 변경(운영진 선임/해임·크루장 양도) 가능 여부 — 크루장 또는 플랫폼 총괄 관리자 */
  const canAssignRole = isOwner || viewerIsAdmin;
  const plan = getPlan(crew.plan);
  // 크루 코드 — 입력 즉시 라이브 미리보기(입장 링크) 및 코드 공개 버튼에 반영, 저장 시 DB 반영
  const [inviteCodeInput, setInviteCodeInput] = useState(crew.inviteCode);
  useEffect(() => {
    setInviteCodeInput(crew.inviteCode);
  }, [crew.inviteCode]);
  const liveInviteCode = normalizeCrewCodeInput(inviteCodeInput) || crew.inviteCode;
  const inviteLink = `${siteUrl}/login?code=${liveInviteCode}`;
  const pending = crew.approvalStatus !== "approved";
  const approvalCount = members.length;
  const approvalPct = Math.min(100, Math.round((approvalCount / CREW_APPROVAL_THRESHOLD) * 100));
  const earnedCrewBadgeCount = crewBadges.filter((b) => b.earned).length;

  // 한 줄 가로 슬라이드 설정 탭 — 클릭한 탭 섹션만 표시
  //  · ?tab=approvals(가입 승인 직행) · 대기 중인 가입 신청이 있으면 가입 승인 탭을 자동으로 연다
  const [tab, setTab] = useState<ConsoleTab>(
    initialTab ?? (pendingJoinRequests.length > 0 ? "approvals" : "info"),
  );
  // 신규 크루원 모집 여부 — 서버 props(crew.acceptingMembers)와 동기화, 토글 즉시 반영
  const [accepting, setAccepting] = useState(crew.acceptingMembers);
  useEffect(() => {
    setAccepting(crew.acceptingMembers);
  }, [crew.acceptingMembers]);
  // 새 크루 개설 폼 펼침 상태 — 다른 크루에 남은 자리(최대 2개)가 있을 때 `+ 크루 생성`으로 연다
  const [showCreateCrew, setShowCreateCrew] = useState(canCreateCrew && openCreateForm);
  // 기본정보·사진 탭 안쪽 — 가로 슬라이드 서브탭(코드·링크 / 사진·커버 / 기본 정보)
  const [infoSub, setInfoSub] = useState<InfoSubTab>("code");
  // MY CREW 카드 라이브 미리보기는 기본 접힘 — 상단 `카드 미리보기` 칩으로 펼친다
  const [showLivePreview, setShowLivePreview] = useState(false);
  const tabScrollerRef = useRef<HTMLDivElement>(null);

  // 해시(#approvals · #join-requests · #badges · #plans 등)로 들어오면 해당 탭을 바로 연다
  useEffect(() => {
    function applyHash() {
      const h = window.location.hash.replace(/^#/, "");
      if (!h) return;
      if (h === "badges" || h.startsWith("crew-badge")) setTab("badges");
      else if (h === "plans" || h === "settings" || h === "card-style") setTab("settings");
      else if (h === "approvals" || h === "join-requests" || h === "join-request") setTab("approvals");
      else if (h === "approval-status" || h.startsWith("member")) setTab("members");
      else if (h === "teams" || h === "season" || h === "challenge") setTab("teams");
      else if (h === "info" || h === "crew-info") setTab("info");
    }
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, []);

  // 가입 승인 탭이 열리면 탭 줄 + 승인 섹션을 화면 맨 위로 바로 보여 준다
  //  · 알림(🔔) 클릭·?tab=approvals 로 들어온 경우 MY CREW 미리보기 카드에 밀리지 않게 승인 목록부터 노출
  //  · 스크롤 기준을 탭 줄에 맞춰 스티키 헤더 아래에 탭·모집 상태·신청자 카드가 한 화면에 깔끔하게 들어온다
  useEffect(() => {
    if (tab !== "approvals") return;
    const raf = window.requestAnimationFrame(() => {
      const el = document.getElementById("crew-console-tabs-wrap");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [tab]);

  // 활성 탭이 모바일 가로 스크롤 밖이면 가운데로 부드럽게 이동
  useEffect(() => {
    const el = tabScrollerRef.current;
    if (!el) return;
    const active = el.querySelector<HTMLElement>('[data-console-tab-active="true"]');
    if (!active) return;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    const target = active.offsetLeft - (el.clientWidth - active.offsetWidth) / 2;
    el.scrollTo({ left: Math.max(0, Math.min(max, Math.round(target))), behavior: "smooth" });
  }, [tab]);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  // 성공 알림은 상단 고정 플로팅 토스트로 잠깐(2.2초)만 보여 준다 — 레이아웃 밀림(CLS) 0
  const [toastSeq, setToastSeq] = useState(0);
  useEffect(() => {
    if (!message || message.type !== "ok") return;
    setToastSeq((n) => n + 1);
    const timer = window.setTimeout(() => {
      setMessage((prev) => (prev === message ? null : prev));
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [message]);
  /** 대표 사진 원형 크롭·줌 편집 모달에 올린 원본 파일 */
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  // 크루장 위임 확인 모달
  const [transferTarget, setTransferTarget] = useState<{ id: string; name: string } | null>(null);
  const [transferDemote, setTransferDemote] = useState<"manager" | "member">("manager");
  const [removeTarget, setRemoveTarget] = useState<{ id: string; name: string } | null>(null);
  const canRemoveMembers = isOwner || viewerRole === "manager" || viewerIsAdmin;

  // 크루 정보
  const [name, setName] = useState(crew.name);
  const [tagline, setTagline] = useState(crew.tagline);
  const [color, setColor] = useState(crew.color);
  const [avatarUrl, setAvatarUrl] = useState(crew.avatarUrl ?? "");
  const [coverUrl, setCoverUrl] = useState(crew.coverImageUrl ?? "");
  const [region, setRegion] = useState(normalizeProvince(crew.region));
  const [regionCity, setRegionCity] = useState(crew.regionCity);
  const [mainSpot, setMainSpot] = useState(crew.mainSpot);
  const [extraRegions, setExtraRegions] = useState<CrewRegionEntry[]>(crew.extraRegions ?? []);
  const [description, setDescription] = useState(crew.description ?? "");
  const [regularRunInfo, setRegularRunInfo] = useState(crew.regularRunInfo ?? "");
  const [instagramHandle, setInstagramHandle] = useState(crew.instagramHandle ?? "");
  const cityOptions = citiesOfProvince(region);
  const [cardBorder, setCardBorder] = useState(normalizeBorderStyle(crew.cardBorderStyle));
  const [cardFont, setCardFont] = useState(normalizeFontStyle(crew.cardFontStyle));
  // MY CREW 카드 꾸미기 — ⚙ 저장 후 router.refresh() 로 내려오는 서버값을 해금 조건에 맞게 해석
  const cardCustom = resolveCrewCardCustomization(
    crew.cardCustomization ?? parseCrewCardCustomization(null),
    { earnedBadges: countEarnedCrewBadges(crewBadges) },
  );
  const subscribedForStyle = canUseCardStyles(crew.status);

  // 시즌 룰
  const [useDefaults, setUseDefaults] = useState(
    entry ? entry.minDistanceKm === null && entry.dailyMaxKm === null : true,
  );
  const [targetKm, setTargetKm] = useState(String(entry?.teamTargetKm ?? 200));
  const [allowedTypes, setAllowedTypes] = useState<string[]>(
    entry?.allowedTypes ?? season?.defaults.allowedTypes ?? [...ACTIVITY_CATEGORIES],
  );
  const [minDistance, setMinDistance] = useState(
    String(entry?.minDistanceKm ?? season?.defaults.minDistanceKm ?? 1),
  );
  const [dailyMax, setDailyMax] = useState(
    String(entry?.dailyMaxKm ?? season?.defaults.dailyMaxKm ?? 20),
  );
  const [weekendBonus, setWeekendBonus] = useState(
    String(entry?.weekendBonusMultiplier ?? season?.defaults.weekendBonusMultiplier ?? 1.2),
  );

  // 팀 추가
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamColor, setNewTeamColor] = useState(TEAM_COLORS[1]);

  async function post(url: string, body: Record<string, unknown>, key: string) {
    setBusyKey(key);
    setMessage(null);
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // crewId 를 항상싣는다 — 플랫폼 총관리자가 운영자 콘솔에서 다른 크루를 열어 수정할 때도 그 크루에 저장
        body: JSON.stringify({ ...body, crewId: crew.id }),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "요청을 처리하지 못했습니다.");
      }
      return data;
    } finally {
      setBusyKey(null);
    }
  }

  async function run(key: string, url: string, body: Record<string, unknown>, okText: string) {
    try {
      await post(url, body, key);
      setMessage({ type: "ok", text: okText });
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "오류가 발생했습니다." });
    }
  }

  /** 크루원 모집 마감 / 다시 받기 — 즉시 API 반영 + 2.2초 플로팅 토스트 */
  async function toggleRecruiting() {
    if (busyKey === "recruiting") return;
    const next = !accepting;
    try {
      await post("/api/crew/settings", { acceptingMembers: next }, "recruiting");
      setAccepting(next);
      setMessage({
        type: "ok",
        text: next ? "신규 가입 신청을 다시 받습니다." : "신규 가입 신청을 중단했습니다.",
      });
      router.refresh();
    } catch (err) {
      setMessage({
        type: "err",
        text: err instanceof Error ? err.message : "모집 상태를 바꾸지 못했습니다.",
      });
    }
  }

  /** 대표 사진 선택 — 바로 저장하지 않고 원형 미리보기 편집 모달을 띄운다 */
  function handleAvatarFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setMessage({ type: "err", text: "이미지 파일(png·jpg·webp)만 올릴 수 있어요." });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setMessage({ type: "err", text: "8MB 이하 이미지를 올려 주세요." });
      return;
    }
    setAvatarFile(file);
  }

  /** 원형 틀에 맞춘 256×256 JPEG(data URL)를 서버에 저장 */
  async function applyCroppedAvatar(dataUrl: string) {
    try {
      await post("/api/crew/settings", { avatarUrl: dataUrl }, "avatar");
      setAvatarUrl(dataUrl);
      setAvatarFile(null);
      setMessage({ type: "ok", text: "크루 대표 사진을 저장했습니다." });
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "사진을 저장하지 못했습니다." });
    }
  }

  /** 크루방 히어로 커버(단체사진) — 브라우저 압축 후 업로드/교체 */
  async function handleCoverFile(file: File) {
    setMessage(null);
    if (!file.type.startsWith("image/")) {
      setMessage({ type: "err", text: "이미지 파일(jpg·png·webp)만 올릴 수 있습니다." });
      return;
    }
    setBusyKey("cover");
    try {
      const { blob } = await compressCoverImage(file);
      const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
      const form = new FormData();
      form.append("file", new File([blob], `cover.${ext}`, { type: blob.type }));
      const res = await fetch(`/api/crew/cover?crewId=${encodeURIComponent(crew.id)}`, { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true || typeof data.url !== "string") {
        throw new Error(typeof data.error === "string" ? data.error : "커버 사진을 저장하지 못했습니다.");
      }
      setCoverUrl(data.url);
      setMessage({ type: "ok", text: "크루방 커버 사진을 저장했습니다." });
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "커버 사진을 저장하지 못했습니다." });
    } finally {
      setBusyKey(null);
    }
  }

  async function removeCover() {
    setMessage(null);
    setBusyKey("cover");
    try {
      const res = await fetch(`/api/crew/cover?crewId=${encodeURIComponent(crew.id)}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "커버 사진을 삭제하지 못했습니다.");
      }
      setCoverUrl("");
      setMessage({ type: "ok", text: "크루방 커버 사진을 삭제했습니다." });
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "커버 사진을 삭제하지 못했습니다." });
    } finally {
      setBusyKey(null);
    }
  }

  async function saveInviteCode() {
    const result = validateCustomCrewCode(inviteCodeInput);
    if (!result.ok) {
      setMessage({ type: "err", text: result.error });
      return;
    }
    if (!result.code) {
      setMessage({ type: "err", text: "크루 코드는 영문·숫자 6~8자로 입력해 주세요." });
      return;
    }
    if (result.code === crew.inviteCode) {
      setMessage({ type: "ok", text: "현재 크루 코드와 같습니다. 바꾸려면 새 코드를 입력해 주세요." });
      return;
    }
    try {
      await post("/api/crew/settings", { inviteCode: result.code }, "invite-code");
      setInviteCodeInput(result.code);
      setMessage({
        type: "ok",
        text: `크루 코드를 ${result.code}(으)로 변경했습니다. 새 입장 링크 ${siteUrl}/login?code=${result.code} 가 바로 적용됩니다.`,
      });
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "크루 코드를 저장하지 못했습니다." });
    }
  }

  async function setMemberRole(m: { id: string; name: string }, role: "manager" | "member") {
    try {
      await post("/api/crew/roles", { action: "set-role", memberId: m.id, role }, `role-${m.id}`);
      setMessage({
        type: "ok",
        text:
          role === "manager"
            ? `${m.name} 님을 운영진으로 임명했습니다.`
            : `${m.name} 님의 운영진을 해제했습니다.`,
      });
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "오류가 발생했습니다." });
    }
  }

  async function confirmTransferOwner() {
    const target = transferTarget;
    if (!target) return;
    try {
      await post(
        "/api/crew/roles",
        { action: "transfer", memberId: target.id, demoteTo: transferDemote },
        "transfer-owner",
      );
      setTransferTarget(null);
      setMessage({
        type: "ok",
        text: `${target.name} 님에게 크루장을 넘겼습니다. 이제 ${target.name} 님이 크루장입니다.`,
      });
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "오류가 발생했습니다." });
    }
  }

  async function confirmRemoveMember() {
    const target = removeTarget;
    if (!target) return;
    try {
      await post("/api/crew/members/remove", { memberId: target.id }, "remove-member");
      setRemoveTarget(null);
      setMessage({ type: "ok", text: `${target.name} 님을 크루에서 내보냈습니다.` });
      router.refresh();
    } catch (err) {
      setMessage({ type: "err", text: err instanceof Error ? err.message : "오류가 발생했습니다." });
    }
  }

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
    return <span className="text-[11.5px] font-semibold text-slate-500">크루원</span>;
  }

  return (
    <div className="space-y-3">
      {/* 상단 — 컴팩트 헤더: ← 크루 관리 + 크루명·플랜 배지 + 한 줄 바로가기 슬라이드 칩 */}
      <div className="space-y-2">
        <div className="flex items-center gap-2">
          {adminViewingCrew ? (
            <BackButton href="/admin" fallbackHref="/admin" testId="crew-admin-back-link" />
          ) : (
            <BackButton fallbackHref="/home" testId="crew-console-back" />
          )}
          <h1 className="text-xl font-extrabold tracking-tight text-slate-900">크루 관리</h1>
          <div className="ml-auto flex min-w-0 items-center gap-1.5">
            <span
              className="max-w-[120px] truncate rounded-full px-2.5 py-1 text-[11px] font-extrabold"
              style={{ background: `${crew.color}22`, color: crew.color }}
            >
              {crew.name}
            </span>
            <span className="shrink-0 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-slate-700">
              {plan.name}
            </span>
            {pending && (
              <span className="shrink-0 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                승인 대기
              </span>
            )}
          </div>
        </div>
        {/* 운영자 콘솔에서 넘어온 경우 현재 어느 크루를 수정 중인지 한 줄로 표시 */}
        {adminViewingCrew ? (
          <div
            data-testid="crew-admin-view-banner"
            className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-[11.5px] font-bold text-blue-800"
          >
            <span data-testid="crew-admin-back-label">총관리자 보기: {adminViewingCrew}</span>
          </div>
        ) : null}
        {/* 바로가기 — 한 줄 가로 슬라이드 컴팩트 칩 */}
        <div
          data-testid="crew-console-shortcuts"
          className="no-scrollbar -mx-0.5 flex flex-nowrap items-center gap-1.5 snap-x snap-proximity overflow-x-auto px-0.5 py-0.5"
        >
          <a
            href={`/crews/${crew.id}/training`}
            data-testid="crew-shortcut-training"
            className={`${H_CHIP_CLASS_COMPACT} ${H_CHIP_ACTIVE}`}
          >
            주간 훈련표 →
          </a>
          <a
            href={`/crews/${crew.id}/marathon`}
            data-testid="crew-shortcut-marathon"
            className={`${H_CHIP_CLASS_COMPACT} ${H_CHIP_ACTIVE}`}
          >
            대회 일정 →
          </a>
          <a
            href={`/crews/${crew.id}`}
            data-testid="crew-shortcut-public"
            className={`${H_CHIP_CLASS_COMPACT} ${H_CHIP_IDLE}`}
          >
            공개 페이지
          </a>
          <a
            href={`/crews/${crew.id}/room`}
            data-testid="crew-shortcut-room"
            className={`${H_CHIP_CLASS_COMPACT} ${H_CHIP_IDLE}`}
          >
            크루방
          </a>
          <button
            type="button"
            data-testid="crew-live-preview-toggle"
            aria-expanded={showLivePreview}
            onClick={() => setShowLivePreview((v) => !v)}
            className={`${H_CHIP_CLASS_COMPACT} ${showLivePreview ? H_CHIP_ACTIVE : H_CHIP_IDLE}`}
          >
            {showLivePreview ? "카드 미리보기 접기" : "카드 미리보기 보기"}
          </button>
          {canCreateCrew ? (
            <button
              type="button"
              data-testid="console-create-crew-link"
              aria-expanded={showCreateCrew}
              onClick={() => setShowCreateCrew((v) => !v)}
              className={`${H_CHIP_CLASS_COMPACT} border-blue-200 bg-white text-blue-600 hover:bg-blue-50 hover:text-blue-700`}
            >
              + 크루 생성
            </button>
          ) : null}
        </div>
      </div>

      {canCreateCrew && showCreateCrew ? (
        <section className="panel p-4 sm:p-5" data-testid="create-crew-box">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-[14.5px] font-extrabold text-slate-900">✨ 새 크루 개설</h2>
              <p className="mt-1 text-[12px] text-slate-500">
                크루는 최대 2개까지 가입할 수 있어요. 새 크루를 만들면 내가 그 크루의 크루장이 되고, 원하는 영문·숫자
                6~8자 크루 코드를 직접 정할 수도 있어요(비우면 자동 발급).
              </p>
            </div>
            <button
              type="button"
              aria-label="새 크루 개설 폼 닫기"
              data-testid="console-create-crew-close"
              onClick={() => setShowCreateCrew(false)}
              className="shrink-0 rounded-full px-2 py-1 text-[12px] font-bold text-slate-400 transition hover:bg-sky-50 hover:text-slate-600"
            >
              ✕
            </button>
          </div>
          <div className="mt-3">
            <CreateCrewForm onCancel={() => setShowCreateCrew(false)} />
          </div>
        </section>
      ) : null}

      {justCreated && (
        <section className="panel relative overflow-hidden border-blue-200 p-5 sm:p-6">
          <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-sky-100 blur-3xl" />
          <div className="relative">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-emerald-700">개설 신청 완료</span>
              <span className="rounded-full bg-sky-50 px-2.5 py-1 text-slate-700">
                {plan.name} 플랜 · 무료 · 자동 발급
              </span>
            </div>
            <h2 className="mt-3 text-xl font-extrabold text-slate-900 sm:text-2xl">
              🎉 크루가 개설되었습니다! 고유 크루 코드가 자동으로 발급됐어요
            </h2>
            <p className="mt-1.5 text-[13px] leading-relaxed text-slate-700">
              아래 크루 코드를 크루원에게 공유하세요. 크루원이 회원가입하면서 크루 코드를 입력하면{" "}
              <b className="text-slate-900">{crew.name}</b> 크루방으로 바로 들어옵니다. 첫 신청자 포함{" "}
              {CREW_APPROVAL_THRESHOLD}명이 모이면 자동으로 정식 승인됩니다.
            </p>
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
              <div className="text-[10px] font-bold text-blue-600">내 크루 초대 (크루 코드·링크는 버튼을 눌러 복사)</div>
              <div className="mt-1.5">
                <CrewCodeReveal
                  code={liveInviteCode}
                  inviteLink={inviteLink}
                  testIdPrefix="console-created-code"
                  buttonClassName="btn-primary !px-3.5 !py-2 !text-[12.5px]"
                />
              </div>
            </div>
            <div className="mt-3">
              <Link href={`/crews/${crew.id}/room`} className="btn-ghost !px-3 !py-1.5 !text-[12px]">
                우리 크루방 입장 →
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 상단 — MY CREW 히어로 카드 라이브 미리보기(기본 접힘 · 상단 `카드 미리보기 보기` 칩으로 펼침)
          · 가입 승인 탭에서는 승인 목록이 첫 화면에 바로 보이도록 미리보기 카드를 접는다 */}
      {showLivePreview && tab !== "approvals" ? (
      <section data-testid="crew-live-preview-section" className="space-y-2">
        <CrewLiveHeroCard
          crewId={crew.id}
          name={name}
          tagline={tagline}
          color={color}
          avatarUrl={avatarUrl}
          coverUrl={coverUrl}
          inviteCode={liveInviteCode}
          inviteLink={inviteLink}
          instagramHandle={instagramHandle}
          cardBorderStyle={cardBorder}
          cardFontStyle={cardFont}
          glow={liveHero.glow}
          teamName={liveHero.teamName}
          teamColor={liveHero.teamColor}
          roleLabel={liveHero.roleLabel}
          memberCount={liveHero.memberCount}
          memberAvatars={liveHero.memberAvatars}
          todayRunnerCount={liveHero.todayRunnerCount}
          sub3Count={liveHero.sub3Count}
          monthlyKm={liveHero.monthlyKm}
          monthlyTargetKm={liveHero.monthlyTargetKm}
          stats={liveHero.stats}
          crewBadges={crewBadges}
          cardCustomization={cardCustom}
          pending={pending}
          isCompetitionCrew={liveHero.isCompetitionCrew}
        />
      </section>
      ) : null}

      {message?.type === "ok" && (
        <div
          className="pointer-events-none fixed inset-x-0 top-20 z-50 flex justify-center px-4"
          role="status"
          aria-live="polite"
        >
          <div
            key={toastSeq}
            data-testid="crew-console-toast"
            className="toast-pop max-w-[min(92vw,440px)] rounded-2xl border border-emerald-200 bg-white/95 px-4 py-2.5 text-center text-[13px] font-extrabold text-emerald-700 shadow-[0_12px_32px_-10px_rgba(16,185,129,0.45),0_4px_10px_rgba(15,23,42,0.06)] backdrop-blur"
          >
            {message.text}
          </div>
        </div>
      )}
      {message?.type === "err" && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-[13px] font-semibold text-red-600">
          {message.text}
        </div>
      )}

      {/* 카드 바로 아래 — 설정 메뉴 한 줄 가로 슬라이드 탭 (클릭한 탭 섹션만 표시) */}
      <div id="crew-console-tabs-wrap" className="scroll-mt-16 space-y-1.5">
        <div
          ref={tabScrollerRef}
          data-testid="crew-console-tabs"
          role="tablist"
          aria-label="크루 관리 메뉴"
          className="no-scrollbar -mx-0.5 flex flex-nowrap items-center gap-1.5 overflow-x-auto scroll-smooth px-0.5 py-0.5 pb-1 snap-x snap-proximity"
        >
          {CONSOLE_TABS.map((t) => {
            const active = tab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`crew-console-tab-${t.key}`}
                data-console-tab-active={active ? "true" : "false"}
                onClick={() => setTab(t.key)}
                className={`${H_CHIP_CLASS_COMPACT} ${active ? H_CHIP_ACTIVE : H_CHIP_IDLE}`}
              >
                {t.label}
                {t.key === "approvals" && pendingJoinRequests.length > 0 ? (
                  <span
                    data-testid="crew-console-tab-approvals-badge"
                    className="ml-0.5 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-extrabold text-amber-800"
                  >
                    대기 {pendingJoinRequests.length}
                  </span>
                ) : null}
                {t.key === "badges" ? (
                  <span className="ml-0.5 rounded-full bg-blue-100 px-1.5 py-0.5 text-[9.5px] font-extrabold text-blue-700">
                    {earnedCrewBadgeCount}/{crewBadges.length}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {pending && tab !== "members" ? (
          <button
            type="button"
            data-testid="crew-console-pending-banner"
            onClick={() => setTab("members")}
            className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-left text-[12px] font-bold text-amber-800 transition hover:bg-amber-100"
          >
            <span>
              ⏳ 크루 개설 승인 대기 중 (현재 {approvalCount} / {CREW_APPROVAL_THRESHOLD}명) — 멤버·역할 탭에서 확인
            </span>
            <span className="shrink-0 text-blue-700">확인 →</span>
          </button>
        ) : null}
      </div>

      {tab === "approvals" ? (
        <div className="space-y-4" data-testid="crew-console-panel-approvals">
          <section id="approvals" className="scroll-mt-24 space-y-3">
            {/* 크루원 모집 상태 — 모집 중 / 모집 마감 토글 */}
            <section
              className={`panel flex flex-wrap items-center justify-between gap-2.5 p-4 ${
                accepting ? "" : "border-slate-200 bg-slate-50/60"
              }`}
              data-testid="crew-recruiting-bar"
              data-accepting={accepting ? "true" : "false"}
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="text-[15px] font-extrabold text-slate-900">📣 크루원 모집</h2>
                  <span
                    data-testid="crew-recruiting-status-badge"
                    className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-extrabold ${
                      accepting
                        ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                        : "bg-slate-200 text-slate-700 ring-1 ring-slate-300"
                    }`}
                  >
                    {accepting ? "모집 중" : "모집 마감"}
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
                  {accepting
                    ? "새 크루원의 가입 신청을 받고 있어요. 모집을 마감하면 크루 코드·광장·초대 링크의 가입 신청이 막힙니다."
                    : "지금은 신규 크루원을 받지 않아요. 기존 크루원 활동·기록에는 영향이 없습니다."}
                </p>
              </div>
              <button
                type="button"
                data-testid="crew-recruiting-toggle"
                disabled={busyKey === "recruiting"}
                onClick={() => void toggleRecruiting()}
                className={`shrink-0 rounded-xl px-3.5 py-2 text-[12px] font-extrabold transition active:scale-95 disabled:opacity-50 ${
                  accepting
                    ? "border border-sky-200 bg-white text-slate-700 hover:border-rose-200 hover:text-rose-600"
                    : "btn-primary !px-3.5 !py-2 !text-[12px]"
                }`}
              >
                {busyKey === "recruiting" ? "변경 중…" : accepting ? "크루원 더 이상 받지 않기" : "크루원 다시 받기"}
              </button>
            </section>
            <JoinRequestsPanel requests={pendingJoinRequests} crewId={crew.id} />
          </section>
        </div>
      ) : null}

      {tab === "info" ? (
        <div className="space-y-3" data-testid="crew-console-panel-info">
          {/* 기본정보·사진 — 가로 슬라이드 서브탭 (세로로 늘어지지 않게 한 화면 단위로 나눔) */}
          <div
            data-testid="crew-info-subtabs"
            role="tablist"
            aria-label="기본정보·사진 메뉴"
            className="no-scrollbar -mx-0.5 flex flex-nowrap items-center gap-1.5 snap-x snap-proximity overflow-x-auto px-0.5 py-0.5"
          >
            {INFO_SUBTABS.map((s) => {
              const active = infoSub === s.key;
              return (
                <button
                  key={s.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`crew-info-subtab-${s.key}`}
                  data-info-subtab-active={active ? "true" : "false"}
                  onClick={() => setInfoSub(s.key)}
                  className={`${H_CHIP_CLASS_COMPACT} ${active ? H_CHIP_ACTIVE : H_CHIP_IDLE}`}
                >
                  {s.label}
                </button>
              );
            })}
          </div>

          {infoSub === "code" ? (
            <section className="panel space-y-2.5 p-4" data-testid="crew-info-code-panel">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[14px] font-extrabold text-slate-900">크루 코드</h2>
                <CrewCodeReveal
                  code={liveInviteCode}
                  testIdPrefix="console-crew-code"
                  label="코드 보기 · 복사"
                  buttonClassName="btn-ghost !px-3 !py-1.5 !text-[11.5px]"
                />
              </div>
              <div
                data-testid="crew-invite-code-editor"
                className="rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="crew-edit-invite-code" className="text-[11.5px] font-extrabold text-slate-800">
                    크루 코드 변경
                  </label>
                  <span className="text-[10.5px] text-slate-500">영문·숫자 6~8자 · 대문자 자동 변환</span>
                </div>
                <div className="mt-1.5 flex flex-nowrap items-center gap-1.5">
                  <input
                    id="crew-edit-invite-code"
                    data-testid="crew-invite-code-input"
                    className="field min-w-0 flex-1 !py-1.5 font-mono tracking-[0.16em] uppercase"
                    value={inviteCodeInput}
                    onChange={(e) => setInviteCodeInput(normalizeCrewCodeInput(e.target.value))}
                    placeholder="예) RUNNING"
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                    aria-label="크루 코드 (영문·숫자 6~8자)"
                  />
                  <button
                    type="button"
                    data-testid="crew-invite-code-save"
                    className="btn-primary shrink-0 !px-3 !py-1.5 !text-[11.5px]"
                    disabled={busyKey === "invite-code"}
                    onClick={() => void saveInviteCode()}
                  >
                    {busyKey === "invite-code" ? "저장 중…" : "코드 저장"}
                  </button>
                </div>
                <p className="mt-1 text-[10.5px] text-slate-500">
                  바꾸면 입장 링크가 바로{" "}
                  <b className="font-mono text-slate-700">/login?code={liveInviteCode}</b> 로 적용됩니다.
                </p>
              </div>
              <div
                data-testid="crew-invite-link-bar"
                className="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2.5"
              >
                <div className="text-[10.5px] font-bold text-slate-500">크루 입장 링크</div>
                <div className="mt-1 flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-slate-800">
                    {inviteLink}
                  </span>
                  <CopyButton
                    value={inviteLink}
                    label="링크 복사"
                    className="btn-ghost shrink-0 !px-2.5 !py-1.5 !text-[11.5px]"
                  />
                </div>
              </div>
            </section>
          ) : null}

          {infoSub === "photo" ? (
            <section className="panel space-y-2.5 p-4" data-testid="crew-info-photo-panel">
              {/* 크루 대표 사진 — 크루장·운영진 모두 등록·변경 가능 */}
              <div className="rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2.5">
                <div className="flex items-center gap-3">
                  <div data-testid="console-crew-avatar-preview" className="flex shrink-0">
                    <CrewAvatar name={name || crew.name} color={color} avatarUrl={avatarUrl || null} size={52} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-extrabold text-slate-800">크루 대표 사진</div>
                    <div className="mt-0.5 text-[10.5px] text-slate-500">카드 상단 원형 프로필</div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <label className="btn-ghost cursor-pointer !py-1.5 !text-[11.5px]">
                        📷 사진 업로드
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          data-testid="crew-avatar-file"
                          onChange={(e) => {
                            void handleAvatarFile(e);
                          }}
                        />
                      </label>
                      {avatarUrl ? (
                        <button
                          type="button"
                          data-testid="crew-avatar-clear"
                          disabled={busyKey === "avatar"}
                          onClick={() => {
                            setAvatarUrl("");
                            void run("avatar", "/api/crew/settings", { avatarUrl: "" }, "크루 대표 사진을 삭제했습니다.");
                          }}
                          className="btn-ghost !px-2.5 !py-1.5 !text-[11.5px]"
                        >
                          삭제
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  <input
                    data-testid="crew-avatar-url"
                    className="field min-w-0 flex-1 !py-1.5 !text-[11.5px]"
                    placeholder={
                      avatarUrl.startsWith("data:")
                        ? "사진 업로드됨 · 바꿀 이미지 주소(https://…)"
                        : "또는 이미지 주소(https://…)"
                    }
                    value={avatarUrl.startsWith("data:") ? "" : avatarUrl}
                    onChange={(e) => setAvatarUrl(e.target.value)}
                  />
                  <button
                    type="button"
                    data-testid="crew-avatar-save"
                    disabled={busyKey === "avatar"}
                    onClick={() =>
                      run("avatar", "/api/crew/settings", { avatarUrl }, "크루 대표 사진을 저장했습니다.")
                    }
                    className="btn-primary shrink-0 !px-3 !py-1.5 !text-[11.5px]"
                  >
                    {busyKey === "avatar" ? "저장 중…" : "적용"}
                  </button>
                </div>
              </div>

              {/* 크루방 히어로 카드 커버(단체사진) — 크루장·운영진이 업로드/교체/삭제 */}
              <div className="rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2.5" data-testid="console-crew-cover">
                <div className="flex items-center gap-3">
                  <div className="relative h-14 w-24 shrink-0 overflow-hidden rounded-lg border border-sky-100 bg-gradient-to-br from-sky-100 to-blue-50">
                    {coverUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={coverUrl}
                        alt="크루방 커버 사진 미리보기"
                        className="h-full w-full object-cover object-center"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-[10px] font-bold text-slate-400">
                        커버 없음
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12px] font-extrabold text-slate-800">
                      크루방 커버 사진 <span className="font-bold text-slate-400">(단체사진)</span>
                    </div>
                    <div className="mt-0.5 text-[10.5px] text-slate-500">
                      크루방 상단 히어로 카드 배경에 은은하게 깔려요
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <label className="btn-ghost cursor-pointer !py-1.5 !text-[11.5px]">
                        📷 {coverUrl ? "커버 교체" : "커버 업로드"}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          data-testid="crew-cover-file"
                          disabled={busyKey === "cover"}
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (file) void handleCoverFile(file);
                          }}
                        />
                      </label>
                      {coverUrl ? (
                        <button
                          type="button"
                          data-testid="crew-cover-clear"
                          disabled={busyKey === "cover"}
                          onClick={() => void removeCover()}
                          className="btn-ghost !px-2.5 !py-1.5 !text-[11.5px]"
                        >
                          {busyKey === "cover" ? "저장 중…" : "삭제"}
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          ) : null}

          {infoSub === "basic" ? (
            <section className="panel space-y-2 p-4" data-testid="crew-info-basic-panel">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[14px] font-extrabold text-slate-900">기본 정보</h2>
                <button
                  type="button"
                  data-testid="crew-settings-save"
                  className="btn-primary shrink-0 !px-3.5 !py-1.5 !text-[12px]"
                  disabled={busyKey === "settings"}
                  onClick={() => {
                    void run(
                      "settings",
                      "/api/crew/settings",
                      {
                        name,
                        tagline,
                        color,
                        region,
                        regionCity,
                        mainSpot,
                        extraRegions: extraRegions.map((r) => ({
                          region: r.region,
                          regionCity: r.regionCity ?? "",
                          mainSpot: r.mainSpot ?? "",
                        })),
                        description,
                        regularRunInfo,
                        instagramHandle,
                      },
                      "크루 정보를 저장했습니다.",
                    ).then(() => setInstagramHandle(normalizeInstagramHandle(instagramHandle)));
                  }}
                >
                  {busyKey === "settings" ? "저장 중…" : "정보 저장"}
                </button>
              </div>

              <div className="grid gap-1.5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <div>
                  <label className="mb-0.5 block text-[11.5px] font-bold text-slate-700" htmlFor="crew-edit-name">
                    크루 이름
                  </label>
                  <input
                    id="crew-edit-name"
                    className="field !py-1.5"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11.5px] font-bold text-slate-700" htmlFor="crew-edit-tagline">
                    한 줄 소개
                  </label>
                  <input
                    id="crew-edit-tagline"
                    className="field !py-1.5"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-2 sm:flex-col sm:items-start sm:gap-1">
                  <label className="text-[11.5px] font-bold text-slate-700 sm:mb-1" htmlFor="crew-edit-color">
                    대표 색상
                  </label>
                  <input
                    id="crew-edit-color"
                    type="color"
                    className="h-9 w-14 cursor-pointer rounded-lg border border-sky-200 bg-transparent"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                <div>
                  <label className="mb-0.5 block text-[11.5px] font-bold text-slate-700" htmlFor="crew-edit-region">
                    활동 지역 · 시/도
                  </label>
                  <select
                    id="crew-edit-region"
                    className="field !py-1.5"
                    value={region}
                    onChange={(e) => {
                      setRegion(e.target.value);
                      setRegionCity("");
                    }}
                  >
                    {PROVINCES.map((p) => (
                      <option key={p.name} value={p.name}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-0.5 block text-[11.5px] font-bold text-slate-700" htmlFor="crew-edit-region-city">
                    시/군/구
                  </label>
                  <select
                    id="crew-edit-region-city"
                    className="field !py-1.5"
                    value={regionCity}
                    onChange={(e) => setRegionCity(e.target.value)}
                  >
                    <option value="">선택해 주세요</option>
                    {cityOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="mb-0.5 block text-[11.5px] font-bold text-slate-700" htmlFor="crew-edit-main-spot">
                    메인 활동 장소 <span className="font-normal text-slate-400">(선택)</span>
                  </label>
                  <input
                    id="crew-edit-main-spot"
                    className="field !py-1.5"
                    placeholder="예) 종합운동장"
                    value={mainSpot}
                    onChange={(e) => setMainSpot(e.target.value)}
                    maxLength={60}
                  />
                </div>
              </div>

              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100 bg-sky-50/40 px-3 py-2"
                data-testid="crew-extra-regions"
              >
                <span className="text-[11.5px] font-extrabold text-slate-800">
                  추가 활동 지역 <span className="font-semibold text-slate-400">(선택 · 최대 {MAX_EXTRA_REGIONS}곳)</span>
                </span>
                <button
                  type="button"
                  data-testid="crew-extra-region-add"
                  className="btn-ghost !px-2.5 !py-1 !text-[11px]"
                  disabled={extraRegions.length >= MAX_EXTRA_REGIONS}
                  onClick={() =>
                    setExtraRegions((cur) =>
                      cur.length >= MAX_EXTRA_REGIONS
                        ? cur
                        : [...cur, { region: PROVINCES[0].name, regionCity: "", mainSpot: "" }],
                    )
                  }
                >
                  ＋ 지역 추가 ({extraRegions.length}/{MAX_EXTRA_REGIONS})
                </button>
                {extraRegions.length > 0 ? (
                  <div className="w-full space-y-1.5">
                    {extraRegions.map((r, i) => {
                      const cities = citiesOfProvince(r.region);
                      return (
                        <div
                          key={i}
                          data-testid={`crew-extra-region-row-${i}`}
                          className="grid gap-1.5 sm:grid-cols-[1fr_1fr_1.2fr_auto]"
                        >
                          <select
                            data-testid={`crew-extra-region-province-${i}`}
                            aria-label={`추가 활동 지역 ${i + 1} 시/도`}
                            className="field !py-1.5 !text-[12px]"
                            value={r.region}
                            onChange={(e) => {
                              const nextRegion = e.target.value;
                              setExtraRegions((cur) =>
                                cur.map((x, xi) =>
                                  xi === i ? { ...x, region: nextRegion, regionCity: "" } : x,
                                ),
                              );
                            }}
                          >
                            {PROVINCES.map((p) => (
                              <option key={p.name} value={p.name}>
                                {p.name}
                              </option>
                            ))}
                          </select>
                          <select
                            data-testid={`crew-extra-region-city-${i}`}
                            aria-label={`추가 활동 지역 ${i + 1} 시/군/구`}
                            className="field !py-1.5 !text-[12px]"
                            value={r.regionCity ?? ""}
                            onChange={(e) =>
                              setExtraRegions((cur) =>
                                cur.map((x, xi) => (xi === i ? { ...x, regionCity: e.target.value } : x)),
                              )
                            }
                          >
                            <option value="">시/군/구 선택</option>
                            {cities.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                          <input
                            data-testid={`crew-extra-region-spot-${i}`}
                            aria-label={`추가 활동 지역 ${i + 1} 메인 활동 장소`}
                            className="field !py-1.5 !text-[12px]"
                            placeholder="메인 활동 장소 (선택 · 예: 동탄 호수공원)"
                            value={r.mainSpot ?? ""}
                            maxLength={60}
                            onChange={(e) =>
                              setExtraRegions((cur) =>
                                cur.map((x, xi) => (xi === i ? { ...x, mainSpot: e.target.value } : x)),
                              )
                            }
                          />
                          <button
                            type="button"
                            data-testid={`crew-extra-region-remove-${i}`}
                            className="rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-rose-600 hover:bg-rose-50"
                            onClick={() => setExtraRegions((cur) => cur.filter((_, xi) => xi !== i))}
                          >
                            삭제
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : null}
              </div>

              <div className="grid gap-1.5 sm:grid-cols-2">
                <div>
                  <label className="mb-0.5 block text-[11.5px] font-bold text-slate-700" htmlFor="crew-edit-run">
                    정기런 안내
                  </label>
                  <input
                    id="crew-edit-run"
                    className="field !py-1.5"
                    placeholder="예) 매주 토요일 07:00 · 한강공원"
                    value={regularRunInfo}
                    onChange={(e) => setRegularRunInfo(e.target.value)}
                    maxLength={120}
                  />
                </div>
                <div>
                  <label className="mb-0.5 block text-[11.5px] font-bold text-slate-700" htmlFor="crew-edit-instagram">
                    인스타그램 <span className="font-normal text-slate-400">(선택/공개)</span>
                  </label>
                  <div className="flex items-center overflow-hidden rounded-xl border border-[#cfe2fb] bg-white transition-colors focus-within:border-blue-500 focus-within:ring-[3px] focus-within:ring-blue-500/15">
                    <span className="flex shrink-0 items-center justify-center self-stretch border-r border-sky-100 bg-sky-50 px-3 text-[13px] font-extrabold text-blue-600">
                      @
                    </span>
                    <input
                      id="crew-edit-instagram"
                      className="w-full bg-transparent px-2.5 py-2 text-[0.875rem] text-slate-900 outline-none placeholder:text-slate-400"
                      maxLength={80}
                      placeholder="아이디만 입력 (예: runningcrew)"
                      value={instagramHandle}
                      onChange={(e) => setInstagramHandle(e.target.value)}
                      data-testid="crew-instagram"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-0.5 block text-[11.5px] font-bold text-slate-700" htmlFor="crew-edit-desc">
                  크루 소개 <span className="font-normal text-slate-400">(선택 · {CREW_DESCRIPTION_MAX}자 이내)</span>
                </label>
                <textarea
                  id="crew-edit-desc"
                  rows={2}
                  className="field resize-none !py-1.5"
                  placeholder="어떤 크루인지, 어떤 러닝을 함께하는지 소개해 주세요."
                  value={description}
                  onChange={(e) => setDescription(e.target.value.slice(0, CREW_DESCRIPTION_MAX))}
                  maxLength={CREW_DESCRIPTION_MAX}
                />
                <div className="mt-0.5 text-right text-[10.5px] font-semibold text-slate-500">
                  {description.length}/{CREW_DESCRIPTION_MAX}자
                </div>
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {tab === "members" ? (
        <div className="space-y-5" data-testid="crew-console-panel-members">
      {pending && (
        <section className="panel relative overflow-hidden border-amber-200 p-5 sm:p-6" id="approval-status">
          <div className="pointer-events-none absolute -right-16 -top-20 h-52 w-52 rounded-full bg-amber-100 blur-3xl" />
          <div className="relative">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
              <span className="rounded-full bg-amber-50 px-2.5 py-1 text-amber-700">⏳ 개설 승인 대기</span>
              <span className="rounded-full bg-sky-50 px-2.5 py-1 text-slate-700">
                현재 {approvalCount} / {CREW_APPROVAL_THRESHOLD}명
              </span>
            </div>
            <h2 className="mt-3 text-lg font-extrabold text-slate-900 sm:text-xl">
              크루 개설 승인 대기 중 (현재 {approvalCount} / {CREW_APPROVAL_THRESHOLD}명) — 크루 코드로{" "}
              {CREW_APPROVAL_THRESHOLD}명이 모이면 자동으로 정식 승인됩니다!
            </h2>
            <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-amber-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all"
                style={{ width: `${approvalPct}%` }}
              />
            </div>
            <div className="mt-4 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
              <div className="text-[10px] font-bold text-blue-600">크루 초대 (크루 코드·링크는 버튼을 눌러 복사)</div>
              <div className="mt-1.5">
                <CrewCodeReveal
                  code={liveInviteCode}
                  inviteLink={inviteLink}
                  testIdPrefix="console-pending-code"
                  buttonClassName="btn-primary !px-3.5 !py-2 !text-[12.5px]"
                />
              </div>
            </div>
            <div className="mt-4 rounded-xl border border-sky-100 bg-white p-3.5">
              <div className="text-[11px] font-bold text-slate-500">
                현재 합류 대기자 명단 ({approvalCount}명)
              </div>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {members.map((m) => (
                  <li
                    key={m.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-sky-100 bg-sky-50 px-2.5 py-1 text-[12px] font-bold text-slate-800"
                  >
                    <MemberAvatar name={m.name} avatarUrl={m.avatarUrl ?? null} size={20} ring={false} />
                    {m.name}
                    {m.crewRole === "owner" && (
                      <span className="rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">
                        크루장
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <p className="mt-3 text-[11.5px] leading-relaxed text-slate-500">
              승인 전까지는 메인 홈의 다른 크루 둘러보기 · 광장 크루 탐색 · 대항전 랭킹 · 대항전 참전에 노출되지 않습니다.
              {CREW_APPROVAL_THRESHOLD}명이 모이면 자동으로 정식 승인되어 바로 노출이 시작됩니다.
            </p>
          </div>
        </section>
      )}
      <section className="panel p-4" data-testid="crew-members-management">
        <h2 className="text-[15px] font-extrabold text-slate-900">👥 크루원 · 역할 관리</h2>
        <p className="mt-1 text-[11.5px] text-slate-500">크루원 팀 배정 · 운영진 선임/해임 · 크루장 양도 · 내보내기를 관리합니다.</p>
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-100 bg-sky-50/60 px-3.5 py-2.5 text-[12px]">
          <span className="font-bold text-slate-700">👑 역할 관리</span>
          <span className="text-[11.5px] text-slate-500">
            {canAssignRole
              ? "크루원을 운영진으로 선임·해임하고, 다른 크루원에게 크루장을 양도할 수 있어요."
              : "운영진은 일반 크루원 내보내기가 가능하며, 선임·해임·크루장 양도는 크루장만 할 수 있어요."}
          </span>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[12px]">
            <thead className="text-[11px] text-slate-500">
              <tr className="border-b border-sky-100">
                <th className="py-2 pr-3 font-bold">크루원</th>
                <th className="py-2 pr-3 font-bold">역할</th>
                <th className="py-2 pr-3 font-bold">연락처</th>
                <th className="py-2 pr-3 font-bold">팀</th>
                <th className="py-2 pr-3 font-bold">가민</th>
                <th className="py-2 pr-3 text-right font-bold">이번 시즌</th>
                <th className="py-2 pr-3 font-bold">가입</th>
                {canRemoveMembers ? <th className="py-2 font-bold">역할 · 관리</th> : null}
              </tr>
            </thead>
            <tbody>
              {members.length === 0 ? (
                <tr>
                  <td colSpan={canRemoveMembers ? 8 : 7} className="py-6 text-center text-slate-500">
                    아직 크루원이 없습니다. 크루 코드를 공유해 보세요.
                  </td>
                </tr>
              ) : (
                members.map((m) => (
                  <tr key={m.id} className="border-b border-sky-100" data-member-row={m.id}>
                    <td className="py-2.5 pr-3">
                      <span className="inline-flex items-center gap-2 font-bold text-slate-900">
                        <MemberAvatar name={m.name} avatarUrl={m.avatarUrl ?? null} size={28} ring={false} />
                        {m.name}
                      </span>
                      {m.id === viewerId && (
                        <span className="ml-1.5 rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">
                          나
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">{roleBadge(m.crewRole)}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-700">
                      {formatPhone(m.phone)}
                    </td>
                    <td className="py-2.5 pr-3">
                      <select
                        aria-label={`${m.name} 팀 배정`}
                        className="field !w-28 !px-2 !py-1.5 !text-[12px]"
                        value={m.teamId ?? ""}
                        onChange={async (e) => {
                          try {
                            await post(
                              "/api/crew/members",
                              { memberId: m.id, teamId: e.target.value || null },
                              `member-${m.id}`,
                            );
                            setMessage({ type: "ok", text: `${m.name} 팀을 바꿨습니다.` });
                            router.refresh();
                          } catch (err) {
                            setMessage({
                              type: "err",
                              text: err instanceof Error ? err.message : "오류가 발생했습니다.",
                            });
                          }
                        }}
                      >
                        <option value="">미배정</option>
                        {teams.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2.5 pr-3">
                      {m.garminConnected ? (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                          ⌚ 연동됨
                        </span>
                      ) : (
                        <span className="text-slate-500">-</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono font-bold text-blue-600">
                      {formatKm(m.totalKm)}km
                      <span className="ml-1 text-[10px] font-normal text-slate-500">{m.runCount}회</span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-500">
                      {formatKoreanDate(isoToKstDateKey(m.joinedAt))}
                    </td>
                    {canRemoveMembers ? (
                      <td className="py-2.5">
                        {m.crewRole === "owner" ? (
                          <span className="text-[11px] font-semibold text-slate-400">현재 크루장</span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {canAssignRole && m.crewRole === "manager" ? (
                              <button
                                type="button"
                                data-testid={`demote-manager-${m.id}`}
                                className="btn-ghost !px-2.5 !py-1 !text-[11.5px]"
                                disabled={busyKey === `role-${m.id}`}
                                onClick={() => setMemberRole(m, "member")}
                              >
                                {busyKey === `role-${m.id}` ? "처리 중…" : "운영진 해임"}
                              </button>
                            ) : null}
                            {canAssignRole && m.crewRole !== "manager" ? (
                              <button
                                type="button"
                                data-testid={`promote-manager-${m.id}`}
                                className="btn-ghost !px-2.5 !py-1 !text-[11.5px]"
                                disabled={busyKey === `role-${m.id}`}
                                onClick={() => setMemberRole(m, "manager")}
                              >
                                {busyKey === `role-${m.id}` ? "처리 중…" : "운영진 선임"}
                              </button>
                            ) : null}
                            {canAssignRole ? (
                              <button
                                type="button"
                                data-testid={`transfer-owner-${m.id}`}
                                className="btn-ghost !px-2.5 !py-1 !text-[11.5px]"
                                disabled={busyKey === `role-${m.id}`}
                                onClick={() => {
                                  setTransferDemote("manager");
                                  setTransferTarget({ id: m.id, name: m.name });
                                }}
                              >
                                👑 크루장 양도
                              </button>
                            ) : null}
                            {m.id !== viewerId && (m.crewRole !== "manager" || canAssignRole) ? (
                              <button
                                type="button"
                                data-testid={`console-remove-member-${m.id}`}
                                className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-[11.5px] font-bold text-rose-600 transition hover:bg-rose-50"
                                disabled={busyKey === `remove-${m.id}`}
                                onClick={() => setRemoveTarget({ id: m.id, name: m.name })}
                              >
                                내보내기
                              </button>
                            ) : null}
                          </div>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* 크루장 위임(넘기기) 확인 모달 */}
        <CrewModal
          open={transferTarget != null}
          onOpenChange={(open) => {
            if (!open) setTransferTarget(null);
          }}
          title="👑 크루장 넘기기"
          description={
            transferTarget ? (
              <>
                <b className="text-slate-800">{transferTarget.name}</b> 님에게 {crew.name} 크루장을 넘깁니다.
              </>
            ) : undefined
          }
          footer={
            <>
              <button
                type="button"
                className="btn-ghost !px-3.5 !py-2 !text-[12px]"
                disabled={busyKey === "transfer-owner"}
                onClick={() => setTransferTarget(null)}
              >
                취소
              </button>
              <button
                type="button"
                data-testid="transfer-confirm-btn"
                className="btn-primary !px-3.5 !py-2 !text-[12px]"
                disabled={busyKey === "transfer-owner"}
                onClick={confirmTransferOwner}
              >
                {busyKey === "transfer-owner" ? "넘기는 중…" : "크루장 넘기기 확인"}
              </button>
            </>
          }
        >
          <div className="space-y-3">
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-amber-800">
              크루장을 넘기면 크루 정보·시즌·크루원·운영진 관리 권한이 {transferTarget?.name ?? "대상 크루원"} 님에게
              이동합니다. 되돌리려면 새 크루장이 다시 넘겨주어야 해요.
            </div>
            <div>
              <p className="mb-1.5 text-[12px] font-bold text-slate-700">{isOwner ? "위임 후 내 역할" : "현재 크루장 전환 역할"}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  data-testid="transfer-demote-manager"
                  aria-pressed={transferDemote === "manager"}
                  className={`rounded-xl border px-3 py-2.5 text-left text-[12px] font-bold transition-colors ${
                    transferDemote === "manager"
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-sky-100 bg-sky-50/60 text-slate-600 hover:border-sky-300"
                  }`}
                  onClick={() => setTransferDemote("manager")}
                >
                  {isOwner ? "운영진으로 전환" : "현재 크루장 → 운영진"}
                  <span className="mt-0.5 block text-[10.5px] font-normal text-slate-500">
                    크루 운영을 계속 도울 수 있어요
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="transfer-demote-member"
                  aria-pressed={transferDemote === "member"}
                  className={`rounded-xl border px-3 py-2.5 text-left text-[12px] font-bold transition-colors ${
                    transferDemote === "member"
                      ? "border-blue-500 bg-blue-50 text-blue-700"
                      : "border-sky-100 bg-sky-50/60 text-slate-600 hover:border-sky-300"
                  }`}
                  onClick={() => setTransferDemote("member")}
                >
                  {isOwner ? "일반 크루원으로 전환" : "현재 크루장 → 일반 크루원"}
                  <span className="mt-0.5 block text-[10.5px] font-normal text-slate-500">
                    일반 크루원으로 남아요
                  </span>
                </button>
              </div>
            </div>
          </div>
        </CrewModal>

        {/* 크루원 내보내기 확인 모달 */}
        <CrewModal
          open={removeTarget != null}
          onOpenChange={(open) => {
            if (!open && busyKey !== "remove-member") setRemoveTarget(null);
          }}
          title="👥 크루원 내보내기"
          description={
            removeTarget
              ? `${removeTarget.name} 님을 이 크루에서 내보낼까요? 계정은 유지되고 무소속 회원이 됩니다.`
              : undefined
          }
          footer={
            <>
              <button
                type="button"
                className="btn-ghost !px-3.5 !py-2 !text-[12px]"
                disabled={busyKey === "remove-member"}
                onClick={() => setRemoveTarget(null)}
              >
                취소
              </button>
              <button
                type="button"
                data-testid="console-remove-confirm"
                className="rounded-xl bg-rose-500 px-3.5 py-2 text-[12px] font-extrabold text-white transition hover:bg-rose-600 disabled:opacity-50"
                disabled={busyKey === "remove-member"}
                onClick={() => void confirmRemoveMember()}
              >
                {busyKey === "remove-member" ? "내보내는 중…" : "내보내기"}
              </button>
            </>
          }
        >
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-rose-700">
            내보낸 크루원은 무소속 회원이 되며, 다시 크루 코드로 가입 신청할 수 있습니다.
          </p>
        </CrewModal>
      </section>
        </div>
      ) : null}

      {tab === "teams" ? (
        <div className="space-y-5" data-testid="crew-console-panel-teams">
      {/* 팀 & 크루원 */}
      <section className="panel p-4">
        <h2 className="text-[15px] font-extrabold text-slate-900">⚔️ 팀 &amp; 크루원</h2>

        <div className="no-scrollbar mt-3 flex snap-x snap-proximity gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-2 sm:overflow-visible lg:grid-cols-3">
          {teams.map((t) => (
            <div key={t.id} className="panel-soft min-w-[160px] shrink-0 snap-start p-3.5 sm:min-w-0">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-2 text-[14px] font-extrabold text-slate-900">
                  <span className="h-3 w-3 rounded-full" style={{ background: t.color }} />
                  {t.name}
                </span>
                <span className="text-[11px] text-slate-500">{t.memberCount}명</span>
              </div>
              <div className="mt-1 text-xl font-extrabold" style={{ color: t.color }}>
                {formatKm(t.totalKm)}
                <span className="ml-1 text-[11px] font-bold text-slate-500">km</span>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1">
            <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="new-team-name">
              새 팀 이름 (예: A팀)
            </label>
            <input
              id="new-team-name"
              className="field"
              value={newTeamName}
              onChange={(e) => setNewTeamName(e.target.value)}
              placeholder="팀 이름"
            />
          </div>
          <div>
            <span className="mb-1 block text-[12px] font-bold text-slate-700">색상</span>
            <div className="flex gap-1.5">
              {TEAM_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={`팀 색상 ${c}`}
                  onClick={() => setNewTeamColor(c)}
                  className={`h-8 w-8 rounded-full ring-2 ring-offset-2 ring-offset-white ${
                    newTeamColor === c ? "ring-white" : "ring-transparent"
                  }`}
                  style={{ background: c }}
                />
              ))}
            </div>
          </div>
          <button
            type="button"
            className="btn-primary"
            disabled={busyKey === "team-add" || !newTeamName.trim()}
            onClick={async () => {
              try {
                await post(
                  "/api/crew/teams",
                  { name: newTeamName.trim(), color: newTeamColor },
                  "team-add",
                );
                setNewTeamName("");
                setMessage({ type: "ok", text: "팀을 만들었습니다." });
                router.refresh();
              } catch (err) {
                setMessage({
                  type: "err",
                  text: err instanceof Error ? err.message : "오류가 발생했습니다.",
                });
              }
            }}
          >
            {busyKey === "team-add" ? "추가 중…" : "팀 추가"}
          </button>
        </div>
      </section>
      {/* 시즌 참전 + 크루 룰 */}
      <section className="panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold text-slate-900">🏁 시즌 참전 &amp; 크루 룰</h2>
          {season && (
            <span className="text-[11px] text-slate-500">
              {season.name} · {formatKoreanDate(season.startDate)} ~ {formatKoreanDate(season.endDate)} ·{" "}
              <span
                className={
                  season.phase === "active"
                    ? "font-bold text-emerald-700"
                    : season.phase === "scheduled"
                      ? "font-bold text-amber-600"
                      : "font-bold text-slate-700"
                }
              >
                {season.phase === "active" ? "진행 중" : season.phase === "scheduled" ? "시작 전" : "종료"}
              </span>
            </span>
          )}
        </div>

        {!season ? (
          <p className="mt-3 text-[13px] text-slate-500">진행 중인 시즌이 없습니다.</p>
        ) : (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <span
                className={`rounded-full px-3 py-1 text-[12px] font-extrabold ${
                  entry ? "bg-emerald-50 text-emerald-700" : "bg-sky-50 text-slate-700"
                }`}
              >
                {season.phase === "ended"
                  ? entry
                    ? "지난 시즌 참전 (종료)"
                    : "지난 시즌 미참전 (종료)"
                  : season.phase === "scheduled"
                    ? entry
                      ? "참전 접수 완료 · 시작 전"
                      : "참전 신청 가능 · 시작 전"
                    : entry
                      ? "이번 시즌 참전 중"
                      : "이번 시즌 미참전"}
              </span>
              {season.phase === "ended" ? (
                <Link href="/hall" className="btn-ghost !px-3 !py-1.5 !text-[12px]">
                  🏆 명예의 전당에서 결과 보기 →
                </Link>
              ) : entry ? (
                <button
                  type="button"
                  className="btn-danger !px-3 !py-1.5 !text-[12px]"
                  disabled={busyKey === "season-leave"}
                  onClick={() =>
                    run(
                      "season-leave",
                      "/api/crew/season",
                      { joined: false },
                      "시즌 참전을 취소했습니다.",
                    )
                  }
                >
                  참전 취소
                </button>
              ) : pending ? (
                <span className="rounded-full bg-amber-50 px-3 py-1 text-[12px] font-bold text-amber-700">
                  🔒 크루 개설 승인 완료 후 참전할 수 있어요
                </span>
              ) : (
                <button
                  type="button"
                  className="btn-primary !px-3 !py-1.5 !text-[12px]"
                  disabled={busyKey === "season-join"}
                  onClick={() =>
                    run(
                      "season-join",
                      "/api/crew/season",
                      { joined: true, teamTargetKm: Number(targetKm) || 200 },
                      "이번 시즌에 참전했습니다!",
                    )
                  }
                >
                  시즌 참전하기
                </button>
              )}
            </div>

            <div className="mt-4 space-y-3 rounded-xl border border-sky-100 bg-sky-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[13px] font-extrabold text-slate-900">크루 전용 룰 (시즌 기본 룰 덮어쓰기)</span>
                <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-blue-600"
                    checked={useDefaults}
                    onChange={(e) => setUseDefaults(e.target.checked)}
                  />
                  시즌 기본 룰 사용 (끄면 크루 전용 룰)
                </label>
              </div>

              <div className="grid gap-3 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500" htmlFor="target-km">
                    팀 목표 거리 (km)
                  </label>
                  <input
                    id="target-km"
                    type="number"
                    min="0"
                    step="10"
                    className="field"
                    value={targetKm}
                    onChange={(e) => setTargetKm(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500" htmlFor="min-dist">
                    최소 거리 (km)
                  </label>
                  <input
                    id="min-dist"
                    type="number"
                    step="0.1"
                    min="0"
                    className="field"
                    disabled={useDefaults}
                    placeholder={`기본 ${season.defaults.minDistanceKm}`}
                    value={useDefaults ? "" : minDistance}
                    onChange={(e) => setMinDistance(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500" htmlFor="daily-max">
                    일일 최대 인정 (km)
                  </label>
                  <input
                    id="daily-max"
                    type="number"
                    step="0.5"
                    min="1"
                    className="field"
                    disabled={useDefaults}
                    placeholder={`기본 ${season.defaults.dailyMaxKm}`}
                    value={useDefaults ? "" : dailyMax}
                    onChange={(e) => setDailyMax(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-500" htmlFor="weekend-bonus">
                    주말 보너스 배율
                  </label>
                  <input
                    id="weekend-bonus"
                    type="number"
                    step="0.05"
                    min="1"
                    max="3"
                    className="field"
                    disabled={useDefaults}
                    placeholder={`기본 ${season.defaults.weekendBonusMultiplier}`}
                    value={useDefaults ? "" : weekendBonus}
                    onChange={(e) => setWeekendBonus(e.target.value)}
                  />
                </div>
              </div>

              <div>
                <span className="mb-1 block text-[11px] font-bold text-slate-500">인정 종목</span>
                <div className="flex flex-wrap gap-2">
                  {ACTIVITY_CATEGORIES.map((c) => {
                    const checked = useDefaults
                      ? season.defaults.allowedTypes.includes(c)
                      : allowedTypes.includes(c);
                    return (
                      <label
                        key={c}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-1.5 text-[12px] font-semibold ${
                          checked
                            ? "border-blue-400 bg-blue-50 text-blue-700"
                            : "border-sky-200 bg-sky-50 text-slate-500"
                        } ${useDefaults ? "opacity-70" : ""}`}
                      >
                        <input
                          type="checkbox"
                          className="h-3.5 w-3.5 accent-blue-600"
                          disabled={useDefaults}
                          checked={checked}
                          onChange={(e) => {
                            setAllowedTypes((prev) =>
                              e.target.checked ? [...new Set([...prev, c])] : prev.filter((x) => x !== c),
                            );
                          }}
                        />
                        {CATEGORY_LABELS[c]}
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  className="btn-primary !py-2 !text-[12px]"
                  disabled={busyKey === "season-save" || season.phase === "ended" || pending}
                  onClick={() =>
                    run(
                      "season-save",
                      "/api/crew/season",
                      {
                        joined: true,
                        teamTargetKm: Number(targetKm) || 200,
                        allowedTypes: useDefaults ? null : allowedTypes,
                        minDistanceKm: useDefaults ? null : Number(minDistance),
                        dailyMaxKm: useDefaults ? null : Number(dailyMax),
                        weekendBonusMultiplier: useDefaults ? null : Number(weekendBonus),
                      },
                      "시즌 참전·크루 룰을 저장했습니다.",
                    )
                  }
                >
                  {busyKey === "season-save" ? "저장 중…" : "참전 & 룰 저장"}
                </button>
              </div>
            </div>
          </>
        )}
      </section>
        </div>
      ) : null}

      {tab === "badges" ? (
        <div className="space-y-5" data-testid="crew-console-panel-badges">
          <CrewBadgeBoard badges={crewBadges} />
          <section className="panel p-4 sm:p-5" data-testid="crew-badge-stats-summary">
            <h2 className="text-[14px] font-extrabold text-slate-900">📊 크루 뱃지 판정 데이터</h2>
            <p className="mt-1 text-[11.5px] leading-relaxed text-slate-500">
              서버 실데이터로 자동 계산됩니다 — DB에 기록이 없는 항목은 0으로 정직하게 표시됩니다.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { label: "승인 크루원", value: `${crewBadgeStats.memberCount}명`, testId: "crew-badge-stat-members" },
                { label: "이번 달 마일리지", value: `${formatKm(crewBadgeStats.monthlyKm)}km`, testId: "crew-badge-stat-monthly" },
                { label: "누적 마일리지", value: `${formatKm(crewBadgeStats.totalKm)}km`, testId: "crew-badge-stat-total" },
                {
                  label: "같은 대회 최다 참가",
                  value: `${crewBadgeStats.maxRaceTogether}명`,
                  sub: crewBadgeStats.maxRaceTogetherLabel ?? undefined,
                  testId: "crew-badge-stat-race",
                },
                { label: "Sub-3 주자", value: `${crewBadgeStats.sub3Count}명`, testId: "crew-badge-stat-sub3" },
                { label: "정기런 개최", value: `${crewBadgeStats.regularRunCount}회`, testId: "crew-badge-stat-regular" },
                { label: "누적 출석", value: `${crewBadgeStats.attendanceCount}회`, testId: "crew-badge-stat-attendance" },
                { label: "게시판 글", value: `${crewBadgeStats.postCount}건`, testId: "crew-badge-stat-posts" },
                {
                  label: "크루대항전 참전",
                  value: `${crewBadgeStats.seasonCount}회`,
                  sub: crewBadgeStats.bestSeasonRank ? `최고 ${crewBadgeStats.bestSeasonRank}위` : "순위 없음",
                  testId: "crew-badge-stat-seasons",
                },
              ].map((s) => (
                <div
                  key={s.testId}
                  data-testid={s.testId}
                  className="rounded-xl border border-sky-100 bg-sky-50/60 px-3 py-2.5"
                >
                  <div className="text-[10.5px] font-bold text-slate-500">{s.label}</div>
                  <div className="mt-0.5 text-[15px] font-extrabold tabular-nums text-slate-900">{s.value}</div>
                  {s.sub ? <div className="mt-0.5 truncate text-[10px] font-semibold text-slate-400">{s.sub}</div> : null}
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : null}

      {tab === "settings" ? (
        <div className="space-y-5" data-testid="crew-console-panel-settings">
      {/* 크루 소개 카드 꾸미기 */}
      <section className="panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold text-slate-900">🎨 크루 소개 카드 꾸미기</h2>
          <span
            className={`rounded-full px-2.5 py-1 text-[10.5px] font-bold ${
              subscribedForStyle
                ? "bg-emerald-50 text-emerald-700"
                : "bg-sky-50 text-slate-500"
            }`}
          >
            {subscribedForStyle ? "이용 중인 크루 사용 가능" : "🔒 현재 이용 불가"}
          </span>
        </div>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          광장의 크루 탐색 카드와 크루 소개 카드에 적용됩니다.{" "}
          {subscribedForStyle
            ? "테두리와 글씨체를 골라 우리 크루만의 분위기를 만들어 보세요."
            : "이용 중인 크루만 적용할 수 있어요."}
        </p>

        <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <div>
            <div className="mb-1.5 text-[10.5px] font-bold tracking-wide text-slate-500">미리보기</div>
            <div className={`crew-card ${cardBorderClass(cardBorder)} p-4`}>
              <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-500">
                <span>
                  📍 {regionLabel(region, regionCity)}
                  {extraRegions.length > 0 ? ` 외 ${extraRegions.length}곳` : ""}
                </span>
                <span className="text-blue-700">⚡ 활성 점수</span>
              </div>
              <div className={`mt-2 truncate text-[18px] font-extrabold text-slate-900 ${cardFontClass(cardFont)}`}>
                {name || crew.name}
              </div>
              <div className="mt-0.5 truncate text-[12px] text-slate-500">{tagline || "한 줄 소개"}</div>
              <div className="mt-3 border-t border-sky-100 pt-2.5 text-[11px] text-slate-500">
                크루원 {members.length}명 · 정기런 {regularRunInfo || "미등록"}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <div className="mb-1.5 text-[11.5px] font-bold text-slate-700">테두리 테마</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CARD_BORDER_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    disabled={!subscribedForStyle}
                    onClick={() => setCardBorder(st.id)}
                    className={`rounded-xl border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                      cardBorder === st.id
                        ? "border-blue-500 bg-blue-50"
                        : "border-sky-100 bg-sky-50 hover:border-sky-300"
                    }`}
                  >
                    <span className="block text-[12px] font-extrabold text-slate-900">{st.label}</span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-slate-500">{st.desc}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <div className="mb-1.5 text-[11.5px] font-bold text-slate-700">글씨체 스타일</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CARD_FONT_STYLES.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    disabled={!subscribedForStyle}
                    onClick={() => setCardFont(st.id)}
                    className={`rounded-xl border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                      cardFont === st.id
                        ? "border-blue-500 bg-blue-50"
                        : "border-sky-100 bg-sky-50 hover:border-sky-300"
                    }`}
                  >
                    <span className={`block truncate text-[13px] font-extrabold text-slate-900 ${cardFontClass(st.id)}`}>
                      {st.sample}
                    </span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-slate-500">
                      {st.label} · {st.desc}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              {!subscribedForStyle && (
                <span className="text-[11px] font-semibold text-amber-600">🔒 적용 불가</span>
              )}
              <button
                type="button"
                className="btn-primary !py-2 !text-[12.5px]"
                disabled={!subscribedForStyle || busyKey === "card-style"}
                onClick={() =>
                  run(
                    "card-style",
                    "/api/crew/settings",
                    { cardBorderStyle: cardBorder, cardFontStyle: cardFont },
                    "크루 소개 카드 스타일을 저장했습니다.",
                  )
                }
              >
                {busyKey === "card-style" ? "저장 중…" : "꾸미기 저장"}
              </button>
            </div>
          </div>
        </div>
      </section>
      {/* 요금제 */}
      <section className="panel p-4" id="plans">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold text-slate-900">💳 요금제</h2>
          <span className="chip text-slate-700">
            {plan.name} 플랜 · {plan.free ? "무료" : "오픈 예정"}
          </span>
        </div>
        <p className="mt-1 text-[12px] leading-relaxed text-slate-500">
          지금은 모든 크루가 <b className="text-slate-800">베이직(무료)</b> 플랜을 인원 제한 없이 자유롭게 이용할 수
          있어요. 추가 플랜은 오픈 예정입니다.
        </p>
        <div className="no-scrollbar mt-3 flex snap-x snap-proximity gap-2 overflow-x-auto pb-1 md:grid md:grid-cols-3 md:overflow-visible">
          {CREW_PLANS.map((p) => {
            const current = p.id === crew.plan;
            const locked = !p.available;
            return (
              <div
                key={p.id}
                id={`plan-card-${p.id}`}
                className={`min-w-[230px] shrink-0 snap-start rounded-xl border p-3.5 md:min-w-0 ${
                  current
                    ? "border-blue-400 bg-blue-50"
                    : locked
                      ? "border-slate-200 bg-slate-100/70 opacity-60"
                      : "border-sky-100 bg-sky-50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-[14px] font-extrabold ${locked ? "text-slate-500" : "text-slate-900"}`}>
                    {p.name}
                  </span>
                  {current ? (
                    <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-extrabold text-white">
                      현재 플랜
                    </span>
                  ) : locked ? (
                    <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-extrabold text-slate-500">
                      오픈 예정
                    </span>
                  ) : null}
                </div>
                <div className={`mt-1 text-xl font-extrabold ${locked ? "text-slate-400" : "text-blue-600"}`}>
                  {p.priceLabel}
                </div>
                <div className={`mt-0.5 text-[11px] ${locked ? "text-slate-400" : "text-slate-600"}`}>{p.tagline}</div>
                <ul className={`mt-2 space-y-1 text-[11px] ${locked ? "text-slate-400" : "text-slate-700"}`}>
                  {p.features.map((f) => (
                    <li key={f}>· {f}</li>
                  ))}
                </ul>
                {current ? (
                  <span className="mt-3 block w-full rounded-xl bg-blue-600 px-3 py-2 text-center text-[12px] font-bold text-white">
                    사용 중
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="mt-3 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-100 px-3 py-2 text-[12px] font-bold text-slate-400"
                  >
                    오픈 예정
                  </button>
                )}
              </div>
            );
          })}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-slate-500">
          ※ 베이직(무료)은 인원 제한 없이 이용할 수 있습니다. 추가 플랜과 결제 연동은 추후 오픈됩니다.
        </p>
      </section>
        </div>
      ) : null}

      {/* 크루 대표 사진 — 인스타그램형 원형 크롭·줌 편집 모달 */}
      <AvatarCropModal
        file={avatarFile}
        open={avatarFile != null}
        pending={busyKey === "avatar"}
        onClose={() => setAvatarFile(null)}
        onApply={(dataUrl) => void applyCroppedAvatar(dataUrl)}
      />
    </div>
  );
}
