"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { formatArs } from "@/lib/money";
import {
  confirmManualPayment,
  markRefunded,
  resolveReview,
  saveAdminNotes,
  updateOrderStatus,
  type OrderActionResult,
} from "../actions";
import {
  availableOrderActions,
  canConfirmManualPayment,
  ORDER_ACTION_LABEL,
  type DeliveryMethod,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
} from "../status";

type OrderFacts = {
  id: string;
  number: string;
  totalCents: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  deliveryMethod: DeliveryMethod;
  requiresReview: boolean;
};

type Pending = {
  key: string;
  title: string;
  explain: string;
  noteRequired?: boolean;
  destructive?: boolean;
  run: (note: string) => Promise<OrderActionResult>;
};

export function OrderActions({ order }: { order: OrderFacts }) {
  const router = useRouter();
  const noteId = useId();
  const [confirming, setConfirming] = useState<Pending | null>(null);
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<{
    kind: "ok" | "error";
    text: string;
  } | null>(null);
  const [pending, startTransition] = useTransition();

  const options: Pending[] = [];

  if (order.requiresReview) {
    options.push({
      key: "review",
      title: "Marcar revisión resuelta",
      explain:
        "Contá qué revisaste y qué se hizo (queda en las notas del pedido).",
      noteRequired: true,
      run: (n) => resolveReview({ orderId: order.id, note: n }),
    });
  }

  if (canConfirmManualPayment(order)) {
    const what =
      order.paymentMethod === "bank_transfer"
        ? "la transferencia"
        : "el pago en efectivo";
    options.push({
      key: "pay",
      title:
        order.paymentMethod === "bank_transfer"
          ? "Confirmar transferencia recibida"
          : "Registrar pago en efectivo",
      explain: `Confirmá que recibiste ${what} por ${formatArs(order.totalCents)}. El pedido pasa a confirmado y las unidades reservadas se descuentan del stock.`,
      run: (n) => confirmManualPayment({ orderId: order.id, note: n }),
    });
  }

  for (const to of availableOrderActions(order)) {
    const isCancel = to === "cancelled";
    options.push({
      key: to,
      title: ORDER_ACTION_LABEL[to] ?? to,
      explain: isCancel
        ? order.paymentStatus === "approved"
          ? "Las unidades vuelven al stock. El pago NO se devuelve solo: reembolsalo en Mercado Pago o por transferencia y después registralo acá."
          : "Las unidades reservadas vuelven al stock."
        : to === "confirmed"
          ? "Se confirma sin pago: el cliente paga en efectivo al retirar."
          : "Se registra en el historial del pedido.",
      destructive: isCancel,
      run: (n) => updateOrderStatus({ orderId: order.id, status: to, note: n }),
    });
  }

  if (order.paymentStatus === "approved") {
    options.push({
      key: "refund",
      title: "Registrar reembolso",
      explain:
        "Esto solo lo deja registrado: el dinero se devuelve desde Mercado Pago o por transferencia. Anotá cómo y cuándo se devolvió.",
      noteRequired: true,
      destructive: true,
      run: (n) => markRefunded({ orderId: order.id, note: n }),
    });
  }

  function start(option: Pending) {
    setConfirming(option);
    setNote("");
    setMessage(null);
  }

  function confirm() {
    if (!confirming) return;
    if (confirming.noteRequired && !note.trim()) {
      setMessage({ kind: "error", text: "Escribí una nota para continuar." });
      return;
    }
    const action = confirming;
    startTransition(async () => {
      const result = await action.run(note.trim());
      if (result.ok) {
        setConfirming(null);
        setMessage({ kind: "ok", text: "Listo." });
        router.refresh();
      } else {
        setMessage({ kind: "error", text: result.message });
      }
    });
  }

  return (
    <div className="grid gap-3">
      {options.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No hay acciones pendientes para este pedido.
        </p>
      ) : (
        <div className="grid gap-2">
          {options.map((o) => (
            <Button
              key={o.key}
              type="button"
              variant={
                o.destructive
                  ? "outline"
                  : o.key === options[0]?.key
                    ? "default"
                    : "outline"
              }
              className={
                o.destructive
                  ? "text-destructive justify-start"
                  : "justify-start"
              }
              aria-expanded={confirming?.key === o.key}
              disabled={pending}
              onClick={() => start(o)}
            >
              {o.title}
            </Button>
          ))}
        </div>
      )}

      {confirming ? (
        <div
          className="bg-background grid gap-3 rounded-lg border p-3"
          role="group"
          aria-label={confirming.title}
        >
          <p className="text-sm font-semibold">{confirming.title}</p>
          <p className="text-muted-foreground text-sm">{confirming.explain}</p>
          <div className="grid gap-1.5">
            <Label htmlFor={noteId}>
              Nota {confirming.noteRequired ? "" : "(opcional)"}
            </Label>
            <textarea
              id={noteId}
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 rounded-md border px-3 py-2 text-base outline-none focus-visible:ring-[3px] sm:text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant={confirming.destructive ? "destructive" : "default"}
              onClick={confirm}
              disabled={pending}
            >
              {pending ? (
                <Loader2 className="animate-spin" aria-hidden="true" />
              ) : null}
              Confirmar
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setConfirming(null)}
              disabled={pending}
            >
              Volver
            </Button>
          </div>
        </div>
      ) : null}

      {message ? (
        <p
          role={message.kind === "error" ? "alert" : "status"}
          className={
            message.kind === "error"
              ? "text-destructive text-sm"
              : "text-success text-sm"
          }
        >
          {message.text}
        </p>
      ) : null}
    </div>
  );
}

export function AdminNotesForm({
  orderId,
  initial,
}: {
  orderId: string;
  initial: string | null;
}) {
  const id = useId();
  const router = useRouter();
  const [notes, setNotes] = useState(initial ?? "");
  const [status, setStatus] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dirty = notes !== (initial ?? "");

  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        startTransition(async () => {
          const result = await saveAdminNotes({ orderId, notes });
          setStatus(result.ok ? "Notas guardadas." : result.message);
          if (result.ok) router.refresh();
        });
      }}
    >
      <Label htmlFor={id}>Notas internas (el cliente no las ve)</Label>
      <textarea
        id={id}
        rows={4}
        maxLength={2000}
        value={notes}
        onChange={(e) => {
          setNotes(e.target.value);
          setStatus(null);
        }}
        className="border-input bg-background focus-visible:border-ring focus-visible:ring-ring/50 rounded-md border px-3 py-2 text-base outline-none focus-visible:ring-[3px] sm:text-sm"
      />
      <div className="flex items-center gap-3">
        <Button type="submit" variant="outline" disabled={!dirty || pending}>
          Guardar notas
        </Button>
        <p role="status" className="text-muted-foreground text-sm">
          {status}
        </p>
      </div>
    </form>
  );
}
