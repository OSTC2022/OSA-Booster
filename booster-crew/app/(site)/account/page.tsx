import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccountView } from "@/components/account-view";
import { BlockedMembersPanel } from "@/components/blocked-members-panel";
import { MyJoinApplications } from "@/components/my-join-applications";
import { getSession, isApprovedMember } from "@/lib/auth";
import { getBlockedMembers } from "@/lib/blocks";
import { getMembersByCrew } from "@/lib/data";
import { getMyJoinApplications } from "@/lib/join-requests";
import { normalizePbDetails } from "@/lib/pb";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "프로필 · 기본정보 수정" };

export default async function AccountPage() {
  const session = await getSession();
  if (!session) redirect("/login?next=/account");
  const { member } = session;
  const crew = session.crew;
  const approvedCrew = Boolean(crew && isApprovedMember(member));
  // 가입 신청 현황·크루원 수·차단한 회원 목록을 병렬 조회
  const [myJoin, members, blockedMembers] = await Promise.all([
    getMyJoinApplications(member, crew),
    approvedCrew && crew ? getMembersByCrew(crew.id) : Promise.resolve([]),
    getBlockedMembers(member.id),
  ]);
  const otherMemberCount = Math.max(0, members.length - 1);

  const placeholderCrew = {
    id: "",
    name:
      member.join_status === "pending" && crew
        ? `${crew.name} · 승인 대기`
        : crew
          ? `${crew.name} · 승인 대기`
          : "무소속",
    color: crew?.color ?? "#2563eb",
    inviteCode: "",
  };

  return (
    <div className="space-y-5">
      <MyJoinApplications
        items={myJoin.applications}
        canApply={isApprovedMember(member)}
        showApplyForm={!crew}
      />
      <AccountView
        crewless={!approvedCrew}
        otherMemberCount={otherMemberCount}
        member={{
          name: member.name,
          phone: member.phone,
          crewRole: member.crew_role,
          platformRole: member.platform_role,
        }}
        info={{
          birthDate6: member.birth_date6 ?? "",
          genderDigit: member.gender_digit ?? "",
          address: member.address ?? "",
          email: member.email ?? "",
        }}
        crew={
          approvedCrew && crew
            ? { id: crew.id, name: crew.name, color: crew.color, inviteCode: crew.invite_code }
            : placeholderCrew
        }
        profile={{
          bio: member.bio ?? "",
          avatarUrl: member.avatar_url ?? "",
          coverPhotoUrl: member.cover_photo_url ?? "",
          instagramHandle: member.instagram_handle ?? "",
          pb5k: member.pb_5k ?? "",
          pb10k: member.pb_10k ?? "",
          pbHalf: member.pb_half ?? "",
          pbFull: member.pb_full ?? "",
          featuredPb: member.featured_pb ?? "full",
          pbDetails: normalizePbDetails(member.pb_details),
        }}
        account={{
          username: member.username ?? "",
          hasPassword: Boolean(member.password_hash),
        }}
        recordsPublic={member.records_public !== false}
      />
      <BlockedMembersPanel items={blockedMembers} />
    </div>
  );
}
