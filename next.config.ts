import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  async headers() {
    return [
      {
        // Páginas privadas: varían por sesión para que el Service Worker no sirva
        // HTML de un usuario a otro (ver public/sw.js).
        source: "/((?!_next/static|_next/image|api/|icons/|sw.js|offline.html|manifest.webmanifest|favicon.ico).*)",
        headers: [
          { key: "Vary", value: "Cookie" },
          { key: "X-Kinetic-Private", value: "1" },
        ],
      },
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
