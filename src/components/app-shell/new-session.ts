"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/client";

// Buat sesi agent baru lalu buka. Dipakai sidebar, Beranda, dan /agent.
export function useNewSession() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    try {
      const { id } = await api<{ id: string }>("/api/agent/sessions", { method: "POST", json: {} });
      window.dispatchEvent(new Event("tether:sessions-changed"));
      router.push("/agent/" + id);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { create, busy };
}
