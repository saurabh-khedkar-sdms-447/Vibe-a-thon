import Link from "next/link";
import { Suspense } from "react";
import { DemoCredentials } from "@/components/DemoCredentials";
import { LoginForm } from "@/components/LoginForm";
import { safeReturnPath } from "@/lib/auth";
import { DEMO_ACCOUNTS } from "@/lib/auth-seed";
import { RESTAURANT_CONFIG } from "@/lib/config";

async function LoginBody({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const params = await searchParams;
  const nextPath = safeReturnPath(params.next);
  return <LoginForm nextPath={nextPath} />;
}

export default function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
      <aside className="flex flex-col justify-between bg-[#241e1a] px-6 py-8 text-[#f6f1ea] sm:px-10 lg:min-h-dvh lg:px-12 lg:py-12">
        <div>
          <Link href="/" className="font-display text-2xl tracking-tight text-[#f6f1ea]">
            {RESTAURANT_CONFIG.name}
          </Link>
          <p className="mt-8 max-w-sm font-display text-3xl leading-tight tracking-tight sm:text-4xl lg:mt-16">
            The floor, kept for the people who run it.
          </p>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#f6f1ea]/75">
            Hosts seat the room. Managers also change the menu and issue refunds.
          </p>
        </div>
        <p className="mt-10 text-xs tracking-wide text-[#f6f1ea]/60">
          {RESTAURANT_CONFIG.address}, {RESTAURANT_CONFIG.city}
        </p>
      </aside>
      <div className="flex items-start justify-center px-5 py-10 sm:px-8 lg:items-center lg:py-16">
        <div className="flex w-full max-w-md flex-col gap-8">
          <div>
            <p className="text-xs font-medium uppercase tracking-[0.18em] text-muted">Staff</p>
            <h1 className="font-display mt-2 text-3xl tracking-tight sm:text-4xl">Sign in</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted">Use your staff username and password.</p>
          </div>
          <Suspense fallback={<div role="status" aria-label="Loading sign in" className="h-52 animate-pulse rounded-md bg-line/50" />}>
            <LoginBody searchParams={searchParams} />
          </Suspense>
          <DemoCredentials accounts={DEMO_ACCOUNTS} />
          <p className="text-sm text-muted">
            <Link href="/" className="font-medium text-ink underline decoration-line-strong underline-offset-4">
              Back to the restaurant
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
