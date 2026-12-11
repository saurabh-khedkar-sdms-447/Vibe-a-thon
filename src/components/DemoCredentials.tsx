"use client";

import { useState } from "react";

type Account = { username: string; password: string; role: string };

export function DemoCredentials({ accounts }: { accounts: readonly Account[] }) {
  const [copied, setCopied] = useState("");

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied((current) => (current === label ? "" : current)), 1600);
    } catch {
      setCopied("");
    }
  }

  return (
    <section aria-labelledby="demo-heading" className="rounded-md border border-line bg-surface-muted px-4 py-4">
      <h2 id="demo-heading" className="text-sm font-medium text-ink">
        Demo accounts
      </h2>
      <p className="mt-1 text-xs text-muted">For trying the staff floor. Not for real guests.</p>
      <ul className="mt-3 flex flex-col gap-3">
        {accounts.map((account) => {
          const pair = `${account.username} / ${account.password}`;
          return (
            <li key={account.username} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs capitalize text-muted">{account.role}</p>
                <p className="truncate font-mono text-sm text-ink">
                  {account.username}
                  <span className="text-muted"> / </span>
                  {account.password}
                </p>
              </div>
              <button
                type="button"
                className="inline-flex min-h-9 shrink-0 items-center rounded-md border border-line-strong bg-surface px-2.5 text-xs font-medium text-ink shadow-sm hover:bg-surface-muted"
                onClick={() => void copy(account.username, pair)}
              >
                {copied === account.username ? "Copied" : "Copy"}
              </button>
            </li>
          );
        })}
      </ul>
      <p className="sr-only" aria-live="polite">
        {copied ? "Demo credentials copied" : ""}
      </p>
    </section>
  );
}
