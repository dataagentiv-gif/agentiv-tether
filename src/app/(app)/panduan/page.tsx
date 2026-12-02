"use client";
import { useEffect, useState } from "react";
import { LangkahItem, muatPanduan, type Langkah } from "@/components/help/panduan";

export default function PanduanPage() {
  const [langkah, setLangkah] = useState<Langkah[] | null>(null);
  useEffect(() => {
    muatPanduan().then(setLangkah).catch(() => setLangkah([]));
  }, []);

  return (
    <div className="mx-auto w-full max-w-3xl space-y-8 p-4 md:p-8">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Panduan</h2>
        <p className="text-sm text-muted-foreground">Urutan pemakaian Tether dari awal, masing-masing dengan video singkat.</p>
      </div>
      {langkah === null ? (
        <p className="text-sm text-muted-foreground">Memuat…</p>
      ) : (
        langkah.map((l) => (
          <div key={l.id} className="rounded-2xl border bg-card p-5">
            <LangkahItem l={l} />
          </div>
        ))
      )}
    </div>
  );
}
