import "server-only";
import type {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "@/features/orders/status";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/*
 * Every read filters by the signed-in user explicitly. RLS alone is not
 * enough here: admins may read every customer's rows (for the panel), so an
 * unfiltered "my profile" query would return someone else's data for them.
 */

export async function getMyProfile(userId: string) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("profiles")
    .select("first_name, last_name, phone")
    .eq("id", userId)
    .maybeSingle();
  return {
    firstName: data?.first_name ?? "",
    lastName: data?.last_name ?? "",
    phone: data?.phone ?? "",
  };
}

export type MyOrder = {
  id: string;
  number: string;
  createdAt: string;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  paymentMethod: PaymentMethod;
  totalCents: number;
  units: number;
};

export async function listMyOrders(userId: string): Promise<MyOrder[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, created_at, order_status, payment_status, payment_method, total_ars_cents, items:order_items ( quantity )",
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(50);
  if (error) throw new Error(`my orders failed: ${error.message}`);
  return data.map((o) => ({
    id: o.id,
    number: o.order_number,
    createdAt: o.created_at,
    status: o.order_status as OrderStatus,
    paymentStatus: o.payment_status as PaymentStatus,
    paymentMethod: o.payment_method as PaymentMethod,
    totalCents: Number(o.total_ars_cents),
    units: o.items.reduce((s, i) => s + i.quantity, 0),
  }));
}

export type MyAddress = {
  id: string;
  label: string;
  recipientName: string;
  phone: string;
  street: string;
  streetNumber: string;
  floorApartment: string;
  city: string;
  province: string;
  postalCode: string;
  notes: string;
  isDefault: boolean;
};

export async function listMyAddresses(userId: string): Promise<MyAddress[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("addresses")
    .select("*")
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("created_at");
  if (error) throw new Error(`my addresses failed: ${error.message}`);
  return data.map((a) => ({
    id: a.id,
    label: a.label ?? "",
    recipientName: a.recipient_name,
    phone: a.phone,
    street: a.street,
    streetNumber: a.street_number,
    floorApartment: a.floor_apartment ?? "",
    city: a.city,
    province: a.province,
    postalCode: a.postal_code,
    notes: a.notes ?? "",
    isDefault: a.is_default,
  }));
}
