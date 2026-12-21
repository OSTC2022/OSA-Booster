import { jsonOk } from "@/lib/api";
import { clearSessionCookie, getSession } from "@/lib/auth";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

export async function POST() {
  const session = await getSession();
  if (session) {
    const db = getDb();
    await db
      .from("crew_members")
      .update({ session_token: null })
      .eq("id", session.member.id);
  }
  const response = jsonOk();
  clearSessionCookie(response);
  return response;
}
