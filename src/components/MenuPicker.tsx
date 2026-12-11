"use client";

import { formatRupees } from "@/lib/bill";
import type { MenuItem } from "@/lib/types";

export function MenuPicker({
  menu,
  quantities,
  onChange,
}: {
  menu: MenuItem[];
  quantities: Record<string, number>;
  onChange: (itemId: string, quantity: number) => void;
}) {
  const categories: string[] = [];
  for (const item of menu) {
    if (!categories.includes(item.category)) categories.push(item.category);
  }

  return (
    <div className="flex flex-col gap-5">
      {categories.map((category) => (
        <div key={category} className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">{category}</h3>
          <ul className="flex flex-col divide-y divide-line border-y border-line">
            {menu
              .filter((item) => item.category === category)
              .map((item) => {
                const quantity = quantities[item.id] ?? 0;
                return (
                  <li key={item.id} className="flex items-center gap-3 py-2.5">
                    <span
                      className={`inline-flex size-3.5 shrink-0 items-center justify-center rounded-sm border ${
                        item.diet === "veg" ? "border-free" : "border-bad"
                      }`}
                      title={item.diet === "veg" ? "Vegetarian" : "Non-vegetarian"}
                    >
                      <span className={`size-1.5 rounded-full ${item.diet === "veg" ? "bg-free" : "bg-bad"}`} />
                      <span className="sr-only">{item.diet === "veg" ? "Vegetarian" : "Non-vegetarian"}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={`truncate text-sm font-medium ${item.available ? "text-ink" : "text-muted"}`}>
                        {item.name}
                        {item.available ? null : <span className="ml-2 text-xs font-normal">Unavailable</span>}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {item.description} · {formatRupees(item.pricePaise)}
                      </p>
                    </div>
                    {item.available ? (
                      quantity === 0 ? (
                        <button
                          type="button"
                          onClick={() => onChange(item.id, 1)}
                          className="min-h-9 rounded-md border border-line-strong px-3 text-sm font-medium hover:bg-accent-soft"
                        >
                          Add
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            aria-label={`Fewer ${item.name}`}
                            onClick={() => onChange(item.id, quantity - 1)}
                            className="size-9 rounded-md border border-line-strong text-lg leading-none hover:bg-surface-muted"
                          >
                            −
                          </button>
                          <span className="w-6 text-center text-sm font-semibold tabular-nums" aria-live="polite">
                            {quantity}
                            <span className="sr-only"> {item.name}</span>
                          </span>
                          <button
                            type="button"
                            aria-label={`More ${item.name}`}
                            disabled={quantity >= 10}
                            onClick={() => onChange(item.id, quantity + 1)}
                            className="size-9 rounded-md border border-line-strong text-lg leading-none hover:bg-surface-muted disabled:opacity-40"
                          >
                            +
                          </button>
                        </span>
                      )
                    ) : null}
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </div>
  );
}
