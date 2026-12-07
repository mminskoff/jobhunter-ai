import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Lets the Playwright server run beside `npm run dev` without sharing a build dir.
  devIndicators: { position: "bottom-right" },
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // pdfkit reads font metric files from its own package dir; keep these server-only and unbundled.
  serverExternalPackages: ["pdfkit", "unpdf", "@prisma/client", "jszip", "docx", "playwright-core"],
};

export default nextConfig;
