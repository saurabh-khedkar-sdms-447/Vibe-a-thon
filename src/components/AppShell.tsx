import { Suspense } from "react";
import { SiteChrome } from "./SiteChrome";

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-full flex-col">
          <div className="h-14 border-b border-line bg-surface" />
          <main id="main" className="flex w-full flex-1 flex-col">
            {children}
          </main>
        </div>
      }
    >
      <SiteChrome>{children}</SiteChrome>
    </Suspense>
  );
}
