import { ChevronRight, KeyRound, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { AddressBook } from "@/features/account/components/address-book";
import { ProfileForm } from "@/features/account/components/profile-form";
import {
  getMyProfile,
  listMyAddresses,
  listMyOrders,
} from "@/features/account/queries";
import { signOut } from "@/features/auth/actions";
import { FormMessage } from "@/features/auth/components/form-field";
import { isCurrentUserAdmin, requireUser } from "@/features/auth/session";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/features/orders/components/status-badge";
import { formatArs } from "@/lib/money";

export const metadata: Metadata = {
  title: "Mi cuenta",
  robots: { index: false },
};

const dateFormat = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeZone: "America/Argentina/Buenos_Aires",
});

async function AccountContent({ searchParams }: PageProps<"/mi-cuenta">) {
  const [user, params, isAdmin] = await Promise.all([
    requireUser("/mi-cuenta"),
    searchParams,
    isCurrentUserAdmin(),
  ]);
  const passwordUpdated = params.contrasena === "actualizada";
  const passwordMessage = (
    <FormMessage
      status={passwordUpdated ? "success" : "idle"}
      message={
        passwordUpdated
          ? "Tu contraseña se actualizó correctamente."
          : undefined
      }
    />
  );

  // The admin account manages the store and does not buy: no orders, profile
  // or addresses here (customers' data lives in the panel).
  if (isAdmin) {
    return (
      <div className="grid gap-6">
        {passwordMessage}
        <p className="text-muted-foreground">
          Ingresaste como{" "}
          <span className="text-foreground font-medium">{user.email}</span>, con
          la cuenta de administración de la tienda.
        </p>
        <Button asChild size="lg" className="w-full sm:w-fit">
          <Link href="/admin">
            <ShieldCheck aria-hidden="true" />
            Administrar tienda
          </Link>
        </Button>
        <p className="text-muted-foreground text-sm">
          Los pedidos, clientes y la configuración se gestionan desde el panel.
          Esta cuenta no puede hacer compras: para comprar, cerrá sesión y
          comprá como invitado o con una cuenta de cliente.
        </p>
        <AccountActions />
      </div>
    );
  }

  const [profile, orders, addresses] = await Promise.all([
    getMyProfile(user.id),
    listMyOrders(user.id),
    listMyAddresses(user.id),
  ]);
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();

  return (
    <div className="grid gap-6">
      {passwordMessage}
      <p className="text-muted-foreground">
        Hola{profile.firstName ? `, ${profile.firstName}` : ""}. Ingresaste como{" "}
        <span className="text-foreground font-medium">{user.email}</span>.
      </p>

      <Card title="Mis pedidos">
        {orders.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Todavía no hiciste pedidos con esta cuenta. Si compraste como
            invitado con este mismo correo, aparecen acá cuando lo confirmes.{" "}
            <Link
              href="/catalogo"
              className="text-primary font-medium hover:underline"
            >
              Ver catálogo
            </Link>
          </p>
        ) : (
          <ul className="grid divide-y">
            {orders.map((o) => (
              <li key={o.id}>
                <Link
                  href={`/pedido/${o.id}`}
                  className="hover:bg-accent/50 -mx-2 flex items-center gap-3 rounded-lg px-2 py-3"
                >
                  <div className="grid min-w-0 flex-1 gap-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-mono font-semibold">
                        {o.number}
                      </span>
                      <OrderStatusBadge status={o.status} />
                      <PaymentStatusBadge status={o.paymentStatus} />
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {dateFormat.format(new Date(o.createdAt))} · {o.units}{" "}
                      {o.units === 1 ? "unidad" : "unidades"}
                    </p>
                  </div>
                  <span className="font-semibold tabular-nums">
                    {formatArs(o.totalCents)}
                  </span>
                  <ChevronRight
                    className="text-muted-foreground size-4"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Mis datos">
        <ProfileForm initial={profile} email={user.email ?? ""} />
      </Card>

      <Card title="Direcciones de envío">
        <AddressBook
          addresses={addresses}
          defaults={{ recipientName: fullName, phone: profile.phone }}
        />
      </Card>

      <AccountActions />
    </div>
  );
}

function AccountActions() {
  return (
    <Card title="Cuenta">
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <Link href="/recuperar-contrasena">
            <KeyRound aria-hidden="true" /> Cambiar contraseña
          </Link>
        </Button>
        <form action={signOut}>
          <Button type="submit" variant="outline">
            Cerrar sesión
          </Button>
        </form>
      </div>
    </Card>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className="bg-card grid gap-4 rounded-xl border p-4 sm:p-6"
    >
      <h2 className="text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

export default function AccountPage(props: PageProps<"/mi-cuenta">) {
  return (
    <section className="mx-auto grid w-full max-w-3xl gap-6 px-4 py-12">
      <h1 className="text-3xl font-bold">Mi cuenta</h1>
      <Suspense fallback={<p className="text-muted-foreground">Cargando…</p>}>
        <AccountContent {...props} />
      </Suspense>
    </section>
  );
}
