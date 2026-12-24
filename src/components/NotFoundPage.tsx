"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useSyncExternalStore } from "react";
import { HREFLANG, PATHS, type Locale } from "@/lib/i18n";

const LINK = "link inline-flex min-h-11 items-center text-lg font-semibold";
const COPY = {
  en: { tab: "Page not found, Arthur Balboa", title: "There is no page here", body: "The address may be old, or you drove past the last sign.", home: "Go to the home page", projects: "Projects", contact: "Contact" },
  pt: { tab: "Página não encontrada, Arthur Balboa", title: "Não há página aqui", body: "O endereço pode ser antigo, ou você passou da última placa.", home: "Ir para a página inicial", projects: "Projetos", contact: "Contato" },
} as const;

const never = () => () => {};

/** One static page answers every unknown address, in both languages. Under /pt, Portuguese moves to the front once scripts run. */
export function NotFoundPage() {
  const first = useSyncExternalStore<Locale>(never, () => (window.location.pathname.startsWith("/pt/") ? "pt" : "en"), () => "en");
  useEffect(() => {
    document.documentElement.lang = HREFLANG[first];
  }, [first]);
  return (
    <main className="flex min-h-dvh flex-col bg-lagoon">
      <title>{COPY[first].tab}</title>
      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pb-20 sm:px-8">
        <Link href={PATHS[first]} className="flex min-h-16 w-fit items-center text-lg font-extrabold">Arthur Balboa</Link>
        <div className="my-auto">
          <div className="grid gap-x-12 gap-y-14 md:grid-cols-2">
            {([first, first === "en" ? "pt" : "en"] as const).map((locale) => {
              const copy = COPY[locale];
              const Title = locale === first ? "h1" : "h2";
              const home = PATHS[locale];
              return (
                <div key={locale} lang={HREFLANG[locale]}>
                  <Title className="text-4xl font-extrabold tracking-tight sm:text-5xl">{copy.title}</Title>
                  <p className="mt-4 text-lg">{copy.body}</p>
                  <p className="flex flex-wrap gap-x-7">
                    <Link className={LINK} href={home}>{copy.home}</Link>
                    <Link className={LINK} href={`${home}#projects`}>{copy.projects}</Link>
                    <Link className={LINK} href={`${home}#contact`}>{copy.contact}</Link>
                  </p>
                </div>
              );
            })}
          </div>
          <Image src="/selvagem.webp" alt="" width={485} height={304} sizes="(min-width: 640px) 448px, 90vw" className="mt-12 h-auto w-full max-w-md" />
        </div>
      </div>
    </main>
  );
}
