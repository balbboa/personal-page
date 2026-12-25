"use client";

import type { Content } from "@/content/types";
import { HREFLANG, PATHS, type Locale } from "@/lib/i18n";
import { readingPlace } from "@/lib/reading-section";
import { keepClosed } from "./ProjectRow";

const SLOT = "flex h-11 items-center px-0.5 rounded-full";
const RAISED = "flex h-9 items-center gap-1.5 rounded-full px-2 text-sm font-bold uppercase lg:px-2.5";

/**
 * A two-position switch, one flag and code per language, with the current one raised.
 * The other flag is a plain link; with JavaScript it also keeps the project, job or section being read.
 */
export function LanguageSwitch({ locale, copy }: { locale: Locale; copy: Content["nav"] }) {
  return (
    <div role="group" aria-label={copy.language} className="flex rounded-full bg-petrol">
      {(["en", "pt"] as const).map((language) => {
        const Flag = language === "en" ? UnitedStates : Brazil;
        if (language === locale) {
          return (
            <span key={language} role="img" aria-label={`${language.toUpperCase()}, ${copy.current}`} aria-current="true" className={SLOT}>
              <span className={`${RAISED} raised bg-foam`}>
                <Flag />
                {language}
              </span>
            </span>
          );
        }
        return (
          <a
            key={language}
            href={PATHS[language]}
            hrefLang={HREFLANG[language]}
            lang={HREFLANG[language]}
            aria-label={`${language.toUpperCase()}, ${copy.switchTo}`}
            className={`group ${SLOT} focus-visible:outline-foam focus-visible:-outline-offset-4`}
            onClick={(event) => {
              const place = readingPlace();
              // Into a new tab, this one stays, and must not remember it.
              if (!event.ctrlKey && !event.metaKey && !event.shiftKey) keepClosed(place);
              event.currentTarget.href = place ? `${PATHS[language]}#${place}` : PATHS[language];
            }}
          >
            <span className={`${RAISED} text-foam transition group-hover:bg-foam/25 group-active:bg-foam/40 motion-reduce:transition-none`}>
              <Flag />
              {language}
            </span>
          </a>
        );
      })}
    </div>
  );
}

const FLAG = "h-5 w-7 rounded-[3px]";

function UnitedStates() {
  return (
    <svg viewBox="0 0 28 20" className={FLAG} aria-hidden="true">
      <path fill="#fff" d="M0 0h28v20H0z" />
      <path stroke="#c8313e" strokeWidth="1.54" d="M0 .77h28M0 3.85h28M0 6.92h28M0 10h28M0 13.08h28M0 16.15h28M0 19.23h28" />
      <path fill="#2b3f7e" d="M0 0h12v10.77H0z" />
      <path stroke="#fff" strokeWidth="1.3" strokeLinecap="round" strokeDasharray="0 2.6" d="M1.8 1.9h9M3.1 4.2h7M1.8 6.5h9M3.1 8.8h7" />
    </svg>
  );
}

function Brazil() {
  return (
    <svg viewBox="0 0 28 20" className={FLAG} aria-hidden="true">
      <path fill="#0a9b49" d="M0 0h28v20H0z" />
      <path fill="#ffdc1a" d="M14 2.2 25.6 10 14 17.8 2.4 10z" />
      <circle cx="14" cy="10" r="4.5" fill="#1f3a8a" />
      <path fill="none" stroke="#fff" strokeWidth="1.1" d="M9.8 9.1c3-.7 6 .2 8.3 2.6" />
    </svg>
  );
}
