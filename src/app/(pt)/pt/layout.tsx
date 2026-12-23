import type { Viewport } from "next";
import { Document } from "@/components/Document";
import { pt } from "@/content/pt";
import { HREFLANG } from "@/lib/i18n";
import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata("pt", pt);
export const viewport: Viewport = { themeColor: "#2dd4bf" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <Document lang={HREFLANG.pt}>{children}</Document>;
}
