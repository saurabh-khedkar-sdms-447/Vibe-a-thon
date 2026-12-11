import { ManageBooking } from "@/components/ManageBooking";
import Link from "next/link";

export default function BookingPage() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <div>
        <h1 id="manage-heading" className="text-2xl font-semibold tracking-tight sm:text-3xl">
          Find my booking
        </h1>
        <p className="mt-2 text-muted">Use the reference and the phone number from your reservation.</p>
      </div>
      <ManageBooking />
      <p className="text-sm text-muted">
        Need a table?{" "}
        <Link href="/reserve" className="font-medium text-ink underline decoration-line-strong underline-offset-4">
          Reserve a table
        </Link>
      </p>
    </div>
  );
}
