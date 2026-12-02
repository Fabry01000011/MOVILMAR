import type { MetadataRoute } from "next";
import { resolveSiteUrl } from "@/lib/env";

/** Private and transactional pages also carry a noindex meta tag. */
const PRIVATE_PATHS = [
  "/admin",
  "/api/",
  "/carrito",
  "/checkout",
  "/mi-cuenta",
  "/pedido/",
  "/ingresar",
  "/registro",
  "/recuperar-contrasena",
  "/nueva-contrasena",
  "/auth/",
];

export default function robots(): MetadataRoute.Robots {
  const site = resolveSiteUrl().replace(/\/$/, "");
  return {
    rules: { userAgent: "*", allow: "/", disallow: PRIVATE_PATHS },
    sitemap: `${site}/sitemap.xml`,
  };
}
