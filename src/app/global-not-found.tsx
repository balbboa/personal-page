import type { Metadata } from "next";
import { Document } from "@/components/Document";
import { NotFoundPage } from "@/components/NotFoundPage";

export const metadata: Metadata = { robots: { index: false } };

export default function NotFound() {
  return (
    <Document lang="en">
      <NotFoundPage />
    </Document>
  );
}
