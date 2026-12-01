-- Check a ticket holder in from the ticket holders list, by name.
--
-- check_in_ticket() finds a ticket by its QR code. A ticket sold through a
-- Square payment link (square-link-sync, BRIEF-rental-will-call) has no QR code:
-- the import sets none, the column has no default, and the buyer only ever had
-- Square's receipt. So at the door those people could be found on the list but
-- never marked as in. These two functions do the same claim by ticket id, from
-- the list, for staff.
--
-- Staff only (has_role 'staff' also admits admin and superadmin, and refuses a
-- session that still owes its second step). check_in_ticket() also admits the
-- host of the showing; this deliberately does not. Hosts sign in by emailed code
-- at aal1 and are read-only by design; letting them check people in is a
-- separate decision (BRIEF-host-door-check-in).
--
-- The claim is the scanner's: `scanned_at IS NULL` in the UPDATE makes two
-- people tapping the same name at once safe, and the loser is told it was
-- already checked in. Undo exists because a tap on a list can land on the wrong
-- row in a way a scan cannot.

CREATE OR REPLACE FUNCTION public.check_in_ticket_by_id(p_ticket_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_status  text;
  v_scanned timestamptz;
  v_claimed timestamptz;
BEGIN
  -- Authorise before revealing anything, including whether the ticket exists.
  IF NOT public.has_role(auth.uid(), 'staff'::app_role) THEN
    RETURN jsonb_build_object('verdict', 'forbidden', 'scanned_at', NULL);
  END IF;

  SELECT t.status, t.scanned_at INTO v_status, v_scanned
    FROM public.tickets t WHERE t.id = p_ticket_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('verdict', 'not_found', 'scanned_at', NULL);
  END IF;

  -- A refunded, pending or failed ticket admits nobody.
  IF v_status <> 'confirmed' THEN
    RETURN jsonb_build_object('verdict', 'not_confirmed', 'scanned_at', v_scanned);
  END IF;

  UPDATE public.tickets
     SET scanned_at = now()
   WHERE id = p_ticket_id
     AND scanned_at IS NULL
  RETURNING scanned_at INTO v_claimed;

  IF v_claimed IS NULL THEN
    SELECT t.scanned_at INTO v_claimed FROM public.tickets t WHERE t.id = p_ticket_id;
    RETURN jsonb_build_object('verdict', 'already_scanned', 'scanned_at', v_claimed);
  END IF;
  RETURN jsonb_build_object('verdict', 'valid', 'scanned_at', v_claimed);
END;
$function$;

COMMENT ON FUNCTION public.check_in_ticket_by_id(uuid) IS
  'Staff check-in from the ticket holders list, by ticket id: for tickets with no QR (Square payment-link sales). Same atomic claim as check_in_ticket. Verdict valid | already_scanned | not_confirmed | not_found | forbidden. Hosts are not admitted (BRIEF-host-door-check-in).';

CREATE OR REPLACE FUNCTION public.undo_ticket_check_in(p_ticket_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_was timestamptz;
BEGIN
  IF NOT public.has_role(auth.uid(), 'staff'::app_role) THEN
    RETURN jsonb_build_object('verdict', 'forbidden');
  END IF;

  UPDATE public.tickets t
     SET scanned_at = NULL
    FROM (SELECT id, scanned_at FROM public.tickets WHERE id = p_ticket_id FOR UPDATE) old
   WHERE t.id = old.id
     AND old.scanned_at IS NOT NULL
  RETURNING old.scanned_at INTO v_was;

  IF v_was IS NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.tickets WHERE id = p_ticket_id) THEN
      RETURN jsonb_build_object('verdict', 'not_found');
    END IF;
    RETURN jsonb_build_object('verdict', 'not_checked_in');
  END IF;
  RETURN jsonb_build_object('verdict', 'undone');
END;
$function$;

COMMENT ON FUNCTION public.undo_ticket_check_in(uuid) IS
  'Staff only: clear a check-in made by mistake (a tap on the wrong name). Verdict undone | not_checked_in | not_found | forbidden. The audit_tickets trigger records the change.';

-- Signed-in staff only; never anon. These consume and restore admissions.
REVOKE ALL ON FUNCTION public.check_in_ticket_by_id(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.undo_ticket_check_in(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_in_ticket_by_id(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.undo_ticket_check_in(uuid) TO authenticated, service_role;
