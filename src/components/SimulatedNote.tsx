export function SimulatedNote({ note }: { note?: string }) {
  return (
    <p className="text-xs font-medium text-late">
      {note ?? "Payment is simulated. No card, UPI, or cash charge is made."}
    </p>
  );
}
