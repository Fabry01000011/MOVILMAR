/**
 * Static store facts used before `store_settings` is wired to the UI.
 * Once the settings table is read by the storefront, these become the
 * seed values and the database is the single source of truth.
 */
export const STORE_INFO = {
  name: "Movilmar",
  address: {
    street: "Álvar Núñez Cabeza de Vaca 162",
    postalCode: "C1163AAD",
    city: "Ciudad Autónoma de Buenos Aires",
  },
  currency: "ARS",
} as const;
