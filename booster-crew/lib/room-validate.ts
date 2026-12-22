import { num, str } from "@/lib/api";
import { MAX_POST_IMAGES, parseImageUrls } from "@/lib/media-shared";
import { isMeetupCategory, isRoomCategory, kstLocalInputToIso } from "@/lib/room";
import type { CrewPostRow } from "@/lib/types";

export type ParsedRoomPost = {
  category: CrewPostRow["category"];
  title: string;
  content: string;
  pinned: boolean;
  images: string[];
  meetup_at: string | null;
  meetup_place: string | null;
  meetup_pace: string | null;
  meetup_capacity: number | null;
  course_km: number | null;
};

export function parseRoomPostBody(
  body: Record<string, unknown>,
): { ok: true; value: ParsedRoomPost } | { ok: false; error: string } {
  const categoryRaw = str(body.category);
  if (!isRoomCategory(categoryRaw)) return { ok: false, error: "게시판을 선택해 주세요." };
  const title = str(body.title);
  const content = str(body.content);
  if (title.length < 2 || title.length > 120) return { ok: false, error: "제목을 2~120자로 입력해 주세요." };
  if (content.length > 5000) return { ok: false, error: "내용은 5000자 이하로 입력해 주세요." };

  const images = parseImageUrls(body.images);
  if (images.length > MAX_POST_IMAGES) {
    return { ok: false, error: `사진은 최대 ${MAX_POST_IMAGES}장까지 첨부할 수 있습니다.` };
  }

  const isMeetup = isMeetupCategory(categoryRaw);
  const meetupAt = isMeetup ? kstLocalInputToIso(str(body.meetupAt)) : null;
  if (isMeetup && !meetupAt) return { ok: false, error: "모임 일시를 입력해 주세요." };
  const meetupPlace = isMeetup ? str(body.meetupPlace).slice(0, 80) || null : null;
  const meetupPace = isMeetup ? str(body.meetupPace).slice(0, 60) || null : null;
  const capacityRaw = isMeetup ? num(body.meetupCapacity) : null;
  if (capacityRaw !== null && (capacityRaw < 1 || capacityRaw > 500)) {
    return { ok: false, error: "정원은 1~500명 사이로 입력해 주세요." };
  }
  const courseKm = categoryRaw === "course" ? num(body.courseKm) : null;
  if (courseKm !== null && (courseKm <= 0 || courseKm > 500)) {
    return { ok: false, error: "거리(km)를 확인해 주세요." };
  }

  return {
    ok: true,
    value: {
      category: categoryRaw,
      title,
      content,
      pinned: body.pinned === true,
      images,
      meetup_at: meetupAt,
      meetup_place: meetupPlace,
      meetup_pace: meetupPace,
      meetup_capacity: capacityRaw === null ? null : Math.round(capacityRaw),
      course_km: courseKm,
    },
  };
}
