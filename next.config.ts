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

const nextConfig: NextConfig = {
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
