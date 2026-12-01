import type { CSSProperties } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { SIGN_OUT_FAILED } from '@/lib/signOutDevice';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Ticket, LogOut, Shield, ShieldCheck, User, CreditCard, Home, MapPin, Mail, Phone, Heart, Building2, ChevronDown, Store, KeyRound } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { KenworthyLogo, KenworthyMark } from '@/components/brand/KenworthyLogo';
import { MobileNav } from '@/components/MobileNav';
import { NewsletterSignup } from '@/components/NewsletterSignup';
import { useHiringEnabled } from '@/hooks/useHiringEnabled';
import { isCentenary } from '@/lib/centenary';
import { cn } from '@/lib/utils';
import { COLOR_LAB_ENABLED, MEMBER_ACCOUNTS_ENABLED } from '@/lib/flags';
import { GREEN_CTA } from '@/lib/greenCta';
import { useColorLab } from '@/components/colorlab/ColorLabProvider';

const navLinkClass =
  'font-display uppercase text-sm tracking-[0.25em] text-accent hover:text-primary transition-colors';

const infoLinks: Array<[string, string]> = [
  ['History', '/history'],
  ['About Us', '/about'],
  ['Silent Film Festival', '/silent-film-festival'],
  ['Concessions', '/concessions'],
  ['Press', '/press'],
  ['Hiring', '/hiring'],
  ['Accessibility', '/accessibility'],
];

const supportLinks: Array<[string, string]> = [
  ['Sponsors', '/sponsors'],
  ['Donate', '/donate'],
  ['Volunteer', '/volunteer'],
];

/** Routes rendered without the site chrome. See the note at the early return. */
const BARE_PATHS = new Set(['/pos/display']);

export function Layout({ children }: { children: React.ReactNode }) {
  const { user, isAdmin, isStaff, isHost, isHostOnly, isSuperadmin, signOut } = useAuth();
  const colorLab = useColorLab();
  const navigate = useNavigate();
  const location = useLocation();
  // Hiring is admin-toggled; when it is off the page redirects away, so the
  // menu entry has to go with it rather than advertise a bounce.
  const { enabled: hiringEnabled } = useHiringEnabled();
  const visibleInfoLinks = infoLinks.filter(
    ([, to]) => to !== '/hiring' || hiringEnabled,
  );
  const authHref = (() => {
    const path = location.pathname + location.search;
    if (path === '/' || path.startsWith('/auth')) return '/auth';
    return `/auth?redirect=${encodeURIComponent(path)}`;
  })();

  // What the "Me" menu holds. With member accounts off, a logged-in user is
  // staff by definition — My Tickets and Profile are pages nobody with a role
  // has a reason to open, and the tickets they might want belong to a patron
  // who reaches them by emailed link instead. So the menu carries the signed-in
  // person's own destinations. Flip the flag and the patron entries return.
  const accountLinks: Array<[string, string, typeof Ticket]> = [];
  if (MEMBER_ACCOUNTS_ENABLED) {
    accountLinks.push(['My Tickets', '/my-tickets', Ticket]);
    accountLinks.push(['Film Passes', '/my-passes', CreditCard]);
    accountLinks.push(['DVD Rentals', '/dvds', Ticket]);
    accountLinks.push(['Profile', '/profile', User]);
  } else {
    // Staff first: for most of the people with a role it is the only one of
    // these they open on a shift. Both entries matter between `sm` and `lg`,
    // where this menu is showing and the header buttons below are not.
    //
    // Dashboard is admin-only, matching the route. It read `isAdmin || isStaff`
    // while /admin admitted anyone with a role — offering it to staff now would
    // be a link that bounces them home.
    if (isStaff) accountLinks.push(['Staff', '/staff', Store]);
    if (isAdmin) accountLinks.push(['Dashboard', '/admin', Shield]);
    if (isSuperadmin) accountLinks.push(['Superadmin', '/superadmin', ShieldCheck]);
    if (isHost && !isAdmin) accountLinks.push(['Host Dashboard', '/host', Home]);
    // Where an account sets up its authenticator app (BRIEF-admin-mfa). Staff
    // only: a host-only account signs in by emailed code and is never asked
    // for a second step (isHostOnly), so the page only confused hosts.
    if (isStaff) accountLinks.push(['Sign-in security', '/account/security', KeyRound]);
  }

  const handleSignOut = async () => {
    try {
      await signOut();
    } catch (err) {
      // The session is still stored on this device (signOut clears it locally
      // even when the server is unreachable, and throws only when it could
      // not). Moving to /auth now would look signed out while the next person
      // at this screen inherits the account, so stay put and say so.
      console.error('Sign out error:', err);
      toast.error(SIGN_OUT_FAILED);
      return;
    }
    // Use direct location change for cross-browser reliability (Firefox races navigate + reload)
    window.location.href = '/auth';
  };

  // The box office's patron-facing display is handed to the public outside the
  // glass: no header, footer or menus — nothing that leads off the page.
  if (BARE_PATHS.has(location.pathname)) return <>{children}</>;

  return (
    <div
      className="min-h-screen bg-background flex flex-col"
      /* The header is `sticky top-0`, so anything else that pins near the top
         of the viewport has to know how tall it is or it scrolls underneath.
         Published here rather than on the <header> itself because custom
         properties inherit down, and the panes that need it live in <main>,
         which is the header's sibling — not its child. Consumed by
         `.sticky-below-header` in index.css.

         Both terms matter: the bar is the inner row's fixed height (taller for
         the centenary lockup) plus the notch padding the header carries. */
      style={{
        '--header-height': `calc(env(safe-area-inset-top, 0px) + ${isCentenary() ? '84px' : '68px'})`,
      } as CSSProperties}
    >
      {/* WCAG 2.4.1. The header is eight to fourteen tab stops — logo,
          Calendar, Rentals, two dropdowns, Donate, Tickets, Film Pass, and
          more once someone is signed in — and it repeats on every route. Off
          screen until focused, then it lands above the sticky header. */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[60] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:font-display focus:uppercase focus:tracking-wide focus:text-primary-foreground focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:ring-offset-background"
      >
        Skip to content
      </a>
      <header className="sticky top-0 z-50 glass border-b border-accent/20 pt-[env(safe-area-inset-top)]">
        {/* The bar grows for the centenary lockup, which is a taller piece of
            artwork — see KenworthyLogo. Written as two whole class strings
            because Tailwind cannot see a class name that is built at runtime.

            Below `sm` this is a three-zone grid — hamburger, mark, CTA — so
            the mark sits at the true centre of the bar rather than at the
            centre of whatever is left between the two. `1fr auto 1fr` is what
            makes that true: the side columns take equal shares of the leftover
            width whatever they hold, so the middle column's centre is the row's
            centre even though the hamburger (54px) and the Tickets button
            (~90px) are nothing like the same size. `grid-cols-3` would only
            agree while both sides fit inside a third, and a signed-in staff
            member's right-hand zone is empty down here — with equal thirds that
            alone would push the mark off centre.

            `sm` and not `md`, because `sm` is already where this row changes
            shape, and because it is where the crowding actually stops: the
            lockup renders 150x50 at 360px against artwork that is 3.78:1, and
            206x54 — its true ratio — at 640. Centring past `sm` also puts the
            two CTAs (~250px) against a 54px hamburger, which leaves the mark
            mathematically centred and optically jammed into the buttons.

            `sm:flex` restores the previous row verbatim, so every width from
            640 up is untouched and reverting the experiment is these two
            lines. */}
        <div
          className={cn(
            'container grid grid-cols-[1fr_auto_1fr] items-center gap-2',
            'sm:flex sm:justify-between sm:gap-4',
            isCentenary() ? 'h-[84px]' : 'h-[68px]',
          )}
        >
          {/* The gap steps with the viewport like the container padding does.
              A flat gap-8 spent ~180px of a 768px row on whitespace and pushed
              the Support menu 51px on top of the Tickets button — the links are
              inline, so they overflow this box rather than compressing it.

              Full gap-8 now waits for `2xl`, not `lg`. At `lg` the whole link
              set arrives at once and four gaps at gap-8 cost 144px of a 1022px
              row — whitespace the lockup was paying for out of its own width.
              gap-4 hands 72px of that back, and with Donate delayed to `xl`
              (see the note on that button) the lockup renders at its full
              262px everywhere from 1100 up, against 24% of that at 1024
              before. 1024 itself lands at 82%, which makes crossing `lg` a
              225px→216px step instead of the 225px→64px cliff it was. */}
          {/* `contents` below `sm` dissolves this box so the hamburger and the
              brand link become grid items of the row above — which is what lets
              the three-zone layout exist without a second copy of the header
              for phones. The desktop links inside are `hidden` until `lg`, and
              `display: none` keeps them out of the grid entirely. */}
          <div className="contents sm:flex sm:items-center sm:gap-6 md:gap-5 lg:gap-4 2xl:gap-8 min-w-0">
            {/* Full menu below `lg`, where the desktop links below are still
                hidden — and they really are hidden until `lg` now.

                They used to appear at `md`, which put the hamburger and the
                whole link set in the bar at the same time between `md` and
                `lg`. That row wanted about 190px more than it had, and the
                logo is the flex item that yields: it collapsed to 0px at 768
                and rendered 59x15 at 844, which is a phone in landscape. The
                drawer already covers these destinations, so below `lg` it is
                the only navigation and the bar carries the brand and the two
                CTAs. */}
            <MobileNav />
            {/* Two pieces of artwork, one link, swapped by breakpoint rather
                than by JS so the right one is in the first paint.

                Neither carries an accessible name of its own. The link's
                `aria-label` is the accessible name either way, so an `alt`
                here would only be text a screen reader never reaches — and
                below `sm` there is no `img` at all: the mark is a span painted
                through a mask, which is what lets it be the palette's own
                near-white rather than whatever inverting the artwork happens
                to produce. See KenworthyMark. Nothing to load eagerly either;
                the mask is an inlined data URI, so there is no request.

                The lockup stays `eager` — it is the only identification the
                page has above the fold at `sm` and up.

                The mark has no centenary variant (the "Celebrating 100 Years"
                line exists only in the lockup), but the bar it sits in is
                taller when the centenary lockup is current, so its height
                tracks the bar's to keep the same optical weight in both. */}
            <Link
              to="/"
              className="flex items-center group justify-self-center"
              aria-label="Kenworthy — home"
            >
              <KenworthyMark
                treatment="white"
                className={cn(
                  'sm:hidden transition-opacity group-hover:opacity-80',
                  isCentenary() ? 'h-11' : 'h-9',
                )}
              />
              <KenworthyLogo
                size="header"
                className="hidden sm:block transition-opacity group-hover:opacity-80"
                loading="eager"
              />
            </Link>
            <Link to="/calendar" className={`hidden lg:inline ${navLinkClass}`}>
              Calendar
            </Link>
            <Link to="/rentals" className={`hidden lg:inline ${navLinkClass}`}>
              Theatre Rentals
            </Link>
            <DropdownMenu>
              <DropdownMenuTrigger className={`hidden lg:inline-flex items-center gap-1 ${navLinkClass}`}>
                Info <ChevronDown className="h-3.5 w-3.5 opacity-70" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-56 bg-background">
                {visibleInfoLinks.map(([label, to]) => (
                  <DropdownMenuItem key={to} asChild>
                    <Link to={to}>{label}</Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger className={`hidden lg:inline-flex items-center gap-1 ${navLinkClass}`}>
                Support <ChevronDown className="h-3.5 w-3.5 opacity-70" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-48 bg-background">
                {supportLinks.map(([label, to]) => (
                  <DropdownMenuItem key={to} asChild>
                    <Link to={to}>{label}</Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            {/* Staff only — the catalogue is behind an isStaff gate, so showing
                the link to a patron would advertise a page that redirects them
                straight home. See the note at the top of pages/Dvds.tsx. */}
            {(isStaff || isAdmin) && (
              <Link to="/dvds" className={`hidden lg:inline ${navLinkClass}`}>
                DVDs
              </Link>
            )}
          </div>

          {/* `justify-end` matters only below `sm`, where this nav is a 1fr grid
              cell wider than its buttons; at `sm` and up it is a flex item
              sized by its content and the rule does nothing. */}
          <nav className="flex items-center justify-end gap-1.5" aria-label="Primary">
            {/* Signed out only. Nobody with a role is going to donate from
                behind the counter, and the header runs out of room at `lg`
                exactly where the Staff and Admin buttons need to sit — so the
                ask that is aimed at patrons yields to the tools that are not.
                Donate is still in the Support menu and the mobile drawer.

                `xl`, not `lg`, and that is the whole fix for a logo that was
                rendering 64px wide at 1024. At `lg` the entire desktop link set
                switches on at once *and* this button joins the CTAs, taking the
                nav from 247px to 381px: the row then wanted ~1180px inside a
                1022px container. Flexbox has to take that ~158px from
                somewhere, and the text links cannot give it — their min-content
                width is the longest word, which is why Theatre Rentals wrapped
                to two lines instead of compressing. The lockup is the only item
                that can absorb it, and it absorbed nearly all of it: 262px of
                artwork drawn at 64px, a quarter size.

                This is the third time this row has been one button too full.
                The links already moved from `md` to `lg` for the same reason,
                which fixed the symptom one breakpoint over without buying
                enough width. Delaying Donate is the smallest thing that gives
                the width back at the width where it is actually missing, and it
                costs a patron nothing: at 1024 the ask is still in the Support
                menu and the drawer, and it returns at 1280 where there is room
                for it. */}
            {!user && (
              <Button
                variant="outline"
                size="sm"
                asChild
                className="hidden xl:inline-flex h-10 border-primary/60 text-primary hover:bg-primary hover:text-primary-foreground"
              >
                <Link to="/donate">
                  <Heart className="h-4 w-4 mr-1" /> Donate
                </Link>
              </Button>
            )}
            {user ? (
              <>
                {/* Role shortcuts live in the mobile drawer below `lg`.

                    Two links where there were four. Staff is the counter —
                    POS, scanner, Print QRs — and it shows for admins too,
                    because an admin runs the counter as often as anyone.
                    Admin is management, and admin-only in the nav and on
                    the route alike — a staff-only account has no way into
                    /admin at all now, by design. */}
                {isStaff && (
                  <Button variant="ghost" size="sm" asChild className="hidden lg:inline-flex h-10">
                    <Link to="/staff">
                      <Store className="h-4 w-4 mr-1" /> Staff
                    </Link>
                  </Button>
                )}
                {isAdmin && (
                  <Button variant="ghost" size="sm" asChild className="hidden lg:inline-flex h-10">
                    <Link to="/admin">
                      <Shield className="h-4 w-4 mr-1" /> Admin
                    </Link>
                  </Button>
                )}
                {isSuperadmin && (
                  <Button variant="ghost" size="sm" asChild className="hidden lg:inline-flex h-10 text-primary">
                    <Link to="/superadmin">
                      <ShieldCheck className="h-4 w-4 mr-1" /> Superadmin
                    </Link>
                  </Button>
                )}
                {isHost && !isAdmin && (
                  <Button variant="ghost" size="sm" asChild className="hidden lg:inline-flex h-10">
                    <Link to="/host">
                      <Home className="h-4 w-4 mr-1" /> Host
                    </Link>
                  </Button>
                )}
                {/* A host-only account has nothing to choose from: its one
                    page is the Host link beside this. Sign out, plainly. */}
                {isHostOnly ? (
                  <Button variant="outline" size="sm" className="hidden sm:inline-flex h-10" onClick={handleSignOut}>
                    <LogOut className="h-4 w-4 mr-1" /> Sign Out
                  </Button>
                ) : (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="hidden sm:inline-flex h-10">
                      <User className="h-4 w-4 mr-1" /> Me <ChevronDown className="h-3.5 w-3.5 ml-1 opacity-70" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48 bg-background">
                    {accountLinks.map(([label, to, Icon]) => (
                      <DropdownMenuItem key={to} asChild>
                        <Link to={to}><Icon className="h-4 w-4 mr-2" /> {label}</Link>
                      </DropdownMenuItem>
                    ))}
                    {accountLinks.length > 0 && <DropdownMenuSeparator />}
                    <DropdownMenuItem onSelect={handleSignOut}>
                      <LogOut className="h-4 w-4 mr-2" /> Sign Out
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                )}
              </>
            ) : (
              <>
                {/* Signing in is a staff act now, not a step in buying a
                    ticket. The prominent header CTA would only send patrons to
                    a door that never opens for them, so it moves to a quiet
                    footer link — see below. */}
                {MEMBER_ACCOUNTS_ENABLED && (
                  <Button variant="ghost" size="sm" asChild className="hidden sm:inline-flex h-10">
                    <Link to={authHref}>Sign In</Link>
                  </Button>
                )}
                {/* The one green thing in the header. Donate sits beside it as
                    a purple outline; green is what separates "buy a ticket"
                    from every other call on the page. See lib/greenCta.ts. */}
                {/* One CTA on a phone, two from `sm`.

                    Both buttons at full padding cost ~207px of a 360px screen's
                    324px of container, and the logo is the flex item that
                    yields: it was rendering 28px wide by 7px tall — a smudge,
                    not a wordmark, and not a tappable link home either. Film
                    Pass is the one that goes, because Tickets is the primary
                    ask and the drawer already carries Film Pass as a full-width
                    button of its own (see MobileNav's footer), so nothing is
                    lost below `sm` — it moves rather than disappears.

                    Tickets keeps a tighter `px-3` on a phone for the same
                    reason; `sm:px-5` restores it once there is room. */}
                <Button size="sm" asChild className={cn('h-10 px-3 sm:px-5', GREEN_CTA)}>
                  <Link to="/calendar">Tickets</Link>
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  asChild
                  className="hidden sm:inline-flex h-10 px-4 sm:px-5"
                >
                  <Link to="/film-passes">Film Pass</Link>
                </Button>
              </>
            )}
          </nav>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>

      <footer className="mt-auto border-t border-accent/20 bg-card/40">
        <div className="container py-10 grid gap-8 md:grid-cols-4 text-sm">
          <div>
            <KenworthyLogo size="footer" className="mb-3" />
            <p className="font-serif italic text-muted-foreground">
              A century of stories, shared on a single screen.
            </p>
          </div>
          <div className="space-y-2 text-muted-foreground">
            <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-accent" /> 508 S Main St, Moscow, ID 83843</p>
            <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-accent" /> 208-882-4127</p>
            <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-accent" /> events@kenworthy.org</p>
          </div>
          <NewsletterSignup />
          <div className="md:text-right text-muted-foreground">
            {/* No top margin: this used to sit under two centenary lines that
                are gone, and the leftover mt-3 pushed it out of line with the
                other three footer columns. */}
            <p className="text-sm">© {new Date().getFullYear()} Kenworthy</p>
            <p className="mt-2 text-sm">
              <Link to="/privacy" className="hover:text-primary transition-colors">
                Privacy Policy
              </Link>
              <span aria-hidden className="mx-1.5 text-muted-foreground">·</span>
              <Link to="/terms" className="hover:text-primary transition-colors">
                Terms of Use
              </Link>
              <span aria-hidden className="mx-1.5 text-muted-foreground">·</span>
              {/* A plain <a>, not a <Link> — /sms is a static file in public/,
                  not a route in this app, and the router would swallow it into
                  the SPA shell. That page exists precisely because the shell is
                  invisible to anything that does not run JavaScript, so sending
                  it through the router would defeat it. */}
              <a href="/sms" className="hover:text-primary transition-colors">
                Text Message Terms
              </a>
            </p>
            {/* Reachable, unadvertised. Staff know it is here; a patron who
                finds it has nothing to gain by it. Dropped from sitemap.xml
                for the same reason. */}
            {!MEMBER_ACCOUNTS_ENABLED && !user && (
              <p className="mt-2 text-sm">
                <Link to={authHref} className="text-muted-foreground hover:text-primary transition-colors">
                  Staff login
                </Link>
              </p>
            )}
            {/* The Color Lab's entry point for someone already signed in.
                "Staff login" is the only route to the Lab for a logged-out
                viewer — they reach it by clicking the logo on the sign-in card —
                and that link is hidden from anyone with a session, which would
                otherwise leave staff with no way in at all. Same footer slot,
                same quietness; temporary, and gated on VITE_COLOR_LAB. */}
            {COLOR_LAB_ENABLED && user && !colorLab.enabled && (
              <p className="mt-2 text-sm">
                <button
                  type="button"
                  onClick={colorLab.open}
                  className="text-muted-foreground hover:text-primary transition-colors"
                >
                  Color Lab
                </button>
              </p>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
