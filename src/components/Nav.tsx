"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import NavAuth from "@/components/NavAuth";
import { useLiveQuotes } from "@/hooks/useLiveQuotes";
import { useSessionEmail } from "@/hooks/useSessionEmail";
import { fmtPrice } from "@/lib/format";

const LINKS: { href: string; label: string }[] = [
  { href: "/", label: "Översikt" },
  { href: "/#bolag", label: "Bolag" },
  { href: "/#teser", label: "Teser" },
  { href: "/#fraga", label: "Fråga" },
  { href: "/#pris", label: "Pris" },
];

const TABS: { href: string; label: string }[] = [
  { href: "/dashboard", label: "Analys & AI" },
  { href: "/dashboard/bolag", label: "Bolag" },
];

/* Sidor som kräver inloggning på servern: /dashboard/* och /[ticker]. Där är
   besökaren alltid inloggad, så rätt meny kan ritas redan i första HTML-svaret
   utan att vänta på sessionen. */
const PUBLIC_PATHS = new Set(["/", "/login", "/signup", "/_not-found"]);

function requiresLogin(pathname: string): boolean {
  if (PUBLIC_PATHS.has(pathname)) return false;
  return pathname.startsWith("/dashboard") || /^\/[^/]+$/.test(pathname);
}

export default function Nav() {
  const pathname = usePathname();
  const email = useSessionEmail();

  return requiresLogin(pathname) || email ? (
    <WorkspaceNav pathname={pathname} email={email} />
  ) : (
    <PublicNav email={email} />
  );
}

function Logo({ href, label }: { href: string; label: string }) {
  return (
    <Link href={href} aria-label={label} className="group mr-2 flex shrink-0 items-center gap-[11px]">
      <span className="h-[15px] w-[15px] rotate-45 bg-verm shadow-[0_0_18px_rgba(255,79,46,.45)] transition-transform duration-[600ms] ease-silk group-hover:rotate-[225deg]" />
      <span className="font-serif text-[23px] font-extrabold tracking-[.01em]">Thesis</span>
    </Link>
  );
}

const TAB = "relative whitespace-nowrap py-1.5 font-mono text-[11px] uppercase tracking-[.14em] max-[640px]:tracking-[.08em]";
const TAB_ACTIVE =
  "text-ivory after:absolute after:-bottom-[3px] after:left-1/2 after:h-1 after:w-1 after:-translate-x-1/2 after:rounded-full after:bg-verm after:content-['']";

/* Höjden (68 px, 116 px i två rader under 900 px) måste stämma med sidornas
   övre padding. */
function WorkspaceNav({ pathname, email }: { pathname: string; email: string | null | undefined }) {
  return (
    <nav
      aria-label="Arbetsyta"
      className="fixed inset-x-0 top-0 z-50 border-b border-hair bg-[rgba(13,11,8,.86)] backdrop-blur-[16px]"
    >
      <div className="mx-auto flex h-[68px] max-w-wrap items-center gap-x-9 px-12 max-[1100px]:px-8 max-[900px]:h-[116px] max-[900px]:flex-wrap max-[900px]:content-start max-[640px]:px-5">
        <div className="flex h-[68px] items-center">
          <Logo href="/dashboard" label="Thesis — till arbetsytan" />
        </div>

        <div className="flex shrink-0 items-center gap-7 max-[900px]:order-last max-[900px]:h-12 max-[900px]:w-full max-[900px]:gap-5 max-[640px]:gap-4 max-[900px]:overflow-x-auto max-[900px]:border-t max-[900px]:border-hair">
          {TABS.map((tab) => {
            const active = pathname === tab.href;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className={`${TAB} transition-colors duration-300 hover:text-ivory ${active ? TAB_ACTIVE : "text-ivory-2"}`}
              >
                {tab.label}
              </Link>
            );
          })}
          <span aria-disabled="true" className={`${TAB} flex cursor-not-allowed items-center gap-2 text-mute`}>
            Marknad
            <span className="rounded-full border border-hair px-2 py-0.5 text-[9.5px] tracking-[.06em]">
              OMXS30 · snart
            </span>
          </span>
        </div>

        <div className="ml-auto flex h-[68px] min-w-0 flex-1 items-center justify-end">
          <NavAuth email={email} workspace />
        </div>
      </div>
    </nav>
  );
}

function PublicNav({ email }: { email: string | null | undefined }) {
  const [scrolled, setScrolled] = useState(false);
  /* OMXS30 hämtas av klienten via /api/quotes — pollar direkt vid mount. */
  const { quotes } = useLiveQuotes(["OMXS30"]);
  const omx = quotes.OMXS30;

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav
      className={`fixed inset-x-0 top-0 z-50 border-b transition-[background,border-color,backdrop-filter] duration-[450ms] ease-silk ${
        scrolled
          ? "border-hair bg-[rgba(13,11,8,.78)] backdrop-blur-[16px]"
          : "border-transparent"
      }`}
    >
      <div className="mx-auto flex h-[68px] max-w-wrap items-center gap-10 px-12 max-[1100px]:px-8 max-[640px]:px-5">
        <Logo href="/" label="Thesis — start" />

        <div className="flex flex-1 gap-8 max-[1100px]:hidden">
          {LINKS.map((l, i) => (
            <Link
              key={l.href}
              href={l.href}
              className={`relative py-1.5 font-mono text-[11px] uppercase tracking-[.18em] transition-colors duration-300 hover:text-ivory ${
                i === 0
                  ? "text-ivory after:absolute after:-bottom-[3px] after:left-1/2 after:h-1 after:w-1 after:-translate-x-1/2 after:rounded-full after:bg-verm after:content-['']"
                  : "text-ivory-2"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </div>

        <div className="ml-auto flex items-center gap-[18px]">
          <span className="flex items-center gap-2 font-mono text-[11px] tracking-[.14em] text-ivory-2 max-[640px]:hidden">
            <span className="h-1.5 w-1.5 animate-pulse2 rounded-full bg-verm motion-reduce:animate-none" />
            LIVE
          </span>
          {/* Visas bara med riktig kurs — inga påhittade siffror. */}
          {omx && (
            <span className="font-mono text-[11px] tracking-[.1em] text-mute max-[640px]:hidden">
              OMXS30&nbsp;&nbsp;<span className="tabular-nums">{fmtPrice(omx.price)}</span>
            </span>
          )}
          <NavAuth email={email} workspace={false} />
        </div>
      </div>
    </nav>
  );
}
