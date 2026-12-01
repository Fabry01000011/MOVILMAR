import { parseArsToCents } from "@/lib/money";
import { slugify } from "../admin/product-schema";

/**
 * Spreadsheet -> import payload for public.admin_import_catalog.
 *
 * One row per variant. Rows with the same product (same "url", or the same
 * name when "url" is empty) form one product. Runs in the browser for the
 * preview and again on the server before anything is saved.
 */

export const MAX_IMPORT_ROWS = 3000;

const COLUMN_ALIASES = {
  name: ["producto", "nombre", "titulo"],
  slug: ["url", "slug", "direccion web"],
  category: ["categoria"],
  subcategory: ["subcategoria"],
  brand: ["marca"],
  description: ["descripcion"],
  option1Name: ["opcion1 nombre", "opcion 1 nombre", "opcion1"],
  option1Value: ["opcion1 valor", "opcion 1 valor"],
  option2Name: ["opcion2 nombre", "opcion 2 nombre", "opcion2"],
  option2Value: ["opcion2 valor", "opcion 2 valor"],
  option3Name: ["opcion3 nombre", "opcion 3 nombre", "opcion3"],
  option3Value: ["opcion3 valor", "opcion 3 valor"],
  sku: ["sku", "codigo"],
  price: ["precio"],
  salePrice: ["precio oferta", "precio promocional", "oferta"],
  stock: ["stock", "cantidad"],
  isActive: ["publicado", "activo", "visible"],
  isFeatured: ["destacado"],
} as const;
type Column = keyof typeof COLUMN_ALIASES;
const REQUIRED: Column[] = ["name", "sku", "price"];

export const TEMPLATE: string[][] = [
  [
    "producto",
    "url",
    "categoria",
    "subcategoria",
    "marca",
    "descripcion",
    "opcion1_nombre",
    "opcion1_valor",
    "opcion2_nombre",
    "opcion2_valor",
    "sku",
    "precio",
    "precio_oferta",
    "stock",
    "publicado",
    "destacado",
  ],
  [
    "Funda de silicona iPhone 15",
    "",
    "Fundas",
    "Silicone case",
    "Movilmar",
    "Interior de microfibra.",
    "Color",
    "Negro",
    "",
    "",
    "FUN15-NEG",
    "15000",
    "12000",
    "5",
    "si",
    "no",
  ],
  [
    "Funda de silicona iPhone 15",
    "",
    "Fundas",
    "Silicone case",
    "",
    "",
    "Color",
    "Rojo",
    "",
    "",
    "FUN15-ROJ",
    "15000",
    "12000",
    "3",
    "",
    "",
  ],
  [
    "Cargador USB-C 20W",
    "",
    "Cargadores",
    "",
    "Movilmar",
    "Carga rápida.",
    "",
    "",
    "",
    "",
    "CARG-20W",
    "21000",
    "",
    "10",
    "si",
    "si",
  ],
];

const SKU_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[_\s]+/g, " ")
    .trim();

export type ImportVariant = {
  sku: string;
  options: [string | null, string | null, string | null];
  price_ars_cents: number;
  sale_price_ars_cents: number | null;
  stock: number | null;
};

export type ImportProduct = {
  slug: string;
  name: string;
  category: string | null;
  /** Optional second level under `category` (created if missing). */
  subcategory: string | null;
  brand: string | null;
  description: string | null;
  option_names: [string | null, string | null, string | null];
  is_active: boolean | null;
  is_featured: boolean | null;
  variants: ImportVariant[];
};

export type ImportIssue = { line: number; message: string };

export type ImportPlan = {
  products: ImportProduct[];
  errors: ImportIssue[];
  warnings: string[];
  rowCount: number;
};

function parseFlag(value: string): boolean | null | "invalid" {
  const v = fold(value);
  if (v === "") return null;
  if (["si", "s", "1", "true", "yes", "x"].includes(v)) return true;
  if (["no", "n", "0", "false"].includes(v)) return false;
  return "invalid";
}

function withoutLine(p: ImportProduct & { firstLine: number }): ImportProduct {
  const { firstLine, ...product } = p;
  void firstLine;
  return product;
}

export function buildImportPlan(table: string[][]): ImportPlan {
  const errors: ImportIssue[] = [];
  const warnings: string[] = [];
  const [header, ...body] = table;
  if (!header)
    return {
      products: [],
      errors: [{ line: 1, message: "El archivo está vacío." }],
      warnings,
      rowCount: 0,
    };

  // Map header cells to known columns.
  const index = new Map<Column, number>();
  header.forEach((cell, i) => {
    const key = fold(cell);
    const column = (Object.keys(COLUMN_ALIASES) as Column[]).find((c) =>
      (COLUMN_ALIASES[c] as readonly string[]).includes(key),
    );
    if (column && !index.has(column)) index.set(column, i);
    else if (key)
      warnings.push(`La columna «${cell.trim()}» no se usa y se ignora.`);
  });
  const missing = REQUIRED.filter((c) => !index.has(c));
  if (missing.length > 0) {
    const names = missing.map((c) => COLUMN_ALIASES[c][0]).join(", ");
    return {
      products: [],
      errors: [{ line: 1, message: `Faltan columnas obligatorias: ${names}.` }],
      warnings,
      rowCount: body.length,
    };
  }
  if (body.length > MAX_IMPORT_ROWS) {
    return {
      products: [],
      errors: [
        {
          line: 1,
          message: `Máximo ${MAX_IMPORT_ROWS} filas por archivo (tiene ${body.length}). Dividilo en partes.`,
        },
      ],
      warnings,
      rowCount: body.length,
    };
  }

  const cell = (row: string[], c: Column) => {
    const i = index.get(c);
    return i === undefined ? "" : (row[i] ?? "").trim();
  };

  const products = new Map<string, ImportProduct & { firstLine: number }>();
  const skus = new Map<string, number>();

  body.forEach((row, i) => {
    const line = i + 2; // header is line 1
    const fail = (message: string) => errors.push({ line, message });
    const before = errors.length;

    const name = cell(row, "name");
    if (!name) fail("Falta el nombre del producto.");
    else if (name.length > 160) fail("El nombre supera 160 caracteres.");

    const slug = cell(row, "slug")
      ? cell(row, "slug").toLowerCase()
      : slugify(name);
    if (name && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug))
      fail(`La url «${slug}» solo puede tener minúsculas, números y guiones.`);

    const sku = cell(row, "sku").toUpperCase();
    if (!SKU_RE.test(sku))
      fail(
        sku
          ? `SKU inválido «${sku}» (sin espacios ni símbolos).`
          : "Falta el SKU.",
      );
    else if (skus.has(sku))
      fail(`SKU repetido: ya está en la línea ${skus.get(sku)}.`);
    else skus.set(sku, line);

    const price = parseArsToCents(cell(row, "price"));
    if (price === null) fail(`Precio inválido «${cell(row, "price")}».`);
    const saleText = cell(row, "salePrice");
    const sale = saleText ? parseArsToCents(saleText) : null;
    if (saleText && sale === null)
      fail(`Precio de oferta inválido «${saleText}».`);
    else if (sale !== null && price !== null && sale >= price)
      fail("El precio de oferta debe ser menor al precio.");

    const stockText = cell(row, "stock");
    const stock =
      stockText === ""
        ? null
        : /^\d+$/.test(stockText)
          ? Number(stockText)
          : NaN;
    if (Number.isNaN(stock) || (stock !== null && stock > 100_000))
      fail(`Stock inválido «${stockText}» (número entero, 0 o más).`);

    const isActive = parseFlag(cell(row, "isActive"));
    const isFeatured = parseFlag(cell(row, "isFeatured"));
    if (isActive === "invalid") fail("«publicado» tiene que ser si o no.");
    if (isFeatured === "invalid") fail("«destacado» tiene que ser si o no.");

    const optionNames = [
      cell(row, "option1Name"),
      cell(row, "option2Name"),
      cell(row, "option3Name"),
    ];
    const optionValues = [
      cell(row, "option1Value"),
      cell(row, "option2Value"),
      cell(row, "option3Value"),
    ];
    optionNames.forEach((n, d) => {
      if (n && !optionValues[d]) fail(`Falta el valor de «${n}».`);
      if (!n && optionValues[d])
        fail(`Hay un valor en la opción ${d + 1} pero falta su nombre.`);
      if (n.length > 40 || optionValues[d]!.length > 60)
        fail(`La opción ${d + 1} es demasiado larga.`);
    });
    if (
      (optionNames[1] && !optionNames[0]) ||
      (optionNames[2] && !optionNames[1])
    ) {
      fail("Completá las opciones en orden (primero la 1).");
    }

    const category = cell(row, "category");
    if (category.length > 80) fail("La categoría supera 80 caracteres.");
    const subcategory = cell(row, "subcategory");
    if (subcategory.length > 80) fail("La subcategoría supera 80 caracteres.");
    if (subcategory && !category)
      fail("Indicá la categoría a la que pertenece la subcategoría.");
    const brand = cell(row, "brand");
    if (brand.length > 80) fail("La marca supera 80 caracteres.");
    const description = cell(row, "description");
    if (description.length > 10_000)
      fail("La descripción supera 10.000 caracteres.");

    if (errors.length > before || !name) return;

    const names = optionNames.map(
      (n) => n || null,
    ) as ImportProduct["option_names"];
    let product = products.get(slug);
    if (!product) {
      product = {
        slug,
        name,
        category: category || null,
        subcategory: subcategory || null,
        brand: brand || null,
        description: description || null,
        option_names: names,
        is_active: isActive === "invalid" ? null : isActive,
        is_featured: isFeatured === "invalid" ? null : isFeatured,
        variants: [],
        firstLine: line,
      };
      products.set(slug, product);
    } else {
      // Product-level cells may repeat on every row, but must not disagree.
      const same = (a: string | null, b: string) =>
        !b || a === null || fold(a) === fold(b);
      if (fold(product.name) !== fold(name))
        fail(`Misma url que la línea ${product.firstLine} pero otro nombre.`);
      if (
        names.join("|").toLowerCase() !==
        product.option_names.join("|").toLowerCase()
      ) {
        fail(
          `Las opciones no coinciden con la línea ${product.firstLine} del mismo producto.`,
        );
      }
      if (!same(product.category, category))
        fail(
          `Otra categoría que la línea ${product.firstLine} del mismo producto.`,
        );
      if (!same(product.subcategory, subcategory))
        fail(
          `Otra subcategoría que la línea ${product.firstLine} del mismo producto.`,
        );
      if (!same(product.brand, brand))
        fail(
          `Otra marca que la línea ${product.firstLine} del mismo producto.`,
        );
      product.category ??= category || null;
      product.subcategory ??= subcategory || null;
      product.brand ??= brand || null;
      product.description ??= description || null;
      if (isActive !== "invalid") product.is_active ??= isActive;
      if (isFeatured !== "invalid") product.is_featured ??= isFeatured;
      if (errors.length > before) return;
    }

    const options = names.map((n, d) =>
      n ? optionValues[d]! : null,
    ) as ImportVariant["options"];
    const combo = options.map((o) => (o ?? "").toLowerCase()).join("|");
    if (
      product.variants.some(
        (v) =>
          v.options.map((o) => (o ?? "").toLowerCase()).join("|") === combo,
      )
    ) {
      fail(
        names[0]
          ? "Otra fila del mismo producto ya tiene esas opciones."
          : `El producto no tiene opciones, así que solo puede tener una fila (ya está la línea ${product.firstLine}).`,
      );
      return;
    }
    product.variants.push({
      sku,
      options,
      price_ars_cents: price!,
      sale_price_ars_cents: sale,
      stock,
    });
  });

  return {
    products: [...products.values()].map(withoutLine),
    errors,
    warnings,
    rowCount: body.length,
  };
}
