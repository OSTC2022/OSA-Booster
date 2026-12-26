import type { NextRequest } from "next/server";

import { jsonError, jsonOk, readJsonBody, requireSession, str } from "@/lib/api";
import { parseShoeInput } from "@/lib/member-shoes";
import {
  createMemberShoe,
  deleteMemberShoe,
  loadShoeBoard,
  restoreMemberShoe,
  retireMemberShoe,
  setDefaultMemberShoe,
  updateMemberShoe,
} from "@/lib/member-shoes-server";
import { getDb } from "@/lib/supabase";

export const dynamic = "force-dynamic";

/**
 * 크루원 「👟 내 신발장」 — 본인 신발 CRUD (로그인 회원 전용)
 *   GET    /api/me/shoes                → { ok, tableReady, shoes }
 *   POST   /api/me/shoes                → 신발 추가 (body: 신발 입력값)
 *   PATCH  /api/me/shoes                → { id, action?: "update"|"default"|"retire"|"restore", ...입력값 }
 *   DELETE /api/me/shoes?id=<shoeId>    → 삭제 (연결된 기록은 미지정으로)
 */

export async function GET() {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const db = getDb();
  const board = await loadShoeBoard(db, auth.session.member.id);
  return jsonOk({ tableReady: board.tableReady, shoes: board.shoes });
}

export async function POST(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const parsed = parseShoeInput(body);
  if (!parsed.ok) return jsonError(parsed.error, 400);

  const db = getDb();
  const result = await createMemberShoe(db, auth.session.member.id, parsed.value);
  if (!result.ok) return jsonError(result.error, 500);
  return jsonOk({ tableReady: result.board.tableReady, shoes: result.board.shoes });
}

export async function PATCH(request: Request) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const body = await readJsonBody(request);
  const id = str(body.id);
  if (!id) return jsonError("변경할 신발을 찾을 수 없습니다.", 400);
  const action = str(body.action) || "update";
  const db = getDb();
  const memberId = auth.session.member.id;

  let result;
  if (action === "default") {
    result = await setDefaultMemberShoe(db, memberId, id);
  } else if (action === "retire") {
    result = await retireMemberShoe(db, memberId, id);
  } else if (action === "restore") {
    result = await restoreMemberShoe(db, memberId, id);
  } else if (action === "update") {
    const parsed = parseShoeInput(body);
    if (!parsed.ok) return jsonError(parsed.error, 400);
    result = await updateMemberShoe(db, memberId, id, parsed.value);
  } else {
    return jsonError("알 수 없는 요청입니다.", 400);
  }

  if (!result.ok) return jsonError(result.error, 400);
  return jsonOk({ tableReady: result.board.tableReady, shoes: result.board.shoes });
}

export async function DELETE(request: NextRequest) {
  const auth = await requireSession();
  if (auth.error) return auth.error;
  const id = (request.nextUrl.searchParams.get("id") ?? "").trim();
  if (!id) return jsonError("삭제할 신발을 찾을 수 없습니다.", 400);
  const db = getDb();
  const result = await deleteMemberShoe(db, auth.session.member.id, id);
  if (!result.ok) return jsonError(result.error, 400);
  return jsonOk({ tableReady: result.board.tableReady, shoes: result.board.shoes });
}
