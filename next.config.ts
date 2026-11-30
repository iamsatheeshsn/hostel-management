import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Camera is needed by the canteen QR scanner; nothing else is used
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR || ".next",
  serverExternalPackages: ["mysql2", "bcryptjs", "exceljs", "nodemailer"],
  // Snapshot mode (DATA_SNAPSHOT=1) reads db/snapshot at run time, so ship it with every server function
  outputFileTracingIncludes: { "/**": ["./db/snapshot/**/*"] },
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
