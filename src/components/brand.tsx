/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/utils";

export const APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "dev";

/** Kredit "by agentiv" seperti di CAPIO. Logo gelap di tema terang, varian terang di tema gelap. */
export function ByAgentiv({ className }: { className?: string }) {
  return (
    <a
      href="https://github.com/dataagentiv-gif/agentiv-tether"
      target="_blank"
      rel="noopener"
      title="Dibuat oleh Agentiv"
      className={cn("flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground", className)}
    >
      by
      <img src="/brand/agentiv.png" alt="Agentiv" width={400} height={93} className="h-3 w-auto dark:hidden" />
      <img src="/brand/agentiv-light.png" alt="Agentiv" width={400} height={93} className="hidden h-3 w-auto dark:block" />
    </a>
  );
}

export function VersionTag({ className }: { className?: string }) {
  return (
    <span title="Versi Tether yang terpasang" className={cn("font-mono text-[11px] tabular-nums text-muted-foreground", className)}>
      v{APP_VERSION}
    </span>
  );
}

/** Logo + nama + by agentiv + versi. `compact` = hanya logo (sidebar diciutkan). */
export function Brand({ variant = "sidebar", compact = false }: { variant?: "sidebar" | "login"; compact?: boolean }) {
  const mark = <img src="/brand/logo-mark.svg" alt="Tether" className={variant === "login" ? "size-11" : "size-9"} />;
  if (compact) return mark;

  if (variant === "login") {
    return (
      <div className="flex items-center justify-center gap-3">
        {mark}
        <span className="text-xl font-bold tracking-tight">Tether</span>
        <ByAgentiv className="border-l pl-3" />
        <VersionTag className="border-l pl-3" />
      </div>
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {mark}
      <div className="min-w-0 leading-none">
        <div className="flex items-center gap-2.5">
          <span className="text-base font-bold tracking-tight">Tether</span>
          <ByAgentiv className="border-l pl-2.5" />
        </div>
        <VersionTag className="mt-1 block" />
      </div>
    </div>
  );
}
