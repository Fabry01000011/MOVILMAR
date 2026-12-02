import type { Metadata } from "next";

/**
 * For private and transactional pages (cart, checkout, account, orders,
 * sign-in, admin). robots.txt also disallows them; the meta tag covers URLs
 * that search engines discover through links anyway.
 */
export const NOINDEX: Metadata["robots"] = { index: false, follow: false };
