"use client";

import Image from "next/image";
import { type MouseEvent, type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { Card, Content } from "@/content/types";
import type { Game } from "@/drive/game";
import type { SignText } from "@/drive/models";
import type { PlaceId } from "@/drive/terrain";
import { NewTab, reveal } from "./ProjectRow";

type Status = "idle" | "loading" | "running" | "paused" | "failed";
/** What a place says: on its sign, and on the card shown next to it. `entry` is where this page tells it in full. */
export type Sign = Card & { sign?: string; year?: string; link?: { href: string; label: string; foreign?: string } | null; entry?: string };

const noSubscription = () => () => {};
const loadGame = () => import("@/drive/game");
const BUTTON = "min-h-11 rounded-full px-2 text-sm font-bold cursor-pointer min-[22rem]:px-2.5 min-[22rem]:text-base min-[24rem]:px-3 sm:px-5";
const START = "min-h-14 rounded-full px-9 text-xl [@media(max-height:30rem)]:min-h-11 [@media(max-height:30rem)]:px-6 [@media(max-height:30rem)]:text-base font-extrabold transition-transform hover:scale-105 active:scale-100 motion-reduce:transition-none";

/** A drivable scene over a still picture. The 3D code is fetched only when the visitor gets close to it. */
export function BuggyDrive({ copy, places }: { copy: Content["drive"]; places: Record<PlaceId, Sign> }) {
  const [status, setStatus] = useState<Status>("idle");
  /** On phones the scene takes more of the screen once it has been driven. Not before: that would move the page under those reading on. */
  const [grown, setGrown] = useState(false);
  /** The opening card goes away for good once somewhere has been visited. */
  const [settled, setSettled] = useState(false);
  const [resting, setResting] = useState(false);
  /** Whether the visitor has driven yet: until then, how to drive stays in view. */
  const [driven, setDriven] = useState(false);
  /** A press or the mouse brings the buttons back for a moment while the scene rests. */
  const [awake, setAwake] = useState(false);
  const dozing = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** When a press on the scene last ended, or 0 if the last press was elsewhere. The scene keeps a press that slides off it. */
  const released = useRef(0);
  const [radio, setRadio] = useState(false);
  const [looking, setLooking] = useState(false);
  const [place, setPlace] = useState<PlaceId | null>(null);
  /** Where on the page a card has led to: the way back to the scene shows there. */
  const [trail, setTrail] = useState<Element | null>(null);
  const [problem, setProblem] = useState<"download" | "graphics">("graphics");
  // A canvas that lost its graphics cannot be used again, so every failure gets a new one.
  const [attempt, setAttempt] = useState(0);
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const instead = useRef<HTMLAnchorElement>(null);
  const game = useRef<Game | null>(null);
  const message = useRef<HTMLDivElement>(null);
  const starting = useRef(false);
  /** Whether the visitor is at the scene, and not reading further down, when its state changes. */
  const wasHere = useRef(false);

  useEffect(() => {
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
        // A failed preload is not an error yet: pressing the button tries again.
        if (!connection?.saveData) loadGame().catch(() => {});
      },
      { rootMargin: "300px" },
    );
    // Only for those who are using the page: on a tall screen the scene is close from the start.
    const signs = ["scroll", "pointerdown", "keydown"] as const;
    const wait = new AbortController();
    const watch = () => {
      wait.abort();
      near.observe(stage.current!);
    };
    if (window.scrollY > 0) watch();
    else for (const sign of signs) window.addEventListener(sign, watch, { passive: true, signal: wait.signal });
    return () => {
      wait.abort();
      near.disconnect();
      clearTimeout(dozing.current);
      game.current?.dispose();
      game.current = null;
    };
  }, []);

  // Focus follows the state: onto the scene while driving, back onto the button when stopped.
  useEffect(() => {
    if (!wasHere.current) return;
    if (status === "running") {
      // Brings the controls out from under the header when the stage was only partly on screen.
      stage.current?.scrollIntoView({ block: "nearest" });
      canvas.current?.focus({ preventScroll: true });
    }
    if (status === "paused" || status === "failed") (instead.current ?? button.current)?.focus({ preventScroll: true });
  }, [status]);

  async function start() {
    if (starting.current) return;
    wasHere.current = true;
    setTrail(null);
    if (!game.current) {
      starting.current = true;
      setStatus("loading");
      const loaded = await Promise.all([loadGame(), document.fonts.ready]).catch(() => null);
      starting.current = false;
      if (!canvas.current) return;
      if (!loaded) return fail("download");
      const [{ createGame }] = loaded;
      try {
        game.current = createGame(canvas.current, {
          signs: Object.fromEntries(Object.entries(places).flatMap(([id, { sign, year }]) => (sign ? [[id, { text: sign, year }]] : []))) as Partial<Record<PlaceId, SignText>>,
          fontFamily: getComputedStyle(canvas.current).fontFamily,
          calm: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
          covered: () => message.current && { left: message.current.parentElement!.offsetLeft, top: message.current.parentElement!.offsetTop + message.current.offsetTop, width: message.current.offsetWidth, height: message.current.offsetHeight },
          onPlace: (next) => {
            setPlace(next);
            if (next) setSettled(true);
          },
          onRest: (next) => {
            setResting(next);
            if (next && underMouse()) stayUp();
          },
          onDrive: () => setDriven(true),
          onLost: () => fail("graphics"),
        });
      } catch {
        return fail("graphics");
      }
      // A slow download may end after the visitor has moved on: the scene then waits for them.
      const { top, bottom } = stage.current!.getBoundingClientRect();
      const focused = document.activeElement;
      wasHere.current = bottom > 0 && top < window.innerHeight && (focused === document.body || stage.current!.contains(focused));
      if (!wasHere.current) return setStatus("paused");
    }
    game.current.start();
    setGrown(true);
    setStatus("running");
  }

  function stop() {
    wasHere.current = true;
    game.current?.stop();
    setStatus("paused");
  }

  /** Off to read about what the card shows: the drive waits, and the focus goes along. */
  function leave(event: MouseEvent<HTMLAnchorElement>) {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    game.current?.stop();
    wasHere.current = false;
    const { hash } = event.currentTarget;
    reveal(hash);
    setTrail(document.querySelector(`${hash} [data-back]`));
    // Later, since pausing takes this link away before the browser has followed it.
    setTimeout(() => setStatus("paused"));
  }

  /** The browser follows the link first, since starting takes it away. */
  function comeBack(event: MouseEvent<HTMLAnchorElement>) {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    setTimeout(start);
  }

  function fail(reason: typeof problem) {
    wasHere.current = !!stage.current?.contains(document.activeElement);
    game.current?.dispose();
    game.current = null;
    setProblem(reason);
    setAttempt((count) => count + 1);
    setPlace(null);
    setSettled(false);
    setDriven(false);
    setResting(false);
    setRadio(false);
    setLooking(false);
    setStatus("failed");
  }

  function reset() {
    game.current?.reset();
    game.current?.setLook(false);
    setLooking(false);
    setPlace(null);
    setSettled(false);
    setDriven(false);
    start();
  }

  function toggleRadio() {
    try {
      game.current?.setRadio(!radio);
      setRadio(!radio);
    } catch {
      // No sound on this device: the button simply stays off.
    }
    canvas.current?.focus({ preventScroll: true });
  }

  function toggleLook() {
    game.current?.setLook(!looking);
    setLooking(!looking);
    canvas.current?.focus({ preventScroll: true });
  }

  /** Whether a mouse is on one of the buttons that fade. A finger leaves nothing there, though browsers may say so. */
  const underMouse = () => window.matchMedia("(hover: hover)").matches && !!stage.current?.querySelector("[data-fades]:hover");

  /** Keeps the buttons up for a moment, and for as long as the mouse is on them. */
  function stayUp() {
    clearTimeout(dozing.current);
    setAwake(true);
    dozing.current = setTimeout(() => (underMouse() ? stayUp() : setAwake(false)), 4000);
  }

  const running = status === "running";
  const card: (Card & Partial<Sign>) | null = place ? places[place] : settled ? null : copy.hint;
  // A card with links stays out of the bottom 14%, where pressing the scene reverses (see game.ts). On phones it goes to the top, to leave the buggy in view.
  // Little covers the sunset: the way out, a card with a link to follow, and how to drive for those who have not yet.
  const away = resting && !awake;
  const fade = (gone: boolean) => `transition-opacity motion-reduce:transition-none ${gone ? "opacity-0 duration-1000" : "duration-200"}`;
  /** Buttons out of sight take no presses, but the keyboard still finds them. */
  const extra = (gone: boolean) => `${fade(gone)} ${gone ? "pointer-events-none focus-within:pointer-events-auto focus-within:opacity-100" : "pointer-events-auto"}`;
  /** Once driving, the opening card shrinks to the controls, to leave room on a phone. Looking around has its own. */
  const opening = !place && !settled;
  const brief = opening && driven;
  const help = (
    <>
      <span className="pointer-coarse:hidden">{copy.help.keys}{running && ` ${copy.help.stop.keys}`}</span>
      <span className="hidden pointer-coarse:inline">{copy.help.touch}{running && ` ${copy.help.stop.touch}`}</span>
    </>
  );

  return (
    <div
      ref={stage}
      id="buggy"
      data-drive={status}
      data-resting={resting}
      onPointerDownCapture={() => resting && stayUp()}
      onPointerUpCapture={(event) => {
        released.current = event.target === canvas.current ? event.timeStamp : 0;
      }}
      onPointerMove={(event) => resting && event.pointerType === "mouse" && stayUp()}
      onClickCapture={(event) => {
        // A press on the scene must not also click a button that came back under the finger.
        // Only its own click is dropped: screen readers may click with no press at all.
        const own = released.current > 0 && event.timeStamp - released.current < 500;
        if (event.detail && own && event.target !== canvas.current) event.stopPropagation();
      }}
      onKeyDown={(event) => running && event.key === "Escape" && stop()}
      className={`relative h-[min(76svh,46rem)] ${grown ? "" : "max-sm:h-[60svh]"} min-h-[min(26rem,calc(100svh-6rem))] [@media(max-height:30rem)]:h-[calc(100svh-1rem)] overflow-hidden bg-lagoon text-petrol`}
    >
      <canvas
        key={attempt}
        ref={canvas}
        tabIndex={running ? 0 : -1}
        role="application"
        aria-label={copy.canvasLabel}
        aria-hidden={!running}
        className={`absolute inset-0 h-full w-full select-none outline-offset-[-6px] ${running ? "cursor-grab touch-none active:cursor-grabbing" : ""}`}
      />

      {status !== "running" && status !== "paused" && (
        <Image src="/beach.webp" alt={copy.posterAlt} fill sizes="(max-aspect-ratio: 16/9) 140vh, 100vw" className="object-cover" />
      )}

      <noscript>
        <p className="absolute inset-x-6 bottom-10 mx-auto max-w-[34rem] rounded-2xl bg-foam px-6 py-4 text-lg">{copy.noScript}</p>
      </noscript>

      {!running && (
        <div data-demo className={`absolute inset-0 flex flex-col items-center p-6 pb-10 sm:pb-14 ${status === "idle" || status === "loading" ? "start-spot" : `justify-end-safe overflow-y-auto ${status === "paused" ? "bg-petrol/45" : ""}`} ${hydrated ? "" : "invisible"}`}>
          {status === "failed" && (
            <p role="alert" className="mb-4 max-w-[34rem] rounded-2xl bg-foam px-6 py-4 text-lg">
              {problem === "download" ? copy.offline : copy.failed}
            </p>
          )}
          {status === "paused" && <p id="drive-help" className="mb-4 max-w-[34rem] rounded-2xl bg-foam px-6 py-4 [@media(max-height:30rem)]:text-sm">{help}</p>}
          <p role="status" className="sr-only">{status === "loading" ? copy.loading : ""}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {status === "failed" && problem === "graphics" && <a ref={instead} href="#projects" className={`${START} dark-pill flex items-center`}>{copy.instead}</a>}
            <button
              ref={button}
              type="button"
              onClick={start}
              aria-disabled={status === "loading"}
              aria-describedby={status === "paused" ? "drive-help" : undefined}
              className={`${START} relative overflow-hidden cursor-pointer ${status === "failed" && problem === "graphics" ? "light-pill" : "dark-pill"}`}
            >
              {{ idle: copy.start, loading: copy.loading, running: "", paused: copy.resume, failed: copy.retry }[status]}
              {status === "loading" && <span aria-hidden="true" className="loading-bar" />}
            </button>
          </div>
          {status === "paused" && (
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <a href="#projects" className={`${BUTTON} light-pill flex items-center`}>{copy.instead}</a>
              <button type="button" onClick={reset} className={`${BUTTON} light-pill`}>{copy.reset}</button>
            </div>
          )}
        </div>
      )}

      {running && (
        <>
          <div className={`pointer-events-none absolute inset-x-4 top-4 flex items-start justify-between gap-x-1.5 sm:inset-x-6 sm:top-6`}>
            <button type="button" onClick={stop} className={`${BUTTON} dark-pill pointer-events-auto hover:underline`}>{copy.stop}</button>
            <div className="flex gap-1.5 sm:gap-2">
              <ToggleButton label={copy.radio} on={radio} onClick={toggleRadio} className={extra(away)}>
                <path d="M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm10-2a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z" />
              </ToggleButton>
              {/* The only way back to driving by hand, so it stays while it is on. */}
              <ToggleButton label={copy.look} on={looking} onClick={toggleLook} className={extra(away && !looking)}>
                <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Zm12.3 0a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0Z" />
              </ToggleButton>
            </div>
          </div>
          <div role="status" className={`${fade(away && driven && !card?.link && !card?.entry)} pointer-events-none absolute left-4 max-w-[min(24rem,calc(100%-2rem))] sm:left-6 ${card?.entry || card?.link ? "top-[4.5rem] sm:bottom-[14%] sm:top-auto [@media(max-height:30rem)]:bottom-[14%] [@media(max-height:30rem)]:top-auto" : "bottom-4 sm:bottom-6 [@media(max-height:30rem)]:bottom-2"} [@media(max-height:30rem)]:max-w-[calc(100%-2rem)] [@media(max-height:35rem)]:text-sm`}>
            {looking && <p className="mb-2 w-fit rounded-2xl bg-petrol px-4 py-2 font-semibold text-foam">
                <span className="pointer-coarse:hidden">{copy.looking.keys}</span>
                <span className="hidden pointer-coarse:inline">{copy.looking.touch}</span>
              </p>}
            {card && !(opening && looking) && <div ref={message} key={card.title + card.body} className={`drive-card w-fit rounded-2xl bg-foam px-5 py-4 [@media(max-height:35rem)]:py-2 ${looking ? "max-sm:hidden [@media(max-height:40rem)]:hidden" : ""}`}>
              {!brief && (
                <div className={opening ? "[@media(max-height:40rem)]:hidden" : undefined}>
                  <p className="text-xl font-extrabold tracking-tight">
                    {card.title}{" "}
                    {card.year && <span className="ml-3 text-base font-semibold text-petrol-soft">{card.year}</span>}
                  </p>
                  {/* On phones there is little room beside the project, and its text is a tap away. */}
                  <p className={`mt-1 leading-snug ${card.year ? "max-sm:hidden" : ""}`}>{card.body}</p>
                </div>
              )}
              {opening && <p className={`leading-snug ${brief ? "" : "mt-2 [@media(max-height:40rem)]:mt-0"}`}>{help}</p>}
              {(card.entry || card.link) && (
                <p className="-mb-3 flex flex-wrap gap-x-6 [@media(max-height:35rem)]:-mb-2">
                  {card.entry && <a className="link pointer-events-auto flex min-h-11 items-center font-bold" href={card.entry} onClick={leave}>{copy.read}</a>}
                  {card.link && (
                    <a className="link pointer-events-auto flex min-h-11 items-center font-bold" href={card.link.href} target="_blank" rel="noopener">
                      <span>
                        {card.link.label}
                        {card.link.foreign && <span className="font-normal"> ({card.link.foreign})</span>}
                        <NewTab label={copy.newTab} />
                      </span>
                    </a>
                  )}
                </p>
              )}
            </div>}
          </div>
        </>
      )}

      {trail && status === "paused" && createPortal(
        <a href="#buggy" onClick={comeBack} className="link flex min-h-11 w-fit items-center font-bold">{copy.back}</a>,
        trail,
      )}
    </div>
  );
}

function ToggleButton({ label, on, onClick, children, className }: { label: string; on: boolean; onClick: () => void; children: ReactNode; className: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-fades
      aria-pressed={on}
      className={`${className} flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-full px-2 text-sm font-bold min-[22rem]:px-2.5 min-[22rem]:text-base min-[24rem]:px-3 sm:px-4 ${on ? "on-pill" : "light-pill"}`}
    >
      {on && <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full bg-current" />}
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6 max-sm:hidden" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
      {label}
    </button>
  );
}
