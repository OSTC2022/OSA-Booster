"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { BackButton } from "@/components/back-button";
import { ImageUploader } from "@/components/image-uploader";
import { ROOM_CATEGORIES, categoryBadgeClass, isMeetupCategory, isRoomCategory } from "@/lib/room";

type Initial = {
  category?: string;
  title?: string;
  content?: string;
  pinned?: boolean;
  images?: string[];
  meetupAt?: string;
  meetupPlace?: string;
  meetupPace?: string;
  meetupCapacity?: string;
  courseKm?: string;
};

export function PostForm({
  mode,
  crewId,
  crewName,
  crewColor,
  postId,
  canNotice,
  initialCategory,
  initial,
}: {
  mode: "create" | "edit";
  crewId: string;
  crewName: string;
  crewColor: string;
  postId?: string;
  canNotice: boolean;
  initialCategory?: string;
  initial?: Initial;
}) {
  const router = useRouter();
  const base = `/crews/${crewId}/room`;
  const categories = ROOM_CATEGORIES.filter((c) => c.id !== "notice" || canNotice);

  const [category, setCategory] = useState<string>(
    initial?.category ?? (initialCategory && isRoomCategory(initialCategory) ? initialCategory : "training"),
  );
  const isMeetup = isMeetupCategory(category);
  const [title, setTitle] = useState(initial?.title ?? "");
  const [content, setContent] = useState(initial?.content ?? "");
  const [images, setImages] = useState<string[]>(initial?.images ?? []);
  const [pinned, setPinned] = useState(initial?.pinned ?? false);
  const [meetupAt, setMeetupAt] = useState(initial?.meetupAt ?? "");
  const [meetupPlace, setMeetupPlace] = useState(initial?.meetupPlace ?? "");
  const [meetupPace, setMeetupPace] = useState(initial?.meetupPace ?? "");
  const [meetupCapacity, setMeetupCapacity] = useState(initial?.meetupCapacity ?? "");
  const [courseKm, setCourseKm] = useState(initial?.courseKm ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload = {
        crewId,
        category,
        title,
        content,
        images,
        pinned: category === "notice" ? pinned || true : pinned,
        meetupAt: isMeetup ? meetupAt : undefined,
        meetupPlace: isMeetup ? meetupPlace : undefined,
        meetupPace: isMeetup ? meetupPace : undefined,
        meetupCapacity: isMeetup ? meetupCapacity : undefined,
        courseKm: category === "course" ? courseKm : undefined,
      };
      const res = await fetch(mode === "edit" ? `/api/room/posts/${postId}` : "/api/room/posts", {
        method: mode === "edit" ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok || data.ok !== true) {
        throw new Error(typeof data.error === "string" ? data.error : "저장하지 못했습니다.");
      }
      const post = data.post as { id: string };
      router.push(`${base}/${post.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "오류가 발생했습니다.");
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
        <BackButton fallbackHref={base} testId="post-form-back" />
        <span className="rounded-full px-2.5 py-1" style={{ background: `${crewColor}22`, color: crewColor }}>
          {mode === "edit" ? "글 수정" : "새 글 쓰기"}
        </span>
      </div>

      <form onSubmit={onSubmit} className="panel space-y-4 p-5 sm:p-6">
        <div>
          <span className="mb-2 block text-[12px] font-bold text-slate-700">게시판</span>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCategory(c.id);
                  if (c.id === "notice") setPinned(true);
                }}
                className={`rounded-xl border px-3 py-2 text-[12px] font-bold whitespace-nowrap transition-colors ${
                  category === c.id
                    ? `border-blue-500 bg-blue-50 text-blue-700`
                    : `border-sky-100 bg-sky-50 text-slate-700 hover:border-sky-300 ${categoryBadgeClass(c.id)}`
                }`}
              >
                {c.icon} {c.label}
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-slate-500">
            {ROOM_CATEGORIES.find((c) => c.id === category)?.desc}
          </p>
        </div>

        <div>
          <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="post-title">
            제목
          </label>
          <input
            id="post-title"
            className="field"
            placeholder={
              category === "notice"
                ? "예) 이번 주 크루 공지"
                : category === "regular"
                  ? "예) 토요일 정기런 — 세교호수공원 8K"
                  : category === "flash"
                    ? "예) 오늘 저녁 번개 5K"
                    : category === "course"
                      ? "예) 한강 왕복 10K 코스 추천"
                      : category === "race"
                        ? "예) 3월 마라톤 대회 같이 나가실 분"
                        : category === "qna"
                          ? "예) 초보 러닝화 추천 부탁드립니다"
                          : category === "training"
                            ? "예) 오늘 아침 10K 훈련 인증"
                            : "제목을 입력하세요"
            }
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            maxLength={120}
            required
          />
        </div>

        {isMeetup && (
          <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="text-[12px] font-extrabold text-emerald-700">
              {category === "flash" ? "⚡ 번개 모임 정보" : "🏃 정기런 모임 정보"}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700" htmlFor="meetup-at">
                  모임 일시 (한국 시간)
                </label>
                <input
                  id="meetup-at"
                  type="datetime-local"
                  className="field"
                  value={meetupAt}
                  onChange={(e) => setMeetupAt(e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700" htmlFor="meetup-capacity">
                  정원 (명, 비우면 제한 없음)
                </label>
                <input
                  id="meetup-capacity"
                  type="number"
                  min="1"
                  max="500"
                  className="field"
                  placeholder="예) 20"
                  value={meetupCapacity}
                  onChange={(e) => setMeetupCapacity(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700" htmlFor="meetup-place">
                  집결 장소
                </label>
                <input
                  id="meetup-place"
                  className="field"
                  placeholder="예) 세교호수공원 주차장 앞"
                  value={meetupPlace}
                  onChange={(e) => setMeetupPlace(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-bold text-slate-700" htmlFor="meetup-pace">
                  페이스 그룹
                </label>
                <input
                  id="meetup-pace"
                  className="field"
                  placeholder="예) 5:30~6:30/km 자유"
                  value={meetupPace}
                  onChange={(e) => setMeetupPace(e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {category === "course" && (
          <div>
            <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="course-km">
              코스 거리 (km, 선택)
            </label>
            <input
              id="course-km"
              type="number"
              step="0.1"
              min="0.1"
              className="field !w-40"
              placeholder="예) 10"
              value={courseKm}
              onChange={(e) => setCourseKm(e.target.value)}
            />
          </div>
        )}

        <div>
          <label className="mb-1 block text-[12px] font-bold text-slate-700" htmlFor="post-content">
            내용
          </label>
          <textarea
            id="post-content"
            className="field min-h-40"
            placeholder="내용을 입력하세요 (유튜브 주소를 넣으면 본문에 자동 미리보기로 보여요)"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            maxLength={5000}
          />
        </div>

        <div className="rounded-xl border border-sky-100 bg-sky-50/40 p-3">
          <ImageUploader value={images} onChange={setImages} />
        </div>

        {canNotice && (
          <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-slate-700">
            <input
              type="checkbox"
              className="h-4 w-4 accent-blue-600"
              checked={category === "notice" ? true : pinned}
              disabled={category === "notice"}
              onChange={(e) => setPinned(e.target.checked)}
            />
            📌 상단 고정 (공지는 자동 고정 · 운영진만 가능)
          </label>
        )}

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-600">
            {error}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <Link href={mode === "edit" && postId ? `${base}/${postId}` : base} className="btn-ghost">
            취소
          </Link>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? "저장 중…" : mode === "edit" ? "수정 저장" : "글 올리기"}
          </button>
        </div>
      </form>
    </div>
  );
}
