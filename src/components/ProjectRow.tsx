"use client";

import { type ReactNode, useEffect } from "react";

/** Opens the entry an address points to, if it is a closed row, and moves the focus there. */
export function reveal(hash: string, open = true) {
  const entry = document.getElementById(hash.slice(1));
  const row = entry?.querySelector<HTMLDetailsElement>(":scope > details");
  if (row && open) row.open = true;
  // On wide screens some entries show in full, and their row is out of sight.
  const summary = row?.offsetParent ? row.querySelector("summary") : null;
  // After the browser has followed the link, which moves the focus by itself.
  setTimeout(() => (summary ?? entry)?.focus({ preventScroll: true }));
}

const CLOSED = "closed-row";

/** The page in the other language finds a row closed if it was closed here. Without storage it opens, as from any link. */
export function keepClosed(id: string) {
  const row = document.getElementById(id)?.querySelector<HTMLDetailsElement>(":scope > details");
  try {
    if (row?.offsetParent && !row.open) sessionStorage.setItem(CLOSED, id);
    else sessionStorage.removeItem(CLOSED);
  } catch {}
}

function wasClosed(id: string) {
  try {
    const closed = sessionStorage.getItem(CLOSED) === id;
    if (closed) sessionStorage.removeItem(CLOSED);
    return closed;
  } catch {
    return false;
  }
}

/** Points down while its row is closed. The row is the `group`. */
export function Chevron({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-6 shrink-0 fill-none stroke-current stroke-[2.5] transition-transform group-open:rotate-180 motion-reduce:transition-none ${className}`}>
      <path d="m5 9 7 7 7-7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** Marks links that open in a new tab, and says so. */
export function NewTab({ label }: { label: string }) {
  return (
    <>
      <svg viewBox="0 0 24 24" aria-hidden="true" className="ml-1.5 inline size-[0.8em] shrink-0 fill-none stroke-current stroke-[3]">
        <path d="M7 17 17 7M8 7h9v9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <span className="sr-only"> ({label})</span>
    </>
  );
}

/** A project in one line, which opens to the rest of its text. */
export function ProjectRow({ id, summary, children, className = "" }: { id: string; summary: ReactNode; children: ReactNode; className?: string }) {
  useEffect(() => {
    const follow = () => window.location.hash === `#${id}` && reveal(window.location.hash);
    if (window.location.hash === `#${id}`) reveal(window.location.hash, !wasClosed(id));
    window.addEventListener("hashchange", follow);
    return () => window.removeEventListener("hashchange", follow);
  }, [id]);

  return (
    <details className={`group ${className}`}>
      <summary className="-mx-2 flex cursor-pointer px-2 focus-visible:-outline-offset-3 list-none items-center gap-x-4 py-3 sm:gap-x-6 [&::-webkit-details-marker]:hidden">
        {summary}
        <Chevron className="ml-auto" />
      </summary>
      <div className="pb-6 pl-[min(5rem,25vw)] sm:pl-26">{children}</div>
    </details>
  );
}
