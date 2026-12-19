"use client";
import "./globals.css";

/** The whole app broke, layout included. Plain page, same words. */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <html lang="en">
      <body className="grid min-h-dvh place-items-center bg-page px-4 text-text">
        <div role="alert" className="max-w-[420px] text-center">
          <h1 className="text-xl font-semibold">SEO Team could not load</h1>
          <p className="mt-1 text-text-muted">Nothing was lost. Try again in a moment.</p>
          <button type="button" onClick={retry} className="btn btn-primary mt-4">Try again</button>
          {error.digest && <p className="mt-4 text-xs text-text-muted">Code {error.digest}</p>}
        </div>
      </body>
    </html>
  );
}
