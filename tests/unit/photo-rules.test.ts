import { describe, expect, it } from "vitest";
import {
  buildPhotoPath,
  fitWithin,
  isUploadContentType,
  isValidPhotoPath,
} from "@/features/catalog/admin/photo-rules";

const PRODUCT = "d0000000-0000-4000-8000-000000000001";
const OTHER = "d0000000-0000-4000-8000-000000000002";

describe("buildPhotoPath / isValidPhotoPath", () => {
  it("builds unique paths inside the product folder", () => {
    const a = buildPhotoPath(PRODUCT, "image/webp");
    const b = buildPhotoPath(PRODUCT, "image/jpeg");
    expect(a).toMatch(new RegExp(`^products/${PRODUCT}/[0-9a-f-]{36}\\.webp$`));
    expect(b.endsWith(".jpg")).toBe(true);
    expect(a).not.toBe(buildPhotoPath(PRODUCT, "image/webp"));
    expect(isValidPhotoPath(PRODUCT, a)).toBe(true);
  });

  it.each([
    `products/${OTHER}/11111111-1111-4111-8111-111111111111.webp`,
    `products/${PRODUCT}/../${OTHER}/11111111-1111-4111-8111-111111111111.webp`,
    `products/${PRODUCT}/11111111-1111-4111-8111-111111111111.svg`,
    `products/${PRODUCT}/foto.webp`,
    `/products/${PRODUCT}/11111111-1111-4111-8111-111111111111.webp`,
    "",
  ])("rejects %s", (path) => {
    expect(isValidPhotoPath(PRODUCT, path)).toBe(false);
  });

  it("rejects a non-UUID product id (no regex injection)", () => {
    expect(
      isValidPhotoPath(
        ".*",
        "products/x/11111111-1111-4111-8111-111111111111.webp",
      ),
    ).toBe(false);
  });
});

describe("isUploadContentType", () => {
  it("accepts only formats the bucket stores", () => {
    expect(isUploadContentType("image/webp")).toBe(true);
    expect(isUploadContentType("image/jpeg")).toBe(true);
    expect(isUploadContentType("image/heic")).toBe(false);
    expect(isUploadContentType("image/svg+xml")).toBe(false);
  });
});

describe("fitWithin", () => {
  it("scales the longest side down", () => {
    expect(fitWithin(4032, 3024)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 });
  });

  it("never upscales small photos", () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it("rejects empty images", () => {
    expect(() => fitWithin(0, 100)).toThrow(RangeError);
  });
});
