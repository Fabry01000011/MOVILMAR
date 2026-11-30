import { describe, expect, it } from "vitest";
import { ADMIN_NAV, isActiveNavItem } from "@/features/admin/nav";

describe("isActiveNavItem", () => {
  it("matches the panel home only on /admin", () => {
    expect(isActiveNavItem("/admin", "/admin")).toBe(true);
    expect(isActiveNavItem("/admin/productos", "/admin")).toBe(false);
  });

  it("keeps a section active on its sub-pages", () => {
    expect(isActiveNavItem("/admin/productos", "/admin/productos")).toBe(true);
    expect(
      isActiveNavItem("/admin/productos/abc/fotos", "/admin/productos"),
    ).toBe(true);
  });

  it("does not match sections that merely share a prefix", () => {
    expect(isActiveNavItem("/admin/productos-viejos", "/admin/productos")).toBe(
      false,
    );
  });
});

describe("ADMIN_NAV", () => {
  it("has unique destinations under /admin", () => {
    const hrefs = ADMIN_NAV.map((i) => i.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const href of hrefs) expect(href.startsWith("/admin")).toBe(true);
  });
});
