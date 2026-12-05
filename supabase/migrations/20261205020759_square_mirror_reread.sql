-- square-mirror's paid_at rule changed (_shared/square_mirror.ts paidAt; see
-- FINDINGS-square-sales-mirror.md §2): the first backfill dated a deposit
-- invoice by its deposit, left out completed orders whose offline card was
-- declined later and 100%-discounted online orders, and counted failed
-- Afterpay / Cash App Pay payments. paid_at is computed when an order is
-- written, so every order is read again from the start. A re-read order with
-- the same version is simply rewritten (square_mirror_apply); nothing else
-- reads these tables yet.
UPDATE public.square_mirror_state SET orders_since = '2022-01-01T00:00:00Z' WHERE id;
