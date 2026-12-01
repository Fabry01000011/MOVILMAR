import type { NextConfig } from "next";

// Only product photos from this project's public bucket may be optimized.
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const productImagesPattern = supabaseUrl
  ? [
      new URL(
        `${supabaseUrl.replace(/\/$/, "")}/storage/v1/object/public/product-images/**`,
      ),
    ]
  : [];

/**
 * Baseline headers for every response. The CSP deliberately leaves scripts
 * alone: a nonce-based script policy forces dynamic rendering and would drop
 * the prerendered catalog shell. `form-action` is omitted because browsers
 * apply it to the redirect after a form post, which would block the jump to
 * Mercado Pago's checkout.
 */
const SECURITY_HEADERS = [
  {
    key: "Content-Security-Policy",
    value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
] as const;

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: [...SECURITY_HEADERS] }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    serverActions: {
      // The admin CSV import sends up to 3000 rows in one action (default 1MB).
      // Stays under Vercel's 4.5MB request limit; every action validates input.
      bodySizeLimit: "4mb",
    },
  },
  images: {
    remotePatterns: productImagesPattern,
    formats: ["image/avif", "image/webp"],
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
