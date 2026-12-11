import { connection } from "next/server";
import { redirect } from "next/navigation";
import { MenuAdmin } from "@/components/MenuAdmin";
import { requireStaffPage } from "@/lib/auth";
import { readStore } from "@/lib/store";

export default async function MenuPage() {
  await connection();
  const staff = await requireStaffPage("/staff/menu");
  if (staff.role !== "manager") redirect("/host");
  const store = await readStore();
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Menu</h1>
        <p className="mt-2 text-sm text-muted">Managers can change a price or mark a dish unavailable. Prices are stored in paise.</p>
      </div>
      <MenuAdmin initial={store.menu ?? []} />
    </div>
  );
}
