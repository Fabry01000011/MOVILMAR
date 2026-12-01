import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Server actions are public HTTP endpoints: anyone can call them with any
 * arguments, regardless of which page rendered the form. This test turns the
 * project convention into a rule: every exported action in a "use server"
 * file checks the session before doing anything else. The database repeats
 * the check (RLS, admin RPCs), so this guards the UX layer, not the data.
 *
 * A new "use server" file fails here until it is classified below.
 */
const ROOT = join(__dirname, "../..");
const SRC = join(ROOT, "src");

type Guard = "admin" | "user" | "public";

const CLASSIFICATION: Record<string, Guard> = {
  "src/features/catalog/admin/category-actions.ts": "admin",
  "src/features/catalog/admin/photo-actions.ts": "admin",
  "src/features/catalog/admin/product-actions.ts": "admin",
  "src/features/catalog/import/actions.ts": "admin",
  "src/features/inventory/actions.ts": "admin",
  "src/features/orders/actions.ts": "admin",
  "src/features/settings/actions.ts": "admin",
  "src/features/account/actions.ts": "user",
  // Public by design: sign-in/sign-up, the guest cart and guest checkout.
  // Prices, totals and stock are computed in the database from variant ids.
  "src/features/auth/actions.ts": "public",
  "src/features/cart/actions.ts": "public",
  "src/features/checkout/actions.ts": "public",
};

const GUARD_CALL: Record<Exclude<Guard, "public">, RegExp> = {
  admin: /^\s*(?:const \w+ = )?await requireAdmin\(\);/,
  user: /^\s*(?:const \w+ = )?await requireUser\("[^"]+"\);/,
};

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

function serverActionFiles(): string[] {
  return sourceFiles(SRC)
    .filter((f) => /^\s*["']use server["'];?/.test(readFileSync(f, "utf8")))
    .map((f) => relative(ROOT, f).split("\\").join("/"))
    .sort();
}

/** The first statement inside each exported async function's body. */
function exportedActions(source: string): { name: string; first: string }[] {
  const out: { name: string; first: string }[] = [];
  const re = /^export async function (\w+)\s*\(/gm;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    // Walk to the parenthesis closing the parameter list.
    let depth = 0;
    let i = m.index + m[0].length - 1;
    for (; i < source.length; i++) {
      if (source[i] === "(") depth++;
      if (source[i] === ")" && --depth === 0) break;
    }
    // The body opens with the first "{" that ends a line after it.
    const open = /\{[ \t]*\r?\n/.exec(source.slice(i));
    if (!open) throw new Error(`no body found for ${m[1]}`);
    const body = source.slice(i + open.index + open[0].length);
    const first = body
      .split("\n")
      .find((l) => l.trim() !== "" && !l.trim().startsWith("//"));
    out.push({ name: m[1] ?? "", first: first ?? "" });
  }
  return out;
}

describe("server action authorization", () => {
  const files = serverActionFiles();

  it("classifies every server action file", () => {
    expect(files).toEqual(Object.keys(CLASSIFICATION).sort());
  });

  for (const file of files) {
    const guard = CLASSIFICATION[file];
    if (!guard || guard === "public") continue;
    const source = readFileSync(join(ROOT, file), "utf8");
    const actions = exportedActions(source);

    it(`${file} exports actions`, () => {
      expect(actions.length).toBeGreaterThan(0);
    });

    for (const { name, first } of actions) {
      it(`${file} › ${name} checks the ${guard} session first`, () => {
        expect(first).toMatch(GUARD_CALL[guard]);
      });
    }
  }

  it("only exports async functions from server action files", () => {
    for (const file of files) {
      const source = readFileSync(join(ROOT, file), "utf8");
      const exports = source.match(
        /^export (?!async function|type |interface )/gm,
      );
      expect(exports, file).toBeNull();
    }
  });
});
