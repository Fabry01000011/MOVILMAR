"use client";

import {
  ArrowDown,
  ArrowUp,
  ChevronRight,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { deleteCategory, moveCategory, saveCategory } from "./category-actions";
import { categoryInputSchema, type CategoryInput } from "./category-schema";
import { fieldErrors, slugify } from "./product-schema";
import type { AdminCategory } from "./queries";

export function CategoryManager({
  categories,
}: {
  categories: AdminCategory[];
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const parents = categories.filter((c) => c.parentId === null);
  const siblingsOf = (c: AdminCategory) =>
    categories.filter((s) => s.parentId === c.parentId);

  function run(action: () => Promise<{ ok: boolean; message?: string }>) {
    setMessage(null);
    startTransition(async () => {
      const result = await action();
      if (!result.ok)
        setMessage(result.message ?? "No se pudo completar la acción.");
      router.refresh();
    });
  }

  function remove(c: AdminCategory) {
    const hasChildren = categories.some((s) => s.parentId === c.id);
    if (hasChildren) {
      setMessage(
        `«${c.name}» tiene subcategorías: borralas o movelas primero.`,
      );
      return;
    }
    const warning =
      c.productCount > 0
        ? `Sus ${c.productCount} productos quedan «Sin categoría» (no se borran).`
        : "No tiene productos.";
    if (!window.confirm(`¿Borrar la categoría «${c.name}»? ${warning}`)) return;
    run(() => deleteCategory(c.id));
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => setEditing("new")} disabled={editing === "new"}>
          <Plus aria-hidden="true" /> Nueva categoría
        </Button>
        {pending ? (
          <Loader2
            className="text-muted-foreground size-4 animate-spin"
            aria-label="Guardando"
          />
        ) : null}
        <p
          role="status"
          aria-live="polite"
          className="text-destructive text-sm"
        >
          {message}
        </p>
      </div>

      {editing === "new" ? (
        <CategoryForm
          parents={parents}
          onDone={() => {
            setEditing(null);
            router.refresh();
          }}
          onCancel={() => setEditing(null)}
        />
      ) : null}

      {categories.length === 0 ? (
        <p className="text-muted-foreground rounded-xl border border-dashed p-8 text-center">
          Todavía no hay categorías.
        </p>
      ) : (
        <ul className="bg-card grid divide-y rounded-xl border">
          {categories.map((c) => {
            const siblings = siblingsOf(c);
            const index = siblings.findIndex((s) => s.id === c.id);
            return (
              <li
                key={c.id}
                className={cn("grid gap-3 p-3", c.parentId && "pl-6 sm:pl-10")}
              >
                <div className="flex items-center gap-2">
                  {c.parentId ? (
                    <ChevronRight
                      className="text-muted-foreground size-4 shrink-0"
                      aria-hidden="true"
                    />
                  ) : null}
                  <div className="grid min-w-0 flex-1 gap-0.5">
                    <p
                      className={cn(
                        "truncate font-medium",
                        !c.parentId && "font-semibold",
                      )}
                    >
                      {c.name}
                      {c.isActive ? null : (
                        <span className="bg-muted text-muted-foreground ml-2 rounded px-1.5 py-0.5 text-xs font-medium">
                          Oculta
                        </span>
                      )}
                    </p>
                    <p className="text-muted-foreground truncate text-xs">
                      {c.productCount}{" "}
                      {c.productCount === 1 ? "producto" : "productos"} ·
                      /categoria/{c.slug}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Subir ${c.name}`}
                      disabled={pending || index === 0}
                      onClick={() => run(() => moveCategory(c.id, "up"))}
                    >
                      <ArrowUp aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Bajar ${c.name}`}
                      disabled={pending || index === siblings.length - 1}
                      onClick={() => run(() => moveCategory(c.id, "down"))}
                    >
                      <ArrowDown aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Editar ${c.name}`}
                      aria-expanded={editing === c.id}
                      onClick={() => setEditing(editing === c.id ? null : c.id)}
                    >
                      <Pencil aria-hidden="true" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive"
                      aria-label={`Borrar ${c.name}`}
                      disabled={pending}
                      onClick={() => remove(c)}
                    >
                      <Trash2 aria-hidden="true" />
                    </Button>
                  </div>
                </div>
                {editing === c.id ? (
                  <CategoryForm
                    category={c}
                    parents={parents.filter((p) => p.id !== c.id)}
                    lockParent={categories.some((s) => s.parentId === c.id)}
                    onDone={() => {
                      setEditing(null);
                      router.refresh();
                    }}
                    onCancel={() => setEditing(null)}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function CategoryForm({
  category,
  parents,
  lockParent = false,
  onDone,
  onCancel,
}: {
  category?: AdminCategory;
  parents: AdminCategory[];
  lockParent?: boolean;
  onDone: () => void;
  onCancel: () => void;
}) {
  const formId = useId();
  const [values, setValues] = useState<CategoryInput>({
    id: category?.id,
    name: category?.name ?? "",
    slug: category?.slug ?? "",
    parentId: category?.parentId ?? "",
    description: category?.description ?? "",
    isActive: category?.isActive ?? true,
  });
  const [slugTouched, setSlugTouched] = useState(Boolean(category));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const field = (name: string) => ({
    id: `${formId}-${name}`,
    "aria-invalid": errors[name] ? (true as const) : undefined,
    "aria-describedby": errors[name] ? `${formId}-${name}-error` : undefined,
  });
  const error = (name: string) =>
    errors[name] ? (
      <p id={`${formId}-${name}-error`} className="text-destructive text-sm">
        {errors[name]}
      </p>
    ) : null;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const local = categoryInputSchema.safeParse(values);
    if (!local.success) {
      setErrors(fieldErrors(local.error));
      return;
    }
    setErrors({});
    setStatus(null);
    startTransition(async () => {
      const result = await saveCategory(values);
      if (result.ok) onDone();
      else {
        setErrors(result.fieldErrors ?? {});
        setStatus(result.message);
      }
    });
  }

  return (
    <form
      onSubmit={submit}
      noValidate
      className="bg-background grid gap-4 rounded-lg border p-4"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${formId}-name`}>Nombre</Label>
          <Input
            {...field("name")}
            value={values.name}
            maxLength={80}
            onChange={(e) =>
              setValues((v) => ({
                ...v,
                name: e.target.value,
                slug: slugTouched ? v.slug : slugify(e.target.value),
              }))
            }
          />
          {error("name")}
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${formId}-slug`}>Dirección web</Label>
          <Input
            {...field("slug")}
            value={values.slug}
            maxLength={120}
            onChange={(e) => {
              setSlugTouched(true);
              setValues((v) => ({ ...v, slug: e.target.value.toLowerCase() }));
            }}
          />
          {error("slug")}
        </div>
        <div className="grid content-start gap-1.5">
          <Label htmlFor={`${formId}-parentId`}>Dentro de</Label>
          <select
            {...field("parentId")}
            value={values.parentId}
            disabled={lockParent}
            onChange={(e) =>
              setValues((v) => ({ ...v, parentId: e.target.value }))
            }
            className="border-input bg-background h-10 rounded-md border px-3 text-base disabled:opacity-60 sm:text-sm"
          >
            <option value="">Ninguna (categoría principal)</option>
            {parents.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          {lockParent ? (
            <p className="text-muted-foreground text-xs">
              Tiene subcategorías, así que queda como principal.
            </p>
          ) : null}
          {error("parentId")}
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 self-end">
          <input
            type="checkbox"
            checked={values.isActive}
            onChange={(e) =>
              setValues((v) => ({ ...v, isActive: e.target.checked }))
            }
            className="accent-primary size-5"
          />
          <span className="text-sm font-medium">Visible en la tienda</span>
        </label>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor={`${formId}-description`}>Descripción (opcional)</Label>
        <textarea
          {...field("description")}
          rows={2}
          maxLength={500}
          value={values.description}
          onChange={(e) =>
            setValues((v) => ({ ...v, description: e.target.value }))
          }
          className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 rounded-md border px-3 py-2 text-base outline-none focus-visible:ring-[3px] sm:text-sm"
        />
        {error("description")}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? (
            <Loader2 className="animate-spin" aria-hidden="true" />
          ) : null}
          {category ? "Guardar" : "Crear categoría"}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          <X aria-hidden="true" /> Cancelar
        </Button>
        <p
          role="status"
          aria-live="polite"
          className="text-destructive text-sm"
        >
          {status}
        </p>
      </div>
    </form>
  );
}
