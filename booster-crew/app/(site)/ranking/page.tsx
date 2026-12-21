import { redirect } from "next/navigation";

/** 예전 /ranking 주소로 들어오면 대항전 보드(/board)로 보냅니다. */
export default function RankingPage() {
  redirect("/board");
}
