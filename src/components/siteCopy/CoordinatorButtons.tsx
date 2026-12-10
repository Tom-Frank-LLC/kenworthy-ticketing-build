import { Mail, Phone } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Copy, useCopy } from '@/components/siteCopy/Copy';
import { VOLUNTEERING_COPY, telHref } from '@/content/copy/volunteering';

/**
 * The volunteer coordinator's email and phone buttons, on Volunteer and
 * Hiring. The address and number are shared site copy, so the buttons' links
 * follow whatever an admin writes; the phone link is worked out from the
 * number as written (telHref).
 */
export function CoordinatorButtons() {
  const email = useCopy('coordinator.email', VOLUNTEERING_COPY).trim();
  const phone = useCopy('coordinator.phone', VOLUNTEERING_COPY);
  return (
    <>
      <Button asChild size="lg">
        <a href={`mailto:${email}`}>
          <Mail className="h-4 w-4 mr-2" /> <Copy k="coordinator.email" from={VOLUNTEERING_COPY} />
        </a>
      </Button>
      <Button asChild size="lg" variant="outline">
        <a href={`tel:${telHref(phone)}`}>
          <Phone className="h-4 w-4 mr-2" /> <Copy k="coordinator.phone" from={VOLUNTEERING_COPY} />
        </a>
      </Button>
    </>
  );
}
