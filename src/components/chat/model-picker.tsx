"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Check, ChevronDown, Search } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { Provider } from "@/lib/types";

type Props = {
  providers: Provider[];
  providerId: number | null;
  modelId: number | null;
  disabled?: boolean;
  onChange: (providerId: number, modelId: number) => void;
};

export function ModelPicker({ providers, providerId, modelId, disabled, onChange }: Props) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [browse, setBrowse] = useState<number | null>(null);
  const activeProvider = providers.find((p) => p.id === (browse ?? providerId)) ?? providers[0];
  const current = providers.find((p) => p.id === providerId);
  const currentModel = current?.models.find((m) => m.id === modelId);

  const models = useMemo(
    () => (activeProvider?.models ?? []).filter((m) => m.modelId.toLowerCase().includes(q.toLowerCase())).slice(0, 200),
    [activeProvider, q],
  );

  if (!providers.length) {
    return (
      <Link href="/settings?tab=provider" className={buttonVariants({ variant: "outline", size: "sm" })}>
        Tambah provider AI
      </Link>
    );
  }

  return (
    <DropdownMenu open={open} onOpenChange={(o) => { setOpen(o); if (!o) { setQ(""); setBrowse(null); } }}>
      <DropdownMenuTrigger disabled={disabled} render={<Button variant="outline" size="sm" className="max-w-[60vw] gap-1.5 font-normal" />}>
          <span className="text-muted-foreground">{current?.name ?? "Provider"}</span>
          <span className="text-muted-foreground">/</span>
          <span className="truncate font-mono text-xs">{currentModel?.modelId ?? "pilih model"}</span>
          <ChevronDown className="size-3.5 opacity-60" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[min(92vw,380px)] p-0">
        <div className="flex gap-1 overflow-x-auto border-b p-2">
          {providers.map((p) => (
            <button
              key={p.id}
              onClick={() => setBrowse(p.id)}
              className={cn(
                "whitespace-nowrap rounded-md px-2.5 py-1 text-xs",
                p.id === activeProvider?.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent",
              )}
            >
              {p.name}
            </button>
          ))}
        </div>
        <div className="relative border-b p-2">
          <Search className="absolute left-4 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.stopPropagation()}
            placeholder="Cari model…"
            className="h-8 pl-7 text-sm"
          />
        </div>
        <div className="max-h-72 overflow-y-auto p-1">
          {models.length === 0 && (
            <p className="p-3 text-center text-xs text-muted-foreground">
              Belum ada model. <Link href="/settings?tab=provider" className="text-info underline">Sync atau tambah model</Link>
            </p>
          )}
          {models.map((m) => (
            <button
              key={m.id}
              onClick={() => { onChange(activeProvider.id, m.id); setOpen(false); }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left font-mono text-xs hover:bg-accent"
            >
              <Check className={cn("size-3.5 shrink-0", m.id === modelId ? "opacity-100 text-brand" : "opacity-0")} />
              <span className="truncate">{m.modelId}</span>
            </button>
          ))}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
