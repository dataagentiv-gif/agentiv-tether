"use client";
import { useState } from "react";
import { api } from "@/lib/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Brand } from "@/components/brand";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/login", { method: "POST", json: { password } });
      window.location.href = "/";
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-background px-4">
      <form onSubmit={submit} className="w-full max-w-[360px] space-y-5 rounded-2xl border bg-card p-6">
        <Brand variant="login" />
        <Input type="password" autoFocus autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} className="h-10 rounded-[10px]" />
        {error && <p className="text-sm text-danger">{error}</p>}
        <Button type="submit" disabled={busy || !password} className="h-10 w-full rounded-[10px]">
          {busy ? "Masuk…" : "Masuk"}
        </Button>
      </form>
    </main>
  );
}
