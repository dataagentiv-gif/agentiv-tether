"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/client";
import type { AgentSessionRow } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { useNewSession } from "@/components/app-shell/new-session";

export default function AgentIndex() {
  const router = useRouter();
  const { create, busy } = useNewSession();
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    api<AgentSessionRow[]>("/api/agent/sessions")
      .then((l) => (l[0]?.status === "active" ? router.replace("/agent/" + l[0].id) : setEmpty(true)))
      .catch(() => setEmpty(true));
  }, [router]);

  if (!empty) return null;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/brand/logo-mark.svg" alt="" className="size-16" />
      <p className="max-w-xs text-sm text-muted-foreground">Mulai sesi agent baru untuk menyusun pesan follow-up.</p>
      <Button onClick={create} disabled={busy} className="rounded-[10px]">+ Sesi baru</Button>
    </div>
  );
}
