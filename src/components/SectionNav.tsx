"use client";

import { useSyncExternalStore } from "react";
import type { Content } from "@/content/types";
import { readingSection } from "@/lib/reading-section";

const SECTIONS = ["experience", "projects", "method", "skills", "contact"] as const;

function subscribe(onChange: () => void) {
  window.addEventListener("scroll", onChange, { passive: true });
  window.addEventListener("resize", onChange);
  return () => {
    window.removeEventListener("scroll", onChange);
    window.removeEventListener("resize", onChange);
  };
}

/** Links to every section, with the one being read marked. */
export function SectionNav({ copy }: { copy: Content["nav"] }) {
  const current = useSyncExternalStore(subscribe, readingSection, () => "");
  return (
    <nav aria-label={copy.label} className="max-md:order-last max-md:w-full">
      <ul className="flex justify-between gap-x-2 max-[22rem]:text-sm md:gap-x-6">
        {SECTIONS.map((id) => (
          // Five links do not fit on a phone; Skills sits right above Contact, so it is the one to drop.
          <li key={id} className={id === "skills" ? "max-md:hidden" : undefined}>
            <a
              href={`#${id}`}
              aria-current={current === id ? "true" : undefined}
              className="flex min-h-11 items-center decoration-3 underline-offset-[0.35em] hover:underline aria-[current]:font-bold aria-[current]:underline"
            >
              {copy[id]}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
