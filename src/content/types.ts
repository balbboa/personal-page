import type { ProjectId, SightId } from "@/drive/terrain";

export interface Card {
  title: string;
  body: string;
}

export interface Role {
  period: string;
  title: string;
  org: string;
  /** The product of this job, when anyone can see it. */
  link?: { href: string; label: string };
  summary: string;
  /** Each point names the product, leads with the result, and then says what Arthur did. */
  points: readonly { product: string; /** Shown large, above the rest. */ figures?: readonly { value: string; label: string }[]; title: string; body: string; /** Waits for a tap on small screens. */ more?: true }[];
}

export interface Project {
  id: ProjectId;
  name: string;
  /** When the work started. */
  year: string;
  what: string;
  body: string;
  stack: string;
  /** Only for projects that are live. Those that also have a picture come first on the page. */
  link: { href: string; label: string } | null;
  /** How it was made or who can see it. */
  access: string | null;
  /** A way to ask for a look at something private. */
  ask?: { label: string; subject: string };
  /** Where on this page there is more about it. */
  see?: { href: string; label: string };
  image: { src: string; alt: string } | null;
  /** Too early to stand beside the finished ones. */
  early?: true;
}

/** Every language implements this in full: a missing key fails the typecheck. */
export interface Content {
  meta: { title: string; description: string; jobTitle: string; ogAlt: string };
  nav: { skip: string; label: string; drive: string; experience: string; projects: string; skills: string; /** The same, where there is room. */ skillsFull: string; contact: string; language: string; current: string; switchTo: string };
  hero: { title: string; body: string; live: string; write: string; drive: string; portraitAlt: string };
  drive: {
    title: string;
    body: string;
    /** The rest of it, where there is room. */
    bodyMore: string;
    posterAlt: string;
    start: string;
    loading: string;
    resume: string;
    stop: string;
    reset: string;
    /** The browser cannot run it, or lost its graphics. */
    failed: string;
    /** The 3D code did not download. */
    offline: string;
    /** What to do when the browser cannot run it. */
    instead: string;
    noScript: string;
    retry: string;
    canvasLabel: string;
    radio: string;
    /** Turns dragging into looking around. */
    look: string;
    /** Shown while dragging looks around. */
    looking: { touch: string; keys: string };
    newTab: string;
    /** Leads from a card in the scene to the same thing on the page. */
    read: string;
    /** Leads from there back to the scene. */
    back: string;
    /** How to drive, for each kind of input, and how to stop, which is said only while driving. */
    help: { touch: string; keys: string; stop: { touch: string; keys: string } };
    hint: Card;
    /** The hill, the ship and the easter eggs, which nothing else on the page mentions. */
    sights: Record<SightId, Card & { sign?: string }>;
    /** Notes found in bottles. */
    bottle: string;
    bottles: readonly string[];
  };
  /** `more` opens the results that wait for a tap. */
  experience: { title: string; more: string; roles: readonly Role[] };
  /** Newest first, which is also their order on the beach. */
  projects: { title: string; more: string; /** Beside the name of a project that has only started. */ early: string; older: string; /** Beside a link to a site in the other language. */ foreign: string; items: readonly Project[] };
  method: { title: string; body: string; steps: readonly { title: string; body: string }[] };
  /** `title` heads the education too. */
  skills: { title: string; listTitle: string; groups: readonly { name: string; items: string }[] };
  education: { title: string; items: readonly { name: string; detail: string }[]; languagesTitle: string; languages: readonly { name: string; detail: string }[] };
  contact: { title: string; /** At the top of a printed copy. */ city: string; body: string; personal: string; github: string; linkedin: string; copy: string; copied: string; copyFailed: string };
}
