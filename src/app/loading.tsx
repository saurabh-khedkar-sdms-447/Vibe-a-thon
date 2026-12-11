export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="flex animate-pulse flex-col gap-4">
      <div className="h-7 w-48 rounded-sm bg-line" />
      <div className="h-4 w-72 max-w-full rounded-sm bg-line/70" />
      <div className="mt-4 h-64 rounded-md bg-line/50" />
    </div>
  );
}
