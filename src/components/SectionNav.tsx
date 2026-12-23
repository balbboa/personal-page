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

/** Links to every section, with the one being read marked. Below lg they sit in a row that scrolls sideways, with Contact beside it. */
export function SectionNav({ copy }: { copy: Content["nav"] }) {
  const current = useSyncExternalStore(subscribe, readingSection, () => "");
  const row = useRef<HTMLUListElement>(null);

  /** Moves only the row: scrollIntoView would also move the page. At once: browsers may drop a smooth move asked for during another. */
  function center(link: HTMLElement) {
    const { offsetLeft, clientWidth } = row.current!;
    row.current!.scrollTo({ left: link.offsetLeft - offsetLeft + link.offsetWidth / 2 - clientWidth / 2 });
  }

  useEffect(() => {
    const link = row.current?.querySelector<HTMLElement>("[aria-current]");
    if (link) center(link);
    else if (!current) row.current?.scrollTo({ left: 0 });
  }, [current]);

  const link = (id: (typeof SECTIONS)[number]) => ({
    href: id === "drive" ? "#buggy" : `#${id}`,
    "aria-current": current === id ? ("true" as const) : undefined,
    className: "flex min-h-11 items-center font-medium decoration-3 underline-offset-[0.35em] hover:underline focus-visible:-outline-offset-3 aria-[current]:underline",
    children: copy[id],
  });

  return (
    <nav aria-label={copy.label} className="flex max-lg:order-last max-lg:-mx-5 max-lg:w-[calc(100%+2.5rem)] sm:max-lg:-mx-8 sm:max-lg:w-[calc(100%+4rem)] lg:gap-x-6">
      <ul ref={row} className="section-row flex min-w-0 gap-x-5 overflow-x-auto pl-5 pr-8 sm:pl-8 sm:pr-5 lg:gap-x-6 lg:overflow-visible lg:px-0">
        {SECTIONS.filter((id) => id !== "contact").map((id) => (
          <li key={id}>
            {/* The keyboard gets the whole link in view. A press must not move the row under the finger. */}
            <a {...link(id)} onFocus={(event) => event.currentTarget.matches(":focus-visible") && center(event.currentTarget)} />
          </li>
        ))}
      </ul>
      <div className="max-sm:pl-2 max-lg:pr-5 sm:max-lg:pr-8">
        <a {...link("contact")} />
      </div>
    </nav>
  );
}
