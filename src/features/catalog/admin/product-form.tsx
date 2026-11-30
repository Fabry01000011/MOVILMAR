"use client";

import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { deleteProduct, saveProduct } from "./product-actions";
import {
  fieldErrors,
  MAX_OPTIONS,
  MAX_VARIANTS,
  productInputSchema,
  slugify,
  type ProductInput,
  type VariantInput,
} from "./product-schema";

export type CategoryChoice = { id: string; label: string };

/** Read-only facts about saved variants, shown next to the editable fields. */
export type VariantStock = { onHand: number; reserved: number };

type Row = VariantInput & { key: string };

type Props = {
  initial: ProductInput;
  categories: CategoryChoice[];
  stockByVariantId?: Record<string, VariantStock>;
};

const OPTION_HINTS = ["Ej.: Color", "Ej.: Capacidad", "Ej.: Modelo"];

let rowSeq = 0;
const newKey = () => `row-${++rowSeq}`;

function stripKey(row: Row): VariantInput {
  const { key, ...variant } = row;
  void key;
  return variant;
}

/** A new row starts with the previous row's prices: colors usually cost the same. */
function emptyVariant(previous?: Row): Row {
  return {
    key: newKey(),
    sku: "",
    options: ["", "", ""],
    price: previous?.price ?? "",
    salePrice: previous?.salePrice ?? "",
    lowStockThreshold: previous?.lowStockThreshold ?? "2",
    initialStock: "",
    isActive: true,
  };
}

export function ProductForm({
  initial,
  categories,
  stockByVariantId = {},
}: Props) {
  const router = useRouter();
  const isNew = !initial.id;
  const [values, setValues] = useState<Omit<ProductInput, "variants">>(initial);
  const [rows, setRows] = useState<Row[]>(() =>
    initial.variants.map((v) => ({ ...v, key: newKey() })),
  );
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<{
    kind: "error" | "ok";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();
  const [deleting, startDelete] = useTransition();

  const optionCount = values.optionNames.filter((n) => n.trim()).length;
  const activeNames = values.optionNames.map((n) => n.trim());
  const canAddVariant =
    rows.length < MAX_VARIANTS && (optionCount > 0 || rows.length === 0);

  const set = <K extends keyof typeof values>(
    key: K,
    value: (typeof values)[K],
  ) => setValues((v) => ({ ...v, [key]: value }));

  const setName = (name: string) =>
    setValues((v) => ({
      ...v,
      name,
      slug: slugTouched ? v.slug : slugify(name),
    }));

  const setOptionName = (index: number, name: string) =>
    setValues((v) => {
      const optionNames = [...v.optionNames] as ProductInput["optionNames"];
      optionNames[index] = name;
      return { ...v, optionNames };
    });

  const updateRow = (key: string, patch: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const setRowOption = (key: string, index: number, value: string) =>
    setRows((rs) =>
      rs.map((r) => {
        if (r.key !== key) return r;
        const options = [...r.options] as Row["options"];
        options[index] = value;
        return { ...r, options };
      }),
    );

  const removeRow = (key: string) =>
    setRows((rs) => rs.filter((r) => r.key !== key));

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const input: ProductInput = {
      ...values,
      variants: rows.map(stripKey),
    };
    const local = productInputSchema.safeParse(input);
    if (!local.success) {
      setErrors(fieldErrors(local.error));
      setStatus({ kind: "error", text: "Revisá los campos marcados." });
      return;
    }
    setErrors({});
    setStatus(null);
    startTransition(async () => {
      const result = await saveProduct(input);
      if (!result.ok) {
        setErrors(result.fieldErrors);
        setStatus({ kind: "error", text: result.message });
        return;
      }
      if (isNew) {
        router.push(`/admin/productos/${result.id}`);
      } else {
        setStatus({ kind: "ok", text: "Cambios guardados." });
        router.refresh();
      }
    });
  }

  function remove() {
    if (!initial.id) return;
    if (
      !window.confirm(
        "¿Borrar este producto y sus fotos? No se puede deshacer.",
      )
    )
      return;
    startDelete(async () => {
      const result = await deleteProduct(initial.id!);
      if (result.ok) {
        router.push("/admin/productos");
      } else {
        setStatus({ kind: "error", text: result.message });
      }
    });
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-6">
      <Section title="Datos del producto">
        <Field label="Nombre" error={errors.name}>
          {(p) => (
            <Input
              {...p}
              value={values.name}
              maxLength={160}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <Field
          label="Dirección web"
          error={errors.slug}
          hint="Se arma sola con el nombre. Cambiarla rompe los enlaces que ya compartiste."
        >
          {(p) => (
            <div className="flex items-center">
              <span className="text-muted-foreground bg-muted flex h-10 items-center rounded-l-md border border-r-0 px-2.5 text-sm">
                /producto/
              </span>
              <Input
                {...p}
                className="rounded-l-none"
                value={values.slug}
                maxLength={120}
                onChange={(e) => {
                  setSlugTouched(true);
                  set("slug", e.target.value.toLowerCase());
                }}
              />
            </div>
          )}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Categoría" error={errors.categoryId}>
            {(p) => (
              <select
                {...p}
                value={values.categoryId}
                onChange={(e) => set("categoryId", e.target.value)}
                className="border-input bg-background h-10 rounded-md border px-3 text-base sm:text-sm"
              >
                <option value="">Sin categoría</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Marca (opcional)" error={errors.brand}>
            {(p) => (
              <Input
                {...p}
                value={values.brand}
                maxLength={80}
                onChange={(e) => set("brand", e.target.value)}
              />
            )}
          </Field>
        </div>
        <Field label="Descripción (opcional)" error={errors.description}>
          {(p) => (
            <textarea
              {...p}
              rows={5}
              maxLength={10_000}
              value={values.description}
              onChange={(e) => set("description", e.target.value)}
              className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 rounded-md border px-3 py-2 text-base outline-none focus-visible:ring-[3px] sm:text-sm"
            />
          )}
        </Field>
      </Section>

      <Section title="Publicación">
        <Check
          checked={values.isActive}
          onChange={(v) => set("isActive", v)}
          label="Publicado"
          hint="Visible en la tienda. Desmarcalo para ocultarlo sin perder nada."
        />
        <Check
          checked={values.isFeatured}
          onChange={(v) => set("isFeatured", v)}
          label="Destacado"
          hint="Aparece en el inicio de la tienda."
        />
      </Section>

      <Section
        title="Opciones"
        description="Si el producto viene en varios colores, capacidades o modelos, nombrá cada opción. Si no, dejalas vacías y cargá una sola variante."
      >
        <div className="grid gap-3 sm:grid-cols-3">
          {Array.from({ length: MAX_OPTIONS }, (_, i) => (
            <Field
              key={i}
              label={`Opción ${i + 1}`}
              error={errors[`optionNames.${i}`]}
            >
              {(p) => (
                <Input
                  {...p}
                  value={values.optionNames[i]}
                  placeholder={OPTION_HINTS[i]}
                  maxLength={40}
                  disabled={i > 0 && !values.optionNames[i - 1]?.trim()}
                  onChange={(e) => setOptionName(i, e.target.value)}
                />
              )}
            </Field>
          ))}
        </div>
      </Section>

      <Section
        title="Variantes"
        description="Cada variante tiene su SKU, su precio y su stock. El stock de las variantes ya guardadas se modifica desde Inventario."
      >
        {errors.variants ? (
          <p className="text-destructive text-sm">{errors.variants}</p>
        ) : null}
        <ol className="grid gap-3">
          {rows.map((row, index) => {
            const at = (field: string) => errors[`variants.${index}.${field}`];
            const stock = row.id ? stockByVariantId[row.id] : undefined;
            return (
              <li
                key={row.key}
                className={cn(
                  "bg-background grid gap-3 rounded-lg border p-3 sm:p-4",
                  !row.isActive && "opacity-70",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold">
                    Variante {index + 1}
                    {row.id ? null : (
                      <span className="text-primary ml-2 text-xs font-medium">
                        Nueva
                      </span>
                    )}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeRow(row.key)}
                    disabled={rows.length === 1}
                    aria-label={`Quitar variante ${index + 1}`}
                  >
                    <Trash2 aria-hidden="true" />
                  </Button>
                </div>

                {optionCount > 0 ? (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {activeNames.map((name, d) =>
                      name ? (
                        <Field key={d} label={name} error={at(`options.${d}`)}>
                          {(p) => (
                            <Input
                              {...p}
                              value={row.options[d]}
                              maxLength={60}
                              onChange={(e) =>
                                setRowOption(row.key, d, e.target.value)
                              }
                            />
                          )}
                        </Field>
                      ) : null,
                    )}
                  </div>
                ) : null}

                <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                  <Field label="SKU" error={at("sku")}>
                    {(p) => (
                      <Input
                        {...p}
                        value={row.sku}
                        maxLength={64}
                        autoCapitalize="characters"
                        className="font-mono uppercase"
                        onChange={(e) =>
                          updateRow(row.key, {
                            sku: e.target.value.toUpperCase(),
                          })
                        }
                      />
                    )}
                  </Field>
                  <Field label="Precio ($)" error={at("price")}>
                    {(p) => (
                      <Input
                        {...p}
                        value={row.price}
                        inputMode="decimal"
                        onChange={(e) =>
                          updateRow(row.key, { price: e.target.value })
                        }
                      />
                    )}
                  </Field>
                  <Field label="Precio oferta ($)" error={at("salePrice")}>
                    {(p) => (
                      <Input
                        {...p}
                        value={row.salePrice}
                        inputMode="decimal"
                        placeholder="Opcional"
                        onChange={(e) =>
                          updateRow(row.key, { salePrice: e.target.value })
                        }
                      />
                    )}
                  </Field>
                  <Field
                    label="Avisar con stock ≤"
                    error={at("lowStockThreshold")}
                  >
                    {(p) => (
                      <Input
                        {...p}
                        value={row.lowStockThreshold}
                        inputMode="numeric"
                        onChange={(e) =>
                          updateRow(row.key, {
                            lowStockThreshold: e.target.value,
                          })
                        }
                      />
                    )}
                  </Field>
                </div>

                <div className="flex flex-wrap items-end justify-between gap-3">
                  {row.id ? (
                    <p className="text-muted-foreground text-sm">
                      Stock:{" "}
                      <span className="text-foreground font-semibold">
                        {stock?.onHand ?? 0}
                      </span>
                      {stock && stock.reserved > 0
                        ? ` (${stock.reserved} reservados)`
                        : null}
                    </p>
                  ) : (
                    <div className="w-36">
                      <Field label="Stock inicial" error={at("initialStock")}>
                        {(p) => (
                          <Input
                            {...p}
                            value={row.initialStock}
                            inputMode="numeric"
                            placeholder="0"
                            onChange={(e) =>
                              updateRow(row.key, {
                                initialStock: e.target.value,
                              })
                            }
                          />
                        )}
                      </Field>
                    </div>
                  )}
                  <Check
                    checked={row.isActive}
                    onChange={(v) => updateRow(row.key, { isActive: v })}
                    label="Activa"
                  />
                </div>
              </li>
            );
          })}
        </ol>
        <div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setRows((rs) => [...rs, emptyVariant(rs.at(-1))])}
            disabled={!canAddVariant}
          >
            <Plus aria-hidden="true" />
            Agregar variante
          </Button>
          {optionCount === 0 && rows.length > 0 ? (
            <p className="text-muted-foreground mt-2 text-xs">
              Para cargar más de una variante, primero nombrá una opción (por
              ejemplo, Color).
            </p>
          ) : null}
        </div>
      </Section>

      <div className="bg-background/95 sticky bottom-0 -mx-4 flex flex-wrap items-center gap-3 border-t px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-xl sm:border">
        <Button type="submit" disabled={pending || deleting}>
          {pending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : (
            <Save aria-hidden="true" />
          )}
          {isNew ? "Crear producto" : "Guardar cambios"}
        </Button>
        <p
          role="status"
          aria-live="polite"
          className={cn(
            "text-sm",
            status?.kind === "error" ? "text-destructive" : "text-success",
          )}
        >
          {status?.text}
        </p>
        {!isNew ? (
          <Button
            type="button"
            variant="ghost"
            className="text-destructive ml-auto"
            onClick={remove}
            disabled={pending || deleting}
          >
            <Trash2 aria-hidden="true" />
            Borrar producto
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="bg-card grid gap-4 rounded-xl border p-4 sm:p-6"
    >
      <div className="grid gap-1">
        <h2 className="text-lg font-bold">{title}</h2>
        {description ? (
          <p className="text-muted-foreground text-sm">{description}</p>
        ) : null}
      </div>
      {children}
    </section>
  );
}

type FieldControlProps = {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
};

function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: (props: FieldControlProps) => ReactNode;
}) {
  const id = useId();
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null]
    .filter(Boolean)
    .join(" ");
  return (
    <div className="grid content-start gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": describedBy || undefined,
      })}
      {hint ? (
        <p id={`${id}-hint`} className="text-muted-foreground text-xs">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Check({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 py-1">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="accent-primary mt-0.5 size-5 shrink-0"
      />
      <span className="grid gap-0.5">
        <span className="text-sm font-medium">{label}</span>
        {hint ? (
          <span className="text-muted-foreground text-xs">{hint}</span>
        ) : null}
      </span>
    </label>
  );
}
