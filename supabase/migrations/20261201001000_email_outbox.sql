-- =============================================================================
-- MOVILMAR · Transactional email outbox
-- =============================================================================
-- Order changes happen in many places (checkout, webhooks, admin actions,
-- and pg_cron expiring reservations inside the database). To never miss an
-- email, a trigger on order_status_history queues one row per notification
-- in the SAME transaction as the change. The app sends pending rows
-- (right after its own actions, and from the reconcile job), marks them sent,
-- and retries failures a few times.
--
-- The "order received" email is NOT queued here: it carries the guest's
-- private order link, and the raw token is never stored in the database.
--
-- Only the server (secret key) touches this table: RLS on, no policies.
-- =============================================================================

create table public.email_outbox (
  id          bigint generated always as identity primary key,
  order_id    uuid not null references public.orders (id) on delete cascade,
  kind        text not null check (kind in (
                'store_new_order', 'order_confirmed', 'ready_for_pickup', 'shipped',
                'order_cancelled', 'order_expired', 'payment_refunded')),
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  attempts    integer not null default 0,
  last_error  text,
  unique (order_id, kind)
);

create index email_outbox_pending_idx on public.email_outbox (created_at) where sent_at is null;

alter table public.email_outbox enable row level security;
revoke all on public.email_outbox from anon, authenticated;

create or replace function app_private.queue_order_email()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text;
begin
  v_kind := case
    when new.field = 'order_status' and new.from_value is null then 'store_new_order'
    when new.field = 'order_status' and new.to_value = 'confirmed' then 'order_confirmed'
    when new.field = 'order_status' and new.to_value = 'ready_for_pickup' then 'ready_for_pickup'
    when new.field = 'order_status' and new.to_value = 'shipped' then 'shipped'
    when new.field = 'order_status' and new.to_value = 'cancelled' then 'order_cancelled'
    when new.field = 'order_status' and new.to_value = 'expired' then 'order_expired'
    when new.field = 'payment_status' and new.to_value = 'refunded' then 'payment_refunded'
  end;

  if v_kind is not null then
    insert into public.email_outbox (order_id, kind)
    values (new.order_id, v_kind)
    on conflict (order_id, kind) do nothing;
  end if;
  return null;
end;
$$;

create trigger order_status_history_queue_email
  after insert on public.order_status_history
  for each row execute function app_private.queue_order_email();
