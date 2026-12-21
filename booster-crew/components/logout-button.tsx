"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function LogoutButton({
  className = "rounded-lg px-2 py-1.5 text-[12px] font-semibold text-slate-500 hover:bg-sky-50 hover:text-blue-700",
  label = "로그아웃",
}: {
  className?: string;
  label?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await fetch("/api/auth/logout", { method: "POST" });
        } finally {
          router.push("/");
          router.refresh();
          setBusy(false);
        }
      }}
      className={className}
    >
      {busy ? "…" : label}
    </button>
  );
}
