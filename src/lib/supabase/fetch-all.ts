/**
 * Supabase caps every response at the project's "Max rows" (1000 by default)
 * without any error, so a plain select silently drops rows past the cap.
 * This pages through a query until an empty page comes back. It advances by
 * the rows actually received, so it stays correct even if the cap is lowered
 * below `pageSize`.
 *
 * The query must have a deterministic order (end with a unique column, e.g.
 * `.order("id")`), or rows can repeat or go missing between pages.
 */
export async function fetchAllRows<T>(
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  { pageSize = 1000, maxRows = 50_000 } = {},
): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + pageSize - 1);
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return rows;
    rows.push(...data);
    if (rows.length > maxRows) {
      throw new Error(`query returned more than ${maxRows} rows`);
    }
  }
}
