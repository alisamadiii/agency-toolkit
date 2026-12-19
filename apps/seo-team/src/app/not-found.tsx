import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-page px-4">
      <div className="text-center">
        <h1 className="text-xl font-semibold">Nothing here</h1>
        <p className="mt-1 text-text-muted">This page does not exist.</p>
        <Link href="/" className="btn btn-secondary mt-4">Go to the dashboard</Link>
      </div>
    </main>
  );
}
