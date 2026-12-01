import {
  BarChart3,
  Boxes,
  FileSpreadsheet,
  FolderTree,
  LayoutDashboard,
  Package,
  Settings,
  ReceiptText,
  Users,
  type LucideIcon,
} from "lucide-react";

export type AdminNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shown but not clickable until the section ships (see docs/ROADMAP.md). */
  soon?: boolean;
};

export const ADMIN_NAV: readonly AdminNavItem[] = [
  { href: "/admin", label: "Inicio", icon: LayoutDashboard },
  { href: "/admin/productos", label: "Productos", icon: Package },
  { href: "/admin/categorias", label: "Categorías", icon: FolderTree },
  { href: "/admin/inventario", label: "Inventario", icon: Boxes },
  { href: "/admin/importar", label: "Importar", icon: FileSpreadsheet },
  { href: "/admin/pedidos", label: "Pedidos", icon: ReceiptText },
  { href: "/admin/clientes", label: "Clientes", icon: Users },
  { href: "/admin/reportes", label: "Reportes", icon: BarChart3 },
  { href: "/admin/configuracion", label: "Configuración", icon: Settings },
];

/** "/admin" matches only itself; sections also match their sub-pages. */
export function isActiveNavItem(pathname: string, href: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}
