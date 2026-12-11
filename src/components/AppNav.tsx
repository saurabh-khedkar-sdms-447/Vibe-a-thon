"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/reserve", label: "Reserve", long: "Reserve" },
  { href: "/booking", label: "Booking", long: "My booking" },
  { href: "/host", label: "Host", long: "Host" },
] as const;

export function AppNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Main" className="flex rounded-md border border-line bg-surface-muted p-0.5">
      {LINKS.map((link) => {
        const active = pathname === link.href;
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-sm px-3 py-1.5 text-sm font-medium transition-colors duration-150 ease-standard ${
              active ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"
            }`}
          >
            <span className="sm:hidden">{link.label}</span>
            <span className="hidden sm:inline">{link.long}</span>
          </Link>
        );
      })}
    </nav>
  );
}
