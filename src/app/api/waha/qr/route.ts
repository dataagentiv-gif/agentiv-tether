import { qr } from "@/waha/client";
import { fail } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const res = await qr();
    if (!res.ok) return fail(409, "qr_unavailable", "QR belum tersedia. Pastikan sesi sudah dimulai.");
    return new Response(await res.arrayBuffer(), { headers: { "Content-Type": "image/png", "Cache-Control": "no-store" } });
  } catch {
    return fail(502, "waha_unreachable", "WAHA tidak bisa dihubungi.");
  }
}
