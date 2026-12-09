import Link from "next/link";

/** 404 page. */
export default function NotFound() {
  return (
    <main id="main" className="mx-auto flex min-h-screen max-w-xl flex-col justify-center gap-4 px-6">
      <h1 className="font-display text-3xl font-extrabold">This page does not exist</h1>
      <p className="text-muted">
        Boglean is a single page with five sections: the research desk, the portfolio, the track record, how it works, and the live test.
      </p>
      <Link href="/" className="self-start rounded-xl bg-ink px-5 py-2.5 font-medium text-white">
        Go to the research desk
      </Link>
    </main>
  );
}
