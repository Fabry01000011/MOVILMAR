import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { getSitemapEntries } from "@/features/catalog/queries";
import { resolveSiteUrl } from "@/lib/env";

/**
 * Rendered per request (the catalog data itself is cached for hours), so it
 * never freezes a build-time copy of a catalog that changes every day.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const site = resolveSiteUrl().replace(/\/$/, "");
  const pages: MetadataRoute.Sitemap = [
    { url: `${site}/`, changeFrequency: "daily", priority: 1 },
    { url: `${site}/catalogo`, changeFrequency: "daily", priority: 0.9 },
  ];
  try {
    const entries = await getSitemapEntries();
    return [
      ...pages,
      ...entries.map((e) => ({
        url: `${site}${e.path}`,
        lastModified: e.updatedAt,
        changeFrequency: "weekly" as const,
        priority: e.path.startsWith("/categoria/") ? 0.8 : 0.7,
      })),
    ];
  } catch (error) {
    // A partial sitemap beats a 500 that search engines would cache.
    console.error("sitemap: catalog unavailable", (error as Error).message);
    return pages;
  }
}
