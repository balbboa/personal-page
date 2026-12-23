import type { MetadataRoute } from "next";
import { HREFLANG, LOCALES, PATHS } from "@/lib/i18n";
import { SITE_URL } from "@/lib/seo";

export default function sitemap(): MetadataRoute.Sitemap {
  const languages = Object.fromEntries(LOCALES.map((l) => [HREFLANG[l], `${SITE_URL}${PATHS[l]}`]));
  return LOCALES.map((l) => ({ url: `${SITE_URL}${PATHS[l]}`, alternates: { languages } }));
}
