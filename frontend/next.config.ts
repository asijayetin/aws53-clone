import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  async headers() {
    const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL;
    let apiOrigin = "'self'";
    if (apiBaseUrl && apiBaseUrl.startsWith("http")) {
      try { apiOrigin = new URL(apiBaseUrl).origin; } catch { /* Keep same-origin API access only for invalid config. */ }
    }
    const scriptSources = process.env.NODE_ENV === "development"
      ? "'self' 'unsafe-inline' 'unsafe-eval'"
      : "'self' 'unsafe-inline'";
    const securityHeaders = [
      { key: "Content-Security-Policy", value: `default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: blob:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src ${scriptSources}; connect-src 'self' ${apiOrigin}${process.env.NODE_ENV === "development" ? " ws: wss:" : ""}` },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "Strict-Transport-Security", value: "max-age=31536000" },
      { key: "Cache-Control", value: "private, no-store, max-age=0, must-revalidate" },
    ];
    return [
      { source: "/((?!_next/static).*)", headers: securityHeaders },
    ];
  },
  async rewrites() {
    const apiOrigin = process.env.API_ORIGIN?.replace(/\/$/, "");
    if (!apiOrigin) return [];
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
};

export default nextConfig;
