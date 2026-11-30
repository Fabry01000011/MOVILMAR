import { describe, expect, it } from "vitest";
import { centsToInput, formatArs, parseArsToCents } from "@/lib/money";

describe("formatArs", () => {
  it("formats integer cents as Argentine pesos", () => {
    // Intl output uses a non-breaking space after the symbol.
    expect(formatArs(1_250_000).replace(/\s/g, " ")).toBe("$ 12.500");
    expect(formatArs(1_250_050).replace(/\s/g, " ")).toBe("$ 12.500,5");
  });

  it("rejects non-integer amounts", () => {
    expect(() => formatArs(10.5)).toThrow(RangeError);
  });
});

describe("parseArsToCents", () => {
  it.each([
    ["12500", 1_250_000],
    ["12.500", 1_250_000],
    ["12.500,50", 1_250_050],
    ["12500,5", 1_250_050],
    ["12500.5", 1_250_050],
    ["$ 1.234.567", 123_456_700],
    ["0", 0],
    // A dot followed by exactly three digits is a thousands separator.
    ["10.999", 1_099_900],
    // A dot followed by one or two digits is a decimal point.
    ["1.50", 150],
  ])("parses %s", (input, expected) => {
    expect(parseArsToCents(input)).toBe(expected);
  });

  it.each(["", "abc", "-100", "12,345,6", "1.2.3", "1,234"])(
    "rejects %s",
    (input) => {
      expect(parseArsToCents(input)).toBeNull();
    },
  );
});

describe("centsToInput", () => {
  it("formats cents the way an admin types them", () => {
    expect(centsToInput(1_500_000)).toBe("15.000");
    expect(centsToInput(1_250_050)).toBe("12.500,50");
    expect(centsToInput(5)).toBe("0,05");
  });

  it("round-trips with parseArsToCents", () => {
    for (const cents of [0, 1, 99, 100, 1_234_567, 999_999_999]) {
      expect(parseArsToCents(centsToInput(cents))).toBe(cents);
    }
  });
});
