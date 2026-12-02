import type { Metadata } from "next";
// font lokal dari paket `geist` (bukan next/font/google) supaya build Docker tidak butuh internet
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Toaster } from "sonner";
import "./globals.css";


export const metadata: Metadata = {
  title: "Agentiv Tether",
  description: "Follow-up client WhatsApp dengan jeda acak dan kuota harian.",
};

// Tema: dark default, pilihan user di localStorage "tether-theme" ("light" | "dark").
const themeScript = `try{if(localStorage.getItem("tether-theme")!=="light")document.documentElement.classList.add("dark")}catch(e){document.documentElement.classList.add("dark")}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="antialiased">
        {children}
        <Toaster position="bottom-right" richColors closeButton />
      </body>
    </html>
  );
}
