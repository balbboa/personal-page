import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Document } from "@/components/Document";

const LINK = "link inline-flex min-h-11 items-center text-lg font-semibold";

export const metadata: Metadata = { title: "Page not found, Arthur Balboa", robots: { index: false } };

export default function NotFound() {
  return (
    <Document lang="en">
      <main className="flex min-h-dvh flex-col bg-lagoon">
        <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 pb-20 sm:px-8">
          <Link href="/" className="flex min-h-16 w-fit items-center text-lg font-extrabold">Arthur Balboa</Link>
          <div className="my-auto">
            <div className="grid gap-x-12 gap-y-14 md:grid-cols-2">
              <div>
                <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">There is no page here</h1>
                <p className="mt-4 text-lg">The address may be old, or you drove past the last sign.</p>
                <p className="flex flex-wrap gap-x-7">
                  <Link className={LINK} href="/">Go to the home page</Link>
                  <Link className={LINK} href="/#projects">Projects</Link>
                  <Link className={LINK} href="/#contact">Contact</Link>
                </p>
              </div>
              <div lang="pt-BR">
                <h2 className="text-4xl font-extrabold tracking-tight sm:text-5xl">Não há página aqui</h2>
                <p className="mt-4 text-lg">O endereço pode ser antigo, ou você passou da última placa.</p>
                <p className="flex flex-wrap gap-x-7">
                  <Link className={LINK} href="/pt">Ir para a página inicial</Link>
                  <Link className={LINK} href="/pt#projects">Projetos</Link>
                  <Link className={LINK} href="/pt#contact">Contato</Link>
                </p>
              </div>
            </div>
            <Image src="/selvagem.webp" alt="" width={485} height={304} sizes="(min-width: 640px) 448px, 90vw" className="mt-12 h-auto w-full max-w-md" />
          </div>
        </div>
      </main>
    </Document>
  );
}
