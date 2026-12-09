"use client";

import Link from "next/link";
import { useEffect } from "react";

/** Shown if rendering fails: says what happened and offers a retry, in the site's own voice. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main id="main" className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-6">
      <h1 className="font-display text-3xl font-extrabold">The desk could not load</h1>
      <p className="text-muted">Something failed while showing this page. Your data is safe: nothing is stored and no trades are real.</p>
      <div className="flex gap-3">
        <button type="button" onClick={() => retry()} className="rounded-xl bg-ink px-5 py-2.5 font-medium text-white">
          Try again
        </button>
        <Link href="/" className="rounded-xl px-4 py-2.5 font-medium underline underline-offset-2">
          Go to the research desk
        </Link>
      </div>
    </main>
  );
}
