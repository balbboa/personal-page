export const LOCALES = ["en", "pt"] as const;
export type Locale = (typeof LOCALES)[number];

export const HREFLANG: Readonly<Record<Locale, string>> = { en: "en", pt: "pt-BR" };
export const PATHS: Readonly<Record<Locale, string>> = { en: "/", pt: "/pt" };
