'use client';

import React from 'react';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="flex min-h-screen items-center justify-center bg-[#fbf9f6] px-4 text-[#1c1917] font-sans">
        <div className="w-full max-w-md rounded-3xl border border-[#e6ddd0] bg-white p-8 text-center shadow-lg">
          <h1 className="text-2xl font-bold">BANGYA hit an unexpected error</h1>
          <p className="mt-2 text-sm text-[#57534e]">
            Please try reloading the page. If the issue continues, contact support.
          </p>
          <div className="mt-6 flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="h-11 rounded-xl bg-[#c2410c] px-5 text-sm font-semibold text-white hover:bg-[#9a3412]"
            >
              Try again
            </button>
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a
              href="/"
              className="inline-flex h-11 items-center rounded-xl border border-[#e6ddd0] px-5 text-sm font-semibold text-[#1c1917] hover:bg-[#f3ede4]"
            >
              Home
            </a>
          </div>
        </div>
      </body>
    </html>
  );
}
