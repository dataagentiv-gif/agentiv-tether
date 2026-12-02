"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api } from "@/lib/client";
import type { Status } from "@/lib/types";

type Ctx = { status: Status | null; refresh: () => Promise<void> };
const StatusCtx = createContext<Ctx>({ status: null, refresh: async () => {} });

export const useStatus = () => useContext(StatusCtx);

export function StatusProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<Status | null>(null);
  const refresh = useCallback(async () => {
    try {
      setStatus(await api<Status>("/api/status"));
    } catch {
      /* polling berikutnya akan mencoba lagi */
    }
  }, []);
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 10_000);
    return () => clearInterval(t);
  }, [refresh]);
  return <StatusCtx.Provider value={{ status, refresh }}>{children}</StatusCtx.Provider>;
}
