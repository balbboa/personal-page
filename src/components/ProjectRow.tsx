"use client";

import { type ReactNode, useEffect } from "react";

/** Opens the entry an address points to, if it is a closed row, and moves the focus there. */
export function reveal(hash: string) {
  const entry = document.getElementById(hash.slice(1));
  const row = entry?.querySelector<HTMLDetailsElement>(":scope > details");
  if (row) row.open = true;
  // After the browser has followed the link, which moves the focus by itself.
  setTimeout(() => (row?.querySelector("summary") ?? entry)?.focus({ preventScroll: true }));
}

/** Points down while its row is closed. The row is the `group`. */
export function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-6 shrink-0 fill-none stroke-current stroke-[2.5] transition-transform group-open:rotate-180 motion-reduce:transition-none ${className}`}>
      <path d="m5 9 7 7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** An older project in one line, which opens to the rest of its text. */
export function ProjectRow({ id, summary, children }: { id: string; summary: ReactNode; children: ReactNode }) {
  useEffect(() => {
    const follow = () => window.location.hash === `#${id}` && reveal(window.location.hash);
    follow();
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [id]);

  return (
    <details className="group">
      <summary className="flex cursor-pointer focus-visible:-outline-offset-3 list-none items-center gap-x-4 py-3 sm:gap-x-6 [&::-webkit-details-marker]:hidden">
        {summary}
        <Chevron className="ml-auto" />
      </summary>
      <div className="pb-6 pl-20 sm:pl-26">{children}</div>
    </details>
  );
}
