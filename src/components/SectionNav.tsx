"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { Content } from "@/content/types";
import { readingSection } from "@/lib/reading-section";

const SECTIONS = ["drive", "experience", "projects", "method", "skills", "contact"] as const;

function subscribe(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  window.addEventListener("resize", onChange);
  return () => {
    window.removeEventListener("scroll", onChange);
    window.removeEventListener("resize", onChange);
  };
}

/** Links to every section, with the one being read marked. Below lg they sit in a row that scrolls sideways. */
export function SectionNav({ copy }: { copy: Content["nav"] }) {
  const current = useSyncExternalStore(subscribe, readingSection, () => "");
  const row = useRef<HTMLUListElement>(null);

  // Moves only the row: scrollIntoView would also move the page.
  useEffect(() => {
    const link = row.current?.querySelector("[aria-current]");
    if (!link) {
      row.current?.scrollTo({ left: 0 });
      return;
    }
    const [outer, inner] = [row.current!.getBoundingClientRect(), link.getBoundingClientRect()];
    row.current!.scrollBy({ left: inner.left + inner.width / 2 - outer.left - outer.width / 2 });
  }, [current]);

  return (
    <nav aria-label={copy.label} className="max-lg:order-last max-lg:-mx-5 max-lg:w-[calc(100%+2.5rem)] sm:max-lg:-mx-8 sm:max-lg:w-[calc(100%+4rem)]">
      <ul ref={row} className="section-row flex gap-x-5 overflow-x-auto scroll-smooth px-5 motion-reduce:scroll-auto sm:px-8 lg:gap-x-6 lg:overflow-visible lg:px-0">
        {SECTIONS.map((id) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={current === id ? "true" : undefined}
              className="flex min-h-11 items-center font-medium decoration-3 underline-offset-[0.35em] hover:underline focus-visible:-outline-offset-3 aria-[current]:underline"
            >
              {copy[id]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
