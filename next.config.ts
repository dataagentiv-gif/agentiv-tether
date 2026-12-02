import type { NextConfig } from "next";
import pkg from "./package.json";

const nextConfig: NextConfig = {
  output: "standalone",
  env: { NEXT_PUBLIC_APP_VERSION: pkg.version }, // ditampilkan di samping logo
  serverExternalPackages: ["better-sqlite3", "sharp"],
  devIndicators: false, // ikon "N" Next.js tidak ikut terekam di video panduan
};

export default nextConfig;
