#!/usr/bin/env bash
# Real concurrency tests: many sessions hitting the same stock at once.
# Run by scripts/test-db.sh with PGHOST/PGPORT/PGUSER/PGDATABASE exported.
# Data is committed (other sessions must see it) in a throwaway database.
set -uo pipefail

PSQL=(psql -v ON_ERROR_STOP=1 -q -X -t -A)
export PGOPTIONS="-c client_min_messages=warning"
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT
fail=0
check() { # check <description> <actual> <expected>
  if [ "$2" == "$3" ]; then echo "  ok   $1"; else echo "  FAIL $1 (got '$2', expected '$3')"; fail=1; fi
}
q() { "${PSQL[@]}" -c "$1"; }

customer='{"first_name":"Carga","last_name":"Concurrente","email":"carga@movilmar.test","phone":"1144445555"}'

# Each order needs a distinct 64-hex token hash.
buy() { # buy <tag> <items-json> [payment]
  "${PSQL[@]}" -c "set role service_role;
    select order_id from public.checkout_create_order(
      null, md5('$1') || md5('$1-2'), '$customer'::jsonb, '$2'::jsonb,
      '${3:-cash_on_pickup}', 'pickup');"
}

# --- Fixtures --------------------------------------------------------------
q "insert into public.products (id, name, slug, is_active)
   select ('cc00000' || n || '-0000-0000-0000-000000000000')::uuid, 'Carga ' || n, 'carga-' || n, true
   from generate_series(1, 5) n;
   select set_config('app.stock_change', 'on', false);
   insert into public.product_variants (id, product_id, sku, price_ars_cents, stock_on_hand) values
     ('cc100000-0000-0000-0000-000000000001', 'cc000001-0000-0000-0000-000000000000', 'CC-LAST', 1000, 3),
     ('cc100000-0000-0000-0000-000000000002', 'cc000002-0000-0000-0000-000000000000', 'CC-A', 1000, 1000),
     ('cc100000-0000-0000-0000-000000000003', 'cc000003-0000-0000-0000-000000000000', 'CC-B', 1000, 1000),
     ('cc100000-0000-0000-0000-000000000004', 'cc000004-0000-0000-0000-000000000000', 'CC-MP', 2500, 5),
     ('cc100000-0000-0000-0000-000000000005', 'cc000005-0000-0000-0000-000000000000', 'CC-EXP', 2500, 5);
   update public.store_settings set mercadopago_enabled = true;" >/dev/null

echo "concurrency: 10 buyers race for the last 3 units"
for i in $(seq 1 10); do
  buy "last-$i" '[{"variant_id":"cc100000-0000-0000-0000-000000000001","quantity":1}]' \
    >"$OUT/last-$i.out" 2>"$OUT/last-$i.err" &
done
wait
won=$(grep -l . "$OUT"/last-*.out | wc -l | tr -d ' ')
lost=$(grep -l "insufficient stock" "$OUT"/last-*.err | wc -l | tr -d ' ')
check "exactly 3 orders succeed" "$won" "3"
check "the other 7 are refused for stock" "$lost" "7"
check "reserved never exceeds stock" "$(q "select stock_reserved from public.product_variants where sku = 'CC-LAST'")" "3"

echo "concurrency: crossed orders (A+B vs B+A) never deadlock"
for i in $(seq 1 20); do
  buy "ab-$i" '[{"variant_id":"cc100000-0000-0000-0000-000000000002","quantity":1},{"variant_id":"cc100000-0000-0000-0000-000000000003","quantity":1}]' \
    >/dev/null 2>"$OUT/ab-$i.err" &
  buy "ba-$i" '[{"variant_id":"cc100000-0000-0000-0000-000000000003","quantity":1},{"variant_id":"cc100000-0000-0000-0000-000000000002","quantity":1}]' \
    >/dev/null 2>"$OUT/ba-$i.err" &
done
wait
check "no deadlocks or errors" "$(cat "$OUT"/ab-*.err "$OUT"/ba-*.err | wc -c | tr -d ' ')" "0"
check "40 orders reserved A" "$(q "select stock_reserved from public.product_variants where sku = 'CC-A'")" "40"
check "40 orders reserved B" "$(q "select stock_reserved from public.product_variants where sku = 'CC-B'")" "40"

echo "concurrency: the same approved payment arrives 5 times at once"
mp_order=$(buy "mp-1" '[{"variant_id":"cc100000-0000-0000-0000-000000000004","quantity":2}]' mercadopago)
for i in $(seq 1 5); do
  "${PSQL[@]}" -c "set role service_role;
    select public.payments_apply_mercadopago('$mp_order', 'cc-mp-1', 'approved', 'accredited', 5000, '{}');" \
    >/dev/null 2>"$OUT/mp-$i.err" &
done
wait
check "no errors" "$(cat "$OUT"/mp-*.err | wc -c | tr -d ' ')" "0"
check "stock decremented once (5 - 2)" "$(q "select stock_on_hand || '/' || stock_reserved from public.product_variants where sku = 'CC-MP'")" "3/0"
check "one payment row" "$(q "select count(*) from public.payments where external_id = 'cc-mp-1'")" "1"
check "one sale movement" "$(q "select count(*) from public.inventory_movements m join public.product_variants v on v.id = m.variant_id where v.sku = 'CC-MP' and m.movement_type = 'online_sale'")" "1"
check "order confirmed" "$(q "select order_status from public.orders where id = '$mp_order'")" "confirmed"

echo "concurrency: approval races the reservation expiry"
for i in $(seq 1 5); do
  exp_order=$(buy "exp-$i" '[{"variant_id":"cc100000-0000-0000-0000-000000000005","quantity":1}]' mercadopago)
  q "select set_config('app.order_change', 'on', false);
     update public.orders set reservation_expires_at = now() - interval '1 minute' where id = '$exp_order';
     update public.stock_reservations set expires_at = now() - interval '1 minute' where order_id = '$exp_order';" >/dev/null
  "${PSQL[@]}" -c "set role service_role; select public.expire_stale_reservations();" >/dev/null 2>"$OUT/exp-a-$i.err" &
  "${PSQL[@]}" -c "set role service_role;
    select public.payments_apply_mercadopago('$exp_order', 'cc-exp-$i', 'approved', 'accredited', 2500, '{}');" \
    >/dev/null 2>"$OUT/exp-b-$i.err" &
  wait
done
check "no errors" "$(cat "$OUT"/exp-*.err | wc -c | tr -d ' ')" "0"
check "every paid order ends confirmed" "$(q "select count(*) from public.orders o join public.order_items i on i.order_id = o.id join public.product_variants v on v.id = i.variant_id where v.sku = 'CC-EXP' and o.order_status = 'confirmed'")" "5"
check "each sold exactly once (5 - 5), nothing left reserved" "$(q "select stock_on_hand || '/' || stock_reserved from public.product_variants where sku = 'CC-EXP'")" "0/0"

if [ "$fail" -eq 0 ]; then echo "checkout.concurrency.sh: all checks passed"; fi
exit "$fail"
