// Pola resmi Next.js: blok if dengan NEXT_RUNTIME supaya kode Node tidak ikut di-bundle untuk edge.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    await import("./instrumentation-node");
  }
}
