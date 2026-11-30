#!/bin/sh
# Pricing RPC tests against a throwaway postgres:15. From the repo root:
#   sh supabase/tests/pricing_rpc/run.sh
set -e
cd "$(dirname "$0")/../../.."
T=supabase/tests
docker rm -f pgrpc >/dev/null 2>&1 || true
docker run --rm -d --name pgrpc -e POSTGRES_PASSWORD=pw postgres:15 >/dev/null
until docker exec pgrpc pg_isready -U postgres >/dev/null 2>&1; do sleep 1; done
sleep 2
docker exec pgrpc psql -U postgres -q -c "CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role;"
run() { docker exec -i pgrpc psql -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
run < $T/order_tax/stub.sql
run < $T/pricing_rpc/stub_schema.sql
run < $T/pricing_rpc/stub_extra.sql
run < supabase/migrations/20260819040000_film_pass_redemption_untaxed.sql
run < $T/order_tax/trigger.sql
run < supabase/migrations/20260921200433_order_level_tax.sql
run < supabase/migrations/20260921203017_ticket_discounts.sql
run < supabase/migrations/20260921234146_ticket_discounts_eligible_tiers.sql
run < supabase/migrations/20260922001849_pricing_rpc.sql
run < supabase/migrations/20260922161316_pricing_rpc_untiered_fix.sql
run < supabase/migrations/20260922162659_drop_order_totals_tripwire.sql
run < supabase/migrations/20260922170258_comps_through_pricing.sql
run < supabase/migrations/20260922203433_movies_external_ticketing.sql
# Baseline the old pricing function on production's shapes, then apply the
# tier-required rule (audit H2); §9 of the test compares the two.
run < $T/pricing_rpc/tier_required_before.sql
run < supabase/migrations/20261006225325_price_ticket_order_requires_tier.sql
# The public may not read a coded rule (audit L19), then promo codes. §9 below
# then compares every production shape priced without a code against the old
# function: promo codes must change none of them.
run < supabase/migrations/20261006225937_ticket_discount_codes_hidden.sql
run < supabase/migrations/20261120190412_promo_codes.sql
run < supabase/migrations/20261120231805_promo_code_limit_grants.sql
# Payment-link tickets keep Square's price (BRIEF-rental-will-call). Applied
# before the tests, so every check below runs against the trigger as it now is.
run < supabase/migrations/20261130213405_square_link_tickets.sql
docker cp supabase/functions/_shared/pricing_vectors.json pgrpc:/tmp/pricing_vectors.json
{ echo "\\set doc \`cat /tmp/pricing_vectors.json\`"; cat $T/pricing_rpc/pricing_rpc_test.sql; } | run
run < $T/pricing_rpc/promo_codes_test.sql
sh $T/pricing_rpc/promo_race.sh
run < $T/pricing_rpc/square_link_test.sql
[ -n "$KEEP" ] || docker rm -f pgrpc >/dev/null
