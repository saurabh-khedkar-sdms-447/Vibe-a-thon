"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { fieldClass } from "@/components/ui/Input";
import { requestJson } from "@/lib/api-client";

export function LoginForm({ nextPath }: { nextPath: string }) {
  const router = useRouter();
  const usernameId = useId();
  const passwordId = useId();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ username?: string; password?: string }>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const nextErrors: { username?: string; password?: string } = {};
    if (!username.trim()) nextErrors.username = "Enter your username.";
    if (!password) nextErrors.password = "Enter your password.";
    setFieldErrors(nextErrors);
    setError("");
    if (nextErrors.username || nextErrors.password) return;

    setBusy(true);
    const result = await requestJson<{ next: string }>("/api/login", {
      method: "POST",
      body: { username, password, next: nextPath },
    });
    if (!result.ok) {
      setBusy(false);
      setError(result.error);
      return;
    }
    router.push(result.data.next);
    router.refresh();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate aria-busy={busy}>
      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-medium text-ink" htmlFor={usernameId}>
          Username
        </label>
        <input
          id={usernameId}
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={username}
          disabled={busy}
          aria-invalid={Boolean(fieldErrors.username)}
          aria-describedby={fieldErrors.username ? `${usernameId}-error` : undefined}
          onChange={(event) => {
            setUsername(event.target.value);
            if (fieldErrors.username) setFieldErrors((current) => ({ ...current, username: undefined }));
          }}
          className={`${fieldClass} ${fieldErrors.username ? "border-bad" : "border-line-strong"} disabled:opacity-60`}
        />
        {fieldErrors.username ? (
          <span id={`${usernameId}-error`} className="text-xs font-medium text-bad" role="alert">
            {fieldErrors.username}
          </span>
        ) : null}
      </div>

      <div className="flex flex-col gap-1.5">
        <label className="text-sm font-medium text-ink" htmlFor={passwordId}>
          Password
        </label>
        <div className="relative">
          <input
            id={passwordId}
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            disabled={busy}
            aria-invalid={Boolean(fieldErrors.password)}
            aria-describedby={fieldErrors.password ? `${passwordId}-error` : undefined}
            onChange={(event) => {
              setPassword(event.target.value);
              if (fieldErrors.password) setFieldErrors((current) => ({ ...current, password: undefined }));
            }}
            className={`${fieldClass} pr-20 ${fieldErrors.password ? "border-bad" : "border-line-strong"} disabled:opacity-60`}
          />
          <button
            type="button"
            className="absolute right-1.5 top-1/2 inline-flex min-h-8 -translate-y-1/2 items-center rounded-sm px-2 text-xs font-medium text-muted hover:text-ink"
            aria-pressed={showPassword}
            aria-controls={passwordId}
            disabled={busy}
            onClick={() => setShowPassword((value) => !value)}
          >
            {showPassword ? "Hide" : "Show"}
          </button>
        </div>
        {fieldErrors.password ? (
          <span id={`${passwordId}-error`} className="text-xs font-medium text-bad" role="alert">
            {fieldErrors.password}
          </span>
        ) : null}
      </div>

      {error ? (
        <p role="alert" className="rounded-md border border-bad/25 bg-bad-soft px-3 py-2.5 text-sm text-bad">
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={busy} className="min-h-11 w-full">
        {busy ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
