import { cn } from "@/lib/utils";
import {
  ORDER_STATUS_UI,
  PAYMENT_STATUS_UI,
  TONE_CLASS,
  type OrderStatus,
  type PaymentStatus,
} from "../status";

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const ui = ORDER_STATUS_UI[status];
  return <Badge className={TONE_CLASS[ui.tone]}>{ui.label}</Badge>;
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const ui = PAYMENT_STATUS_UI[status];
  return <Badge className={TONE_CLASS[ui.tone]}>{ui.label}</Badge>;
}

function Badge({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        className,
      )}
    >
      {children}
    </span>
  );
}
