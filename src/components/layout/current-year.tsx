import { cacheLife } from "next/cache";

/** Cached for a day so the footer can be prerendered with Cache Components. */
export async function CurrentYear() {
  "use cache";
  cacheLife("days");
  return <>{new Date().getFullYear()}</>;
}
