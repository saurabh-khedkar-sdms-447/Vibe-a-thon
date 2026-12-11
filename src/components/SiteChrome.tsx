"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { RESTAURANT_CONFIG } from "@/lib/config";
import { AppNav } from "./AppNav";
import { LandingHeader } from "./LandingHeader";

export function SiteChrome({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const landing = pathname === "/";
  const login = pathname === "/login";

  return (
    <div className="flex min-h-full flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:shadow-md"
      >
        Skip to content
      </a>
      {landing ? (
        <LandingHeader />
      ) : login ? null : (
        <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur supports-[backdrop-filter]:bg-surface/75">
          <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
            <div className="flex min-w-0 items-baseline gap-3">
              <Link href="/" className="text-base font-semibold tracking-tight">
                {RESTAURANT_CONFIG.name}
              </Link>
              <span className="hidden truncate text-xs text-muted md:inline">
                Open {RESTAURANT_CONFIG.openTime}–{RESTAURANT_CONFIG.closeTime} · Last seating{" "}
                {RESTAURANT_CONFIG.lastSeatingTime}
              </span>
            </div>
            <Suspense fallback={<div className="h-9 w-40" />}>
              <AppNav />
            </Suspense>
          </div>
        </header>
      )}
      <main
        id="main"
        className={
          landing || login
            ? "flex w-full flex-1 flex-col"
            : "mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 pb-16 pt-6 sm:px-6 sm:pt-10"
        }
      >
        {children}
      </main>
    </div>
  );
}
