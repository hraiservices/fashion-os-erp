import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  turbopack: {
    root: path.join(__dirname),
  },
  // Browsers request /favicon.ico directly regardless of the <link rel="icon"> tag that
  // metadata.icons generates — without this rewrite that bare request 404s (there's no static
  // src/app/favicon.ico anymore, on purpose: a static file there would permanently shadow a
  // shop's uploaded favicon/logo, which is exactly the "can't get rid of the default icon" bug
  // this exists to prevent) and browsers fall back to a generated icon instead of the real one.
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/api/branding/icon" }];
  },
  // Forensic audit finding (2026-11, Phase 4 Finding SEC-3): no security headers were set at
  // all, leaving every page — including the authenticated dashboard, the checkin PIN pad, and
  // the public order-tracking/invoice-share pages — iframeable by an arbitrary external site
  // (clickjacking), and removing a second layer of defense a CSP would give against XSS. The
  // app never embeds itself in an iframe anywhere (only self-contained preview iframes inside
  // its own pages, e.g. invoice-html-preview.tsx, which this doesn't affect), so DENY is safe.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
