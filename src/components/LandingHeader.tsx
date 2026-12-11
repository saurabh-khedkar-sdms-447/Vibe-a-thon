"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { RESTAURANT_CONFIG } from "@/lib/config";

const LINKS = [
  { href: "/#menu", label: "Menu" },
  { href: "/#hours", label: "Hours" },
  { href: "/booking", label: "Find booking" },
] as const;

export function LandingHeader() {
  const [open, setOpen] = useState(false);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/95">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" className="font-display text-xl tracking-tight text-ink">
          {RESTAURANT_CONFIG.name}
        </Link>
        <nav aria-label="Primary" className="hidden items-center gap-7 lg:flex">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="text-sm text-ink/80 transition-colors duration-150 hover:text-ink">
              {link.label}
            </Link>
          ))}
          <Link href="/login" className="text-sm text-muted transition-colors duration-150 hover:text-ink">
            Staff
          </Link>
          <Link
            href="/reserve"
            className="inline-flex min-h-10 items-center justify-center rounded-md bg-accent px-4 text-sm font-medium text-white shadow-sm transition-colors duration-150 ease-standard hover:bg-accent-hover"
          >
            Reserve a table
          </Link>
        </nav>
        <div className="flex items-center gap-2 lg:hidden">
          <Link
            href="/reserve"
            className="inline-flex min-h-10 items-center justify-center rounded-md bg-accent px-3 text-sm font-medium text-white shadow-sm hover:bg-accent-hover"
          >
            Reserve
          </Link>
          <button
            type="button"
            className="inline-flex size-10 items-center justify-center rounded-md border border-line-strong bg-surface text-ink shadow-sm"
            aria-expanded={open}
            aria-controls={menuId}
            aria-label={open ? "Close menu" : "Open menu"}
            onClick={() => setOpen((value) => !value)}
          >
            <span aria-hidden className="flex w-4 flex-col gap-1">
              <span className="h-px w-full bg-ink" />
              <span className="h-px w-full bg-ink" />
              <span className="h-px w-full bg-ink" />
            </span>
          </button>
        </div>
      </div>
      {open ? (
        <nav id={menuId} aria-label="Primary" className="border-t border-line bg-bg px-5 py-4 lg:hidden sm:px-8">
          <ul className="flex flex-col">
            {LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="flex min-h-11 items-center text-base text-ink"
                  onClick={() => setOpen(false)}
                >
                  {link.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/login" className="flex min-h-11 items-center text-base text-ink" onClick={() => setOpen(false)}>
                Staff
              </Link>
            </li>
            <li className="pt-2">
              <Link
                href="/reserve"
                className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-accent px-4 text-sm font-medium text-white"
                onClick={() => setOpen(false)}
              >
                Reserve a table
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
