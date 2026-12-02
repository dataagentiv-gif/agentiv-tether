"use client";
// Tutorial ala CAPIO: tombol "Cara pakai" per halaman → modal berisi langkah + video pendek.
// Satu sumber data: public/panduan/panduan.json (dipakai juga halaman /panduan).
// Video direkam ulang dengan `npm run rekam-panduan` (scripts/rekam-panduan.mjs).
import { useEffect, useState } from "react";
import Link from "next/link";
import { CircleHelp, Play, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

export type Langkah = { id: string; halaman: string[]; judul: string; teks: string; video: string };

let cache: Promise<Langkah[]> | null = null;
export const muatPanduan = () => (cache ??= fetch("/panduan/panduan.json").then((r) => r.json()));

const KEY = "tether-panduan-dilihat";

export function halamanDari(pathname: string) {
  if (pathname === "/") return "beranda";
  if (pathname.startsWith("/manual")) return "manual";
  if (pathname.startsWith("/agent")) return "agent";
  if (pathname.startsWith("/campaigns")) return "kampanye";
  if (pathname.startsWith("/settings")) return "settings";
  return null;
}

export function LangkahItem({ l }: { l: Langkah }) {
  return (
    <section className="space-y-2">
      <h2 className="font-semibold">{l.judul}</h2>
      <p className="text-sm leading-relaxed text-muted-foreground">{l.teks}</p>
      <video
        src={`/panduan/${l.video}`}
        autoPlay
        loop
        muted
        playsInline
        className="aspect-[16/10] w-full rounded-xl border bg-black object-contain"
      />
    </section>
  );
}

/** Tombol "▶ Cara pakai" di header. Berdenyut sampai panduan pernah dibuka sekali. */
export function CaraPakai({ halaman }: { halaman: string }) {
  const [open, setOpen] = useState(false);
  const [langkah, setLangkah] = useState<Langkah[]>([]);
  const [baru, setBaru] = useState(false);

  useEffect(() => {
    try {
      setBaru(localStorage.getItem(KEY) !== "1");
    } catch {}
  }, []);

  const buka = async () => {
    setBaru(false);
    try {
      localStorage.setItem(KEY, "1");
    } catch {}
    const semua: Langkah[] = await muatPanduan().catch(() => []);
    setLangkah(semua.filter((l) => l.halaman.includes(halaman)));
    setOpen(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={buka}
        title="Video singkat cara pakai halaman ini"
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground transition hover:-translate-y-px hover:bg-primary/85",
          baru && "animate-[denyut_2s_ease-out_infinite] motion-reduce:animate-none",
        )}
      >
        <Play className="size-3 fill-current" /> Cara pakai
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-2xl">
          <DialogTitle>Cara pakai</DialogTitle>
          <div className="space-y-7">
            {langkah.map((l) => (
              <LangkahItem key={l.id} l={l} />
            ))}
          </div>
          <Link href="/panduan" onClick={() => setOpen(false)} className="text-sm text-info hover:underline">
            Lihat semua panduan →
          </Link>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Tombol bantuan melayang di kanan bawah: Panduan + Laporkan masalah. */
export function Bantuan() {
  const [open, setOpen] = useState(false);
  return (
    <div className="fixed bottom-5 right-5 z-30">
      {open && (
        <div className="absolute bottom-14 right-0 w-48 rounded-xl border bg-popover p-1.5 shadow-xl">
          <Link href="/panduan" onClick={() => setOpen(false)} className="block rounded-lg px-3 py-2 text-sm hover:bg-accent">
            Panduan
          </Link>
          <a
            href="https://github.com/dataagentiv-gif/agentiv-tether/issues"
            target="_blank"
            rel="noopener"
            onClick={() => setOpen(false)}
            className="block rounded-lg px-3 py-2 text-sm hover:bg-accent"
          >
            Laporkan masalah
          </a>
        </div>
      )}
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Bantuan"
        title="Bantuan"
        className="grid size-12 place-items-center rounded-full bg-primary text-primary-foreground shadow-lg transition hover:-translate-y-px"
      >
        {open ? <X className="size-5" /> : <CircleHelp className="size-6" />}
      </button>
    </div>
  );
}
