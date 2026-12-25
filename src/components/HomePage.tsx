import Image, { getImageProps } from "next/image";
import type { Content, Project, Role } from "@/content/types";
import type { PlaceId } from "@/drive/terrain";
import type { Locale } from "@/lib/i18n";
import { LINKS } from "@/lib/links";
import { personLd, SITE_URL } from "@/lib/seo";
import { BuggyDrive, type Sign } from "./BuggyDrive";
import { CopyEmail } from "./CopyEmail";
import { LanguageSwitch } from "./LanguageSwitch";
import { Chevron, NewTab, ProjectRow } from "./ProjectRow";
import { SectionNav } from "./SectionNav";
import { StepPicture } from "./StepPicture";

const WRAP = "mx-auto w-full max-w-6xl px-5 sm:px-8";
/** Projects from this year and before take one line each. */
const OLDER = 2022;
/** What leads the projects without a picture. The rest of them take one line each. */
const LEAD: readonly string[] = ["probatum", "devkit"];
/** Sites in one language only. */
const SPEAKS: Record<string, Locale> = { [LINKS.aferium]: "en", [LINKS.novas]: "pt", [LINKS.pje]: "pt" };
/** Large words follow the width too, so that they still fit when the visitor enlarges the text. */
const H2 = "text-[min(2.25rem,11.25vw)] font-extrabold leading-[1.05] tracking-[-0.025em] sm:text-5xl";

export function HomePage({ locale, content }: { locale: Locale; content: Content }) {
  const { meta, nav, hero, drive, experience, projects, method, skills, education, contact } = content;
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
  const lead = LEAD.flatMap((id) => others.filter((item) => item.id === id));
  const newTab = drive.newTab;

  return (
    <>
      <noscript>
        <style>{"[data-demo],[data-copy]{display:none}"}</style>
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
        <div className={`${WRAP} hidden pt-6 print:block`}>
          <p className="text-3xl font-extrabold">Arthur Balboa</p>
          <p className="mt-1 text-lg">{meta.jobTitle}, {contact.city}</p>
          <p className="mt-1">{[LINKS.email, SITE_URL, LINKS.github, LINKS.linkedin].map((address) => address.replace(/^https:\/\/(www\.)?/, "")).join(" · ")}</p>
        </div>
        <div className="bg-lagoon">
          <div className={`${WRAP} hero grid items-end gap-x-8`}>
            <div className="hero-words pb-10 pt-5 sm:pt-8">
              <h1 className="font-extrabold leading-[1.02] tracking-[-0.03em]">{hero.title}</h1>
              <p className="mt-6 max-w-[36rem] text-lg leading-relaxed">{hero.body}</p>
              <p className="mt-5 flex flex-wrap items-center gap-x-7 gap-y-2 text-lg font-bold">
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
              sizes="(min-width: 1024px) 400px, (min-width: 768px) 272px, 240px"
              className="mx-auto block h-auto w-60 md:w-full md:max-w-[25rem]"
            />
          </div>
        </div>

        <section id="drive" className="bg-petrol text-foam">
          <div className={`${WRAP} grid gap-x-12 gap-y-5 pb-10 pt-14 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:py-7`}>
            <h2 className={H2}>{drive.title}</h2>
            <p className="max-w-[36rem] text-lg leading-relaxed text-mist lg:max-w-[35rem] lg:text-base lg:leading-normal">{drive.body}<span className="max-sm:hidden"> {drive.bodyMore}</span></p>
          </div>
          <BuggyDrive copy={drive} places={places} />
        </section>

        <section id="experience" tabIndex={-1} className={`${WRAP} py-16 sm:py-24`}>
          <h2 className={H2}>{experience.title}</h2>
          <div data-back />
          <ol className="mt-12 space-y-16">
            {experience.roles.map((role) => (
              <li key={role.period} id={`role-${role.period.slice(0, 4)}`} tabIndex={-1} className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-3 md:grid-cols-[11rem_minmax(0,1fr)]">
                <p className="text-lg font-semibold text-petrol-soft">{role.period}</p>
                <div>
                  <h3 className="text-2xl font-bold tracking-tight">{role.title}</h3>
                  <p className="mt-1 max-w-[34rem] text-petrol-soft">{role.org}</p>
                  <p className="mt-4 max-w-[38rem] text-lg leading-relaxed">{role.summary}</p>
                  {role.link && <OutLink className="link mt-2 inline-flex min-h-11 items-center font-bold" href={role.link.href} label={role.link.label} note={foreign(role.link.href)} newTab={newTab} />}
                  {role.points.length > 0 && (
                    <div className="mt-9 grid gap-x-12 gap-y-9 lg:grid-cols-2">
                      <Points items={role.points.filter((point) => !point.more)} className="max-lg:space-y-9 lg:contents" />
                      {role.points.some((point) => point.more) && (
                        <details className="more-results group">
                          <summary className="flex min-h-12 w-fit cursor-pointer list-none items-center gap-x-3 text-lg font-bold [&::-webkit-details-marker]:hidden">
                            <span className="row-title">{experience.more}</span>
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
                <li key={item.id} id={`project-${item.id}`} tabIndex={-1} className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-12 gap-y-6 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
                  {/* The button beside it is the same link, so this one is only for pointers. */}
                  <a href={link.href} target="_blank" rel="noopener" tabIndex={-1} aria-hidden="true" className="rounded-lg">
                    <ProjectPicture src={image.src} alt={`${link.label}. ${image.alt}`} />
                  </a>
                  <div>
                    <div className="flex items-center gap-x-3 min-[24rem]:gap-x-4">
                      <BeachObject id={item.id} className="w-[min(4rem,20vw)] min-[24rem]:w-[min(5rem,20.5vw)]" />
                      <div className="min-w-0">
                        <h3 className="text-[min(1.5rem,7.5vw)] max-[24rem]:leading-[1.333] font-extrabold tracking-tight min-[24rem]:text-3xl">{item.name}</h3>
                        <p className="mt-1 text-lg font-semibold text-petrol-soft">{item.year}</p>
                      </div>
                    </div>
                    <p className="mt-3 text-lg text-petrol-soft">{item.what}</p>
                    <p className="mt-4 max-w-[36rem] text-lg leading-relaxed">{item.body}</p>
                    <p className="mt-3 text-petrol-soft">{item.stack}</p>
                    <p className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-1">
                      <OutLink className="dark-pill inline-flex min-h-12 items-center rounded-full px-[min(1.5rem,7.5vw)] py-2 font-bold wrap-anywhere hover:underline" href={link.href} label={link.label} newTab={newTab} />
                      {foreign(link.href) && <span>({foreign(link.href)})</span>}
                    </p>
                    <div data-back />
                  </div>
                </li>
              ))}
            </ul>
            <h3 className="mt-20 text-3xl font-extrabold tracking-tight sm:mt-24">{projects.more}</h3>
            <LeadProjects items={lead} />
            <ProjectRows items={others.filter((item) => !lead.includes(item))} early={projects.early} className="border-b border-mist sm:mt-8 sm:border-t" />
            <h3 className="mt-20 text-3xl font-extrabold tracking-tight sm:mt-24">{projects.older}</h3>
            <ProjectRows items={older} early={projects.early} foreign={foreign} newTab={newTab} className="mt-6 border-y border-mist" />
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
          <div className={`${WRAP} grid gap-x-16 gap-y-12 py-16 sm:py-24 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]`}>
            <h2 className={`${H2} lg:col-span-2`}>{skills.title}</h2>
            <div>
              <h3 className="text-2xl font-extrabold tracking-tight">{skills.listTitle}</h3>
              <dl className="mt-6 space-y-5">
                {skills.groups.map((group) => (
                  <div key={group.name} className="grid gap-x-6 gap-y-1 sm:grid-cols-[10rem_minmax(0,1fr)]">
                    <dt className="font-bold">{group.name}</dt>
                    <dd className="max-w-[34rem] leading-relaxed">{group.items}</dd>
                  </div>
                ))}
              </dl>
            </div>
            <div>
              <h3 className="text-2xl font-extrabold tracking-tight">{education.title}</h3>
              <Facts items={education.items} />
              <h3 className="mt-10 text-2xl font-extrabold tracking-tight">{education.languagesTitle}</h3>
              <Facts items={education.languages} />
            </div>
          </div>
        </section>

        <section id="contact" className="overflow-hidden bg-lagoon">
          <div className={`${WRAP} grid grid-cols-[minmax(0,1fr)] items-end gap-x-8 lg:grid-cols-2`}>
            <div className="pt-16 sm:pt-24 lg:pb-24">
              <h2 className="text-[min(2.25rem,11.25vw)] max-sm:leading-[1.111] font-extrabold tracking-tight sm:text-6xl">{contact.title}</h2>
              <p className="mt-4 max-w-[34rem] text-lg leading-relaxed">{contact.body}</p>
              <p className="mt-6 text-xl font-bold sm:text-3xl">
                <a className="link inline-flex min-h-11 items-center wrap-anywhere" href={`mailto:${LINKS.email}`}>{LINKS.email}</a>
              </p>
              <CopyEmail copy={contact} />
              <p className="mt-3 flex flex-wrap gap-x-8 text-lg font-semibold">
                <OutLink className="link inline-flex min-h-11 items-center" href={LINKS.github} label={contact.github} newTab={newTab} />
                <OutLink className="link inline-flex min-h-11 items-center" href={LINKS.linkedin} label={contact.linkedin} newTab={newTab} />
              </p>
              <p className="mt-6 max-w-[34rem] text-lg leading-relaxed">{contact.personal}</p>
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
    <div className={`results ${className}`}>
      {items.map((point) => (
        <div key={point.title} className={point.figures && "lg:col-span-2"}>
          <p className="text-petrol-soft">{point.product}</p>
          {point.figures && (
            <dl className="mb-5 mt-3 grid gap-x-12 gap-y-5 lg:grid-cols-2">
              {point.figures.map((figure) => (
                <div key={figure.label} className="flex flex-col-reverse justify-end">
                  <dt className="mt-1 max-w-[22rem] leading-snug">{figure.label}</dt>
                  <dd className="whitespace-nowrap text-[min(2.25rem,11.25vw)] max-sm:leading-[1.111] font-extrabold tracking-tight sm:text-5xl">{figure.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <h4 className="text-xl font-bold leading-snug">{point.title}</h4>
          <p className="mt-2 max-w-[33.5rem] leading-relaxed">{point.body}</p>
        </div>
      ))}
    </div>
  );
}

/** A link to another site. Its name is in one piece, so that its underline is too. */
function OutLink({ href, label, note, newTab, className }: { href: string; label: string; note?: string; newTab: string; className: string }) {
  return (
    <a className={className} href={href} target="_blank" rel="noopener">
      <span>
        {label}
        {note && <span className="font-normal"> ({note})</span>}
        <NewTab label={newTab} />
      </span>
    </a>
  );
}

/** The whole first screen of a site, or on phones a closer view of it, whose words can still be read. */
function ProjectPicture({ src, alt }: { src: string; alt: string }) {
  const sizes = "(min-width: 1152px) 610px, (min-width: 1024px) 54vw, 92vw";
  const { props: wide } = getImageProps({ src, alt, width: 1200, height: 750, sizes });
  const { props: close } = getImageProps({ src: src.replace(".webp", "-phone.webp"), alt, width: 960, height: 680, sizes });
  return (
    <picture>
      <source media="(width < 40rem)" srcSet={close.srcSet} sizes={sizes} width={960} height={680} />
      <img {...wide} alt={alt} className="h-auto w-full rounded-lg outline outline-mist transition-[outline-color] hover:outline-2 hover:outline-petrol" />
    </picture>
  );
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

/** The last word stays on the year's line, so that the year is never alone on one. */
function NameAndYear({ name, year, className }: { name: string; year: string; className: string }) {
  const words = name.split(" ");
  const last = words.pop();
  return (
    <>
      {words.length > 0 && <span className="row-title">{words.join(" ")} </span>}
      <span className="whitespace-nowrap">
        <span className="row-title">{last}</span>{" "}
        <span className={`ml-2 font-semibold tracking-normal text-petrol-soft ${className}`}>{year}</span>
      </span>
    </>
  );
}

function RowSummary({ item }: { item: Project }) {
  return (
    <>
      <BeachObject id={item.id} className="w-[min(4rem,20vw)] sm:w-20" />
      <div className="min-w-0">
        <h4 className="text-[min(1.25rem,6.25vw)] font-bold leading-[1.4] tracking-tight"><NameAndYear name={item.name} year={item.year} className="text-[min(1rem,5vw)]" /></h4>
        <p className="mt-0.5 leading-snug text-petrol-soft">{item.what}</p>
      </div>
    </>
  );
}

function ProjectDetails({ item, early }: { item: Project; early?: string }) {
  return (
    <>
      <p className="max-w-[34rem] leading-relaxed">{item.body}</p>
      <p className="mt-2 max-w-[36rem] text-petrol-soft">{item.stack}</p>
      {item.early && <p className="mt-2">{early}</p>}
      {item.access && <p className="mt-2 max-w-[34rem]">{item.access}</p>}
      {item.see && <a className="link mt-1 inline-flex min-h-11 items-center font-bold wrap-anywhere" href={item.see.href}>{item.see.label}</a>}
      {item.ask && <a className="link mt-1 inline-flex min-h-11 items-center font-bold wrap-anywhere" href={`mailto:${LINKS.email}?subject=${encodeURIComponent(item.ask.subject)}`}>{item.ask.label}</a>}
    </>
  );
}

function ProjectRows({ items, early, foreign, newTab = "", className }: { items: readonly Project[]; early: string; foreign?: (href: string) => string | undefined; newTab?: string; className: string }) {
  return (
    <ul className={`divide-y divide-mist ${className}`}>
      {items.map((item) => (
        <li key={item.id} id={`project-${item.id}`}>
          <ProjectRow id={`project-${item.id}`} summary={<RowSummary item={item} />}>
            <ProjectDetails item={item} early={early} />
            {item.image && (
              <Image src={item.image.src} alt={item.image.alt} width={1056} height={400} sizes="(min-width: 768px) 640px, 70vw" className="mt-4 h-auto w-full max-w-[40rem] rounded-lg" />
            )}
          </ProjectRow>
          {item.link && <OutLink className="link -mt-2 mb-2 ml-[min(5rem,25vw)] inline-flex min-h-11 items-center font-bold sm:ml-26 [details[open]+&]:-mt-6 [details[open]+&]:flex [details[open]+&]:w-fit" href={item.link.href} label={item.link.label} note={foreign?.(item.link.href)} newTab={newTab} />}
          <div data-back className="pl-[min(5rem,25vw)] sm:pl-26" />
        </li>
      ))}
    </ul>
  );
}

/** In full, side by side. On phones they take one line each, like the rest. */
function LeadProjects({ items }: { items: readonly Project[] }) {
  return (
    <ul className="mt-6 grid grid-cols-[minmax(0,1fr)] gap-x-12 gap-y-11 border-mist max-sm:divide-y max-sm:divide-mist max-sm:gap-0 max-sm:border-y sm:mt-8 lg:grid-cols-2">
      {items.map((item) => (
        <li key={item.id} id={`project-${item.id}`} tabIndex={-1}>
          <ProjectRow id={`project-${item.id}`} className="sm:hidden" summary={<RowSummary item={item} />}>
            <ProjectDetails item={item} />
          </ProjectRow>
          <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-x-6 max-sm:hidden">
            <BeachObject id={item.id} className="w-full" />
            <div>
              <h4 className="text-2xl font-bold tracking-tight"><NameAndYear name={item.name} year={item.year} className="text-lg" /></h4>
              <p className="mb-3 mt-1 text-lg text-petrol-soft">{item.what}</p>
              <ProjectDetails item={item} />
            </div>
          </div>
          <div data-back className="pl-[min(5rem,25vw)] sm:pl-34" />
        </li>
      ))}
    </ul>
  );
}
