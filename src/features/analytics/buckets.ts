export type DayPoint = { day: string; revenue_cents: number; orders: number };
export type Bucket = {
  key: string;
  label: string;
  revenueCents: number;
  orders: number;
};

const MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

/**
 * Daily points -> chart buckets. Up to ~3 months stays daily; longer ranges
 * group by month so every bar stays wide enough to read and to hover.
 */
export function toBuckets(days: DayPoint[]): Bucket[] {
  if (days.length <= 92) {
    return days.map((d) => {
      const [, m, dd] = d.day.split("-");
      return {
        key: d.day,
        label: `${Number(dd)} ${MONTHS[Number(m) - 1]}`,
        revenueCents: d.revenue_cents,
        orders: d.orders,
      };
    });
  }
  const byMonth = new Map<string, Bucket>();
  for (const d of days) {
    const key = d.day.slice(0, 7);
    const [y, m] = key.split("-");
    const b = byMonth.get(key) ?? {
      key,
      label: `${MONTHS[Number(m) - 1]} ${y!.slice(2)}`,
      revenueCents: 0,
      orders: 0,
    };
    b.revenueCents += d.revenue_cents;
    b.orders += d.orders;
    byMonth.set(key, b);
  }
  return [...byMonth.values()];
}

/** A round axis maximum (1, 2, 2.5, 5 × 10^n) at or above the data maximum. */
export function niceMax(value: number): number {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * power >= value) return step * power;
  }
  return 10 * power;
}
