import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The app is fully dynamic and sign-in gated, so the classic dynamic
  // rendering model is simpler than Cache Components here.
  cacheComponents: false,
  // The PDF form template is read from disk at request time; make sure it is
  // bundled with every serverless function on Vercel.
  outputFileTracingIncludes: {
    "/*": ["./assets/**/*"],
    "/**": ["./assets/**/*"],
  },
  // pdf.js's worker and fonts (scripts/copy-pdfjs.mjs) sit under their version
  // number, so a phone can keep them instead of asking again on every preview.
  async headers() {
    return [{ source: "/pdfjs/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
