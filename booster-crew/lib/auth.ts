import { randomBytes } from "crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";

import { getDb } from "@/lib/supabase";
import type { CrewMemberRow, CrewRow } from "@/lib/types";

export const SESSION_COOKIE = "crew_session";
export const SESSION_MAX_AGE = 60 * 60 * 24 * 60; // 60일 (로그인 상태 유지)

export type SessionContext = {
  member: CrewMemberRow;
  crew: CrewRow;
};

export function createSessionToken(): string {
  return randomBytes(24).toString("hex");
}

/** 로그인 상태 유지(remember=true)면 60일 쿠키, 아니면 브라우저를 닫으면 끊기는 세션 쿠키 */
export function setSessionCookie(response: NextResponse, token: string, remember = true): void {
  const options: Parameters<NextResponse["cookies"]["set"]>[2] = {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  };
  if (remember) options.maxAge = SESSION_MAX_AGE;
  response.cookies.set(SESSION_COOKIE, token, options);
}

export function clearSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

/** 현재 로그인한 크루원과 소속 크루 */
export async function getSession(): Promise<SessionContext | null> {
  try {
    const jar = await cookies();
    const token = jar.get(SESSION_COOKIE)?.value;
    if (!token) return null;
    const db = getDb();
    const { data: member, error } = await db
      .from("crew_members")
      .select("*")
      .eq("session_token", token)
      .maybeSingle();
    if (error || !member) return null;
    const row = member as CrewMemberRow;
    const { data: crew } = await db
      .from("crews")
      .select("*")
      .eq("id", row.crew_id)
      .maybeSingle();
    if (!crew) return null;
    return { member: row, crew: crew as CrewRow };
  } catch {
    return null;
  }
}

export function isCrewAdmin(member: CrewMemberRow | null | undefined): boolean {
  return Boolean(member && (member.crew_role === "owner" || member.crew_role === "manager"));
}

export function isPlatformAdmin(member: CrewMemberRow | null | undefined): boolean {
  return Boolean(member && member.platform_role === "admin");
}
