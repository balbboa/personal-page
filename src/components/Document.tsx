import "@/app/globals.css";
import { schibsted } from "./fonts";

/** The html shell shared by both language layouts and the 404 document. */
export function Document({ lang, children }: { lang: string; children: React.ReactNode }) {
  return (
    <html lang={lang} className={schibsted.variable}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
