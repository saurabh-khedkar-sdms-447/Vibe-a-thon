"use client";

import { useState } from "react";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { requestJson } from "@/lib/api-client";
import { formatRupees } from "@/lib/bill";
import type { MenuItem } from "@/lib/types";

export function MenuAdmin({ initial }: { initial: MenuItem[] }) {
  const [menu, setMenu] = useState(initial);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<string | null>(null);

  async function save(item: MenuItem, patch: { available?: boolean; pricePaise?: number }) {
    setPending(item.id);
    setError("");
    setNotice("");
    const result = await requestJson<{ item: MenuItem }>("/api/host/menu", {
      method: "POST",
      body: { id: item.id, ...patch },
    });
    setPending(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setMenu((current) => current.map((row) => (row.id === result.data.item.id ? result.data.item : row)));
    setNotice(`${result.data.item.name} updated.`);
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? <Alert tone="error">{error}</Alert> : null}
      {notice ? <Alert tone="success">{notice}</Alert> : null}
      <ul className="divide-y divide-line border-y border-line">
        {menu.map((item) => (
          <li key={item.id} className="flex flex-wrap items-center gap-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{item.name}</p>
              <p className="text-sm text-muted">
                {item.category} · {formatRupees(item.pricePaise)} · {item.available ? "Available" : "Unavailable"}
              </p>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <span className="sr-only">Price in rupees for {item.name}</span>
              <input
                className="min-h-10 w-24 rounded-md border border-line-strong bg-surface px-2"
                type="number"
                min={0}
                step={1}
                defaultValue={item.pricePaise / 100}
                aria-label={`Price in rupees for ${item.name}`}
                onBlur={(event) => {
                  const rupees = Number(event.target.value);
                  if (!Number.isFinite(rupees)) return;
                  const pricePaise = Math.round(rupees * 100);
                  if (pricePaise !== item.pricePaise) void save(item, { pricePaise });
                }}
              />
            </label>
            <Button
              size="sm"
              variant="secondary"
              disabled={pending === item.id}
              onClick={() => void save(item, { available: !item.available })}
            >
              {item.available ? "Mark unavailable" : "Mark available"}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
