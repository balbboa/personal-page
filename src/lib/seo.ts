import type { Metadata } from "next";
import type { Content } from "@/content/types";
import { HREFLANG, PATHS, type Locale } from "./i18n";
import { LINKS } from "./links";

export const SITE_URL = "https://balbboa.vercel.app";

export function pageMetadata(locale: Locale, { meta }: Content): Metadata {
  return {
    metadataBase: new URL(SITE_URL),
    title: meta.title,
    description: meta.description,
    alternates: {
      canonical: PATHS[locale],
      languages: { [HREFLANG.en]: PATHS.en, [HREFLANG.pt]: PATHS.pt, "x-default": PATHS.en },
    },
    openGraph: {
      type: "profile",
      siteName: "Arthur Balboa",
      url: PATHS[locale],
      locale: locale === "pt" ? "pt_BR" : "en_US",
      title: meta.title,
      description: meta.description,
      images: [{ url: "/og.png", width: 1200, height: 630, alt: meta.ogAlt }],
    },
    twitter: { card: "summary_large_image" },
  };
}

export function personLd({ meta }: Content) {
  return {
    "@context": "https://schema.org",
    "@type": "Person",
    name: "Arthur Balboa",
    url: SITE_URL,
    image: `${SITE_URL}/portrait.webp`,
    jobTitle: meta.jobTitle,
    address: { "@type": "PostalAddress", addressLocality: "Natal", addressCountry: "BR" },
    sameAs: [LINKS.github, LINKS.linkedin],
  };
}
