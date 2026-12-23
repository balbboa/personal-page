import Image from "next/image";
import type { Content, Project, Role } from "@/content/types";
import type { PlaceId } from "@/drive/terrain";
import type { Locale } from "@/lib/i18n";
import { LINKS } from "@/lib/links";
import { personLd } from "@/lib/seo";
import { BuggyDrive, type Sign } from "./BuggyDrive";
import { CopyEmail } from "./CopyEmail";
import { LanguageSwitch } from "./LanguageSwitch";
import { Chevron, ProjectRow } from "./ProjectRow";
import { SectionNav } from "./SectionNav";
import { StepPicture } from "./StepPicture";

const WRAP = "mx-auto w-full max-w-6xl px-5 sm:px-8";
/** Projects from this year and before take one line each. */
const OLDER = 2022;
/** Sites in one language only. */
const SPEAKS: Record<string, Locale> = { [LINKS.aferium]: "en", [LINKS.novas]: "pt", [LINKS.pje]: "pt" };
const H2 = "text-4xl font-extrabold leading-[1.05] tracking-[-0.025em] sm:text-5xl";

export function HomePage({ locale, content }: { locale: Locale; content: Content }) {
  const { nav, hero, drive, experience, projects, method, skills, education, contact } = content;
  /** Says so when a link leads to a site in the other language. */
  const foreign = (href: string) => (SPEAKS[href] && SPEAKS[href] !== locale ? projects.foreign : undefined);
  const places = {
    ...drive.sights,
    ship: { ...drive.sights.ship, entry: "#experience" },
    ...Object.fromEntries(drive.bottles.map((note, i) => [`bottle-${i}`, { title: drive.bottle, body: note }])),
    ...Object.fromEntries(projects.items.map(({ id, name, year, what, link }) => [id, { sign: name, year, title: name, body: what, link: link && { ...link, foreign: foreign(link.href) }, entry: `#project-${id}` }])),
  } as Record<PlaceId, Sign>;
  const older = projects.items.filter((item) => Number(item.year) <= OLDER);
  const others = projects.items.filter((item) => !older.includes(item) && (!item.link || !item.image));

  return (
    <>
      <noscript>
        <style>{"[data-demo]{display:none}"}</style>
      </noscript>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personLd(content)).replace(/</g, "\\u003c") }}
      />
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-20 focus:bg-foam focus:px-4 focus:py-3">
        {nav.skip}
      </a>

      <header className="sticky top-0 z-10 bg-lagoon">
        <div className={`${WRAP} flex flex-wrap items-center justify-between max-lg:pt-1.5 lg:h-16 lg:flex-nowrap lg:gap-x-6`}>
          <a href="#top" className="flex min-h-11 items-center whitespace-nowrap text-lg font-extrabold lg:mr-auto">Arthur Balboa</a>
          <SectionNav copy={nav} />
          <LanguageSwitch locale={locale} copy={nav} />
        </div>
      </header>

      <main id="main">
        <div className="bg-lagoon">
          <div className={`${WRAP} grid items-end gap-x-8 md:grid-cols-[minmax(0,1fr)_minmax(0,21rem)] lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)]`}>
            <div className="pb-10 pt-5 sm:pt-8 md:pb-20 md:pt-16">
              <h1 className="text-[clamp(2.4rem,6vw,4.75rem)] font-extrabold leading-[1.02] tracking-[-0.03em]">{hero.title}</h1>
              <p className="mt-7 max-w-[34rem] text-lg leading-relaxed sm:text-xl sm:leading-relaxed">{hero.body}</p>
              <p className="mt-4 max-w-[34rem] text-lg leading-relaxed">{hero.away}</p>
              <p className="mt-5 flex flex-wrap items-center gap-x-7 sm:mt-7 gap-y-2 text-lg font-bold">
                <a className="dark-pill inline-flex min-h-12 items-center rounded-full px-6 hover:underline" href="#projects">{hero.live}</a>
                <a className="link inline-flex min-h-12 items-center" href="#contact">{hero.write}</a>
                <a className="link inline-flex min-h-12 items-center" href="#buggy">{hero.drive}</a>
              </p>
            </div>
            <Image
              src="/portrait.webp"
              alt={hero.portraitAlt}
              width={800}
              height={1004}
              preload
              sizes="(min-width: 1024px) 400px, (min-width: 768px) 336px, 240px"
              className="mx-auto block h-auto w-60 md:w-full"
            />
          </div>
        </div>

        <section id="drive" className="bg-petrol text-foam">
          <div className={`${WRAP} pb-10 pt-14 sm:pb-14 sm:pt-20`}>
            <h2 className={`${H2} max-w-[44rem]`}>{drive.title}</h2>
            <p className="mt-5 max-w-[40rem] text-lg leading-relaxed text-mist">{drive.body}</p>
          </div>
          <BuggyDrive copy={drive} places={places} />
        </section>

        <section id="experience" tabIndex={-1} className={`${WRAP} py-16 sm:py-24`}>
          <h2 className={H2}>{experience.title}</h2>
          <ol className="mt-12 space-y-16">
            {experience.roles.map((role) => (
              <li key={role.period} className="grid gap-x-10 gap-y-3 md:grid-cols-[11rem_minmax(0,1fr)]">
                <p className="text-lg font-semibold text-petrol-soft">{role.period}</p>
                <div>
                  <h3 className="text-2xl font-bold tracking-tight">{role.title}</h3>
                  <p className="mt-1 max-w-[42rem] text-petrol-soft">{role.org}</p>
                  <p className="mt-4 max-w-[42rem] text-lg leading-relaxed">{role.summary}</p>
                  {role.link && <a className="link mt-2 inline-flex min-h-11 items-center font-bold" href={role.link.href}><LinkText label={role.link.label} note={foreign(role.link.href)} /></a>}
                  {role.points.length > 0 && (
                    <div className="mt-9 grid gap-x-12 gap-y-9 lg:grid-cols-2">
                      <Points items={role.points.filter((point) => !point.more)} className="max-lg:space-y-9 lg:contents" />
                      {role.points.some((point) => point.more) && (
                        <details className="more-results group">
                          <summary className="flex min-h-12 w-fit cursor-pointer list-none items-center gap-x-3 text-lg font-bold [&::-webkit-details-marker]:hidden">
                            {experience.more}
                            <Chevron />
                          </summary>
                          <Points items={role.points.filter((point) => point.more)} className="mt-7 space-y-9" />
                        </details>
                      )}
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section id="projects" className="bg-white">
          <div className={`${WRAP} py-16 sm:py-24`}>
            <h2 className={H2}>{projects.title}</h2>
            <ul className="mt-12 space-y-16 sm:space-y-20">
              {projects.items.map(({ image, link, ...item }) => image && link && (
                <li key={item.id} id={`project-${item.id}`} tabIndex={-1} className="grid items-center gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
                  {/* The button beside it is the same link, so this one is only for pointers. */}
                  <a href={link.href} tabIndex={-1} aria-hidden="true" className="rounded-lg">
                    <Image
                      src={image.src}
                      alt={`${link.label}. ${image.alt}`}
                      width={1200}
                      height={750}
                      sizes="(min-width: 1152px) 610px, (min-width: 1024px) 54vw, 92vw"
                      className="h-auto w-full rounded-lg outline outline-mist transition-[outline-color] hover:outline-2 hover:outline-petrol"
                    />
                  </a>
                  <div>
                    <div className="flex items-center gap-x-3 min-[24rem]:gap-x-4">
                      <BeachObject id={item.id} className="w-16 min-[24rem]:w-20" />
                      <div>
                        <h3 className="text-2xl font-extrabold tracking-tight min-[24rem]:text-3xl">{item.name}</h3>
                        <p className="mt-1 text-lg font-semibold text-petrol-soft">{item.year}</p>
                      </div>
                    </div>
                    <p className="mt-3 text-lg text-petrol-soft">{item.what}</p>
                    <p className="mt-4 max-w-[36rem] text-lg leading-relaxed">{item.body}</p>
                    <p className="mt-3 text-petrol-soft">{item.stack}</p>
                    <a className="dark-pill mt-5 inline-flex min-h-12 items-center rounded-full px-6 py-1.5 font-bold hover:underline" href={link.href}>
                      <LinkText label={link.label} note={foreign(link.href)} />
                    </a>
                  </div>
                </li>
              ))}
            </ul>
            <ProjectList title={projects.more} items={others} early={projects.early} />
            <OlderProjects title={projects.older} items={older} foreign={foreign} />
          </div>
        </section>

        <section id="method" className="bg-petrol text-foam">
          <div className={`${WRAP} py-16 sm:py-24`}>
            <h2 className={`${H2} max-w-[44rem]`}>{method.title}</h2>
            <p className="mt-5 max-w-[40rem] text-lg leading-relaxed text-mist">{method.body}</p>
            <ol className="mt-12 grid gap-x-8 gap-y-12 sm:grid-cols-2 lg:grid-cols-4">
              {method.steps.map((step, i) => (
                <li key={step.title}>
                  <StepPicture step={i} />
                  <h3 className="mt-5 text-xl font-bold">{i + 1}. {step.title}</h3>
                  <p className="mt-2 max-w-[35rem] leading-relaxed text-mist">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section id="skills">
          <div className={`${WRAP} grid gap-x-16 gap-y-14 py-16 sm:py-24 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]`}>
            <div>
              <h2 className={H2}>{skills.title}</h2>
              <dl className="mt-8 space-y-5">
                {skills.groups.map((group) => (
                  <div key={group.name} className="grid gap-x-6 gap-y-1 sm:grid-cols-[10rem_minmax(0,1fr)]">
                    <dt className="font-bold">{group.name}</dt>
                    <dd className="leading-relaxed">{group.items}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div>
              <h2 className={H2}>{education.title}</h2>
              <Facts items={education.items} />
              <h3 className="mt-10 text-2xl font-extrabold tracking-tight">{education.languagesTitle}</h3>
              <Facts items={education.languages} />
            </div>
          </div>
        </section>

        <section id="contact" className="overflow-hidden bg-lagoon">
          <div className={`${WRAP} grid items-end gap-x-8 lg:grid-cols-2`}>
            <div className="pt-16 sm:pt-24 lg:pb-24">
              <h2 className="text-4xl font-extrabold tracking-tight sm:text-6xl">{contact.title}</h2>
              <p className="mt-4 max-w-[34rem] text-lg leading-relaxed">{contact.body}</p>
              <p className="mt-6 text-xl font-bold sm:text-3xl">
                <a className="link inline-flex min-h-11 items-center" href={`mailto:${LINKS.email}`}>{LINKS.email}</a>
              </p>
              <CopyEmail copy={contact} />
              <p className="mt-3 flex gap-8 text-lg font-semibold">
                <a className="link inline-flex min-h-11 items-center" href={LINKS.github}>{contact.github}</a>
                <a className="link inline-flex min-h-11 items-center" href={LINKS.linkedin}>{contact.linkedin}</a>
              </p>
            </div>
            <Image src="/selvagem.webp" alt="" width={485} height={304} sizes="(min-width: 1024px) 560px, 92vw" className="h-auto w-full mx-auto max-w-md pb-10 pt-6 lg:pb-16" />
          </div>
        </section>
      </main>
    </>
  );
}

function Points({ items, className }: { items: Role["points"]; className: string }) {
  return (
    <dl className={className}>
      {items.map((point) => (
        <div key={point.title}>
          <dt className="text-xl font-bold leading-snug">
            <span className="block text-base font-normal text-petrol-soft">{point.product}</span>
            {point.title}
          </dt>
          <dd className="mt-2 max-w-[35rem] leading-relaxed">{point.body}</dd>
        </div>
      ))}
    </dl>
  );
}

/** In one piece, so that its underline is too. */
function LinkText({ label, note }: { label: string; note?: string }) {
  return <span>{label}{note && <span className="font-normal"> ({note})</span>}</span>;
}

function Facts({ items }: { items: readonly { name: string; detail: string }[] }) {
  return (
    <dl className="mt-6 space-y-4">
      {items.map((item) => (
        <div key={item.name}>
          <dt className="font-bold">{item.name}</dt>
          <dd className="text-petrol-soft">{item.detail}</dd>
        </div>
      ))}
    </dl>
  );
}

/** What stands for the project on the beach, rendered from the scene's own model. */
function BeachObject({ id, className }: { id: Project["id"]; className: string }) {
  return <Image src={`/objects/${id}.webp`} alt="" width={360} height={360} sizes="112px" className={`h-auto shrink-0 ${className}`} />;
}

function OlderProjects({ title, items, foreign }: { title: string; items: readonly Project[]; foreign: (href: string) => string | undefined }) {
  return (
    <>
      <h3 className="mt-20 text-3xl font-extrabold tracking-tight sm:mt-24">{title}</h3>
      <ul className="mt-6 divide-y divide-mist border-y border-mist">
        {items.map((item) => (
          <li key={item.id} id={`project-${item.id}`}>
            <ProjectRow
              id={`project-${item.id}`}
              summary={
                <>
                  <BeachObject id={item.id} className="w-16 sm:w-20" />
                  <div>
                    <h4 className="text-xl font-bold tracking-tight">
                      {item.name}{" "}
                      <span className="ml-2 text-base font-semibold tracking-normal text-petrol-soft">{item.year}</span>
                    </h4>
                    <p className="mt-0.5 leading-snug text-petrol-soft">{item.what}</p>
                  </div>
                </>
              }
            >
              <p className="max-w-[40rem] leading-relaxed">{item.body}</p>
              <p className="mt-2 text-petrol-soft">{item.stack}</p>
              {item.access && <p className="mt-2">{item.access}</p>}
              {item.see && <a className="link inline-flex min-h-11 items-center font-bold" href={item.see.href}>{item.see.label}</a>}
              {item.image && (
                <Image src={item.image.src} alt={item.image.alt} width={1056} height={400} sizes="(min-width: 768px) 640px, 70vw" className="mt-4 h-auto w-full max-w-[40rem] rounded-lg" />
              )}
            </ProjectRow>
            {item.link && <a className="link -mt-2 mb-2 ml-20 inline-flex min-h-11 items-center font-bold sm:ml-26 [details[open]+&]:-mt-6 [details[open]+&]:flex [details[open]+&]:w-fit" href={item.link.href}><LinkText label={item.link.label} note={foreign(item.link.href)} /></a>}
          </li>
        ))}
      </ul>
    </>
  );
}

function ProjectList({ title, items, early }: { title: string; items: readonly Project[]; early: string }) {
  return (
    <>
      <h3 className="mt-20 text-3xl font-extrabold tracking-tight sm:mt-24">{title}</h3>
      <ul className="mt-8 grid gap-x-12 gap-y-11 lg:grid-cols-2">
        {items.map((item) => (
          <li key={item.id} id={`project-${item.id}`} tabIndex={-1} className="grid grid-cols-[4rem_minmax(0,1fr)] gap-x-4 sm:grid-cols-[7rem_minmax(0,1fr)] sm:gap-x-6">
            <BeachObject id={item.id} className="w-full" />
            <div>
              <h4 className="text-2xl font-bold tracking-tight">
                {item.name}{" "}
                <span className="ml-2 text-lg font-semibold tracking-normal text-petrol-soft">{item.year}</span>
              </h4>
              <p className="mt-1 text-lg text-petrol-soft">{item.what}</p>
              <p className="mt-3 max-w-[36rem] leading-relaxed">{item.body}</p>
              <p className="mt-2 text-petrol-soft">{item.stack}</p>
              {item.early && <p className="mt-2">{early}</p>}
              {item.access && <p className="mt-2">{item.access}</p>}
              {item.see && <a className="link mt-1 inline-flex min-h-11 items-center font-bold" href={item.see.href}>{item.see.label}</a>}
              {item.ask && <a className="link mt-1 inline-flex min-h-11 items-center font-bold" href={`mailto:${LINKS.email}?subject=${encodeURIComponent(item.ask.subject)}`}>{item.ask.label}</a>}
              {item.link && <a className="link mt-1 inline-flex min-h-11 items-center font-bold" href={item.link.href}>{item.link.label}</a>}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
