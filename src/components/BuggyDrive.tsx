"use client";

import Image from "next/image";
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Card, Content } from "@/content/types";
import type { Game } from "@/drive/game";
import type { SignText } from "@/drive/models";
import type { PlaceId } from "@/drive/terrain";

type Status = "idle" | "loading" | "running" | "paused" | "failed";
/** What a place says: on its sign, and on the card shown next to it. */
export type Sign = Card & { sign?: string; year?: string; link?: { href: string; label: string } | null };

const noSubscription = () => () => {};
const loadGame = () => import("@/drive/game");
const BUTTON = "min-h-11 rounded-full px-4 font-bold cursor-pointer sm:px-5";

/** A drivable scene over a still picture. The 3D code is fetched only when the visitor gets close to it. */
export function BuggyDrive({ copy, places }: { copy: Content["drive"]; places: Record<PlaceId, Sign> }) {
  const [status, setStatus] = useState<Status>("idle");
  /** The opening card goes away for good once somewhere has been visited. */
  const [settled, setSettled] = useState(false);
  const [resting, setResting] = useState(false);
  const [radio, setRadio] = useState(false);
  const [looking, setLooking] = useState(false);
  const [place, setPlace] = useState<PlaceId | null>(null);
  const [problem, setProblem] = useState<"download" | "graphics">("graphics");
  // A canvas that lost its graphics cannot be used again, so every failure gets a new one.
  const [attempt, setAttempt] = useState(0);
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const game = useRef<Game | null>(null);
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
    near.observe(stage.current!);
    return () => {
      near.disconnect();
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
    if (status === "paused" || status === "failed") button.current?.focus({ preventScroll: true });
  }, [status]);

  async function start() {
    if (starting.current) return;
    wasHere.current = true;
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
          onPlace: (next) => {
            setPlace(next);
            if (next) setSettled(true);
          },
          onRest: setResting,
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
    setStatus("running");
  }

  function stop() {
    wasHere.current = true;
    game.current?.stop();
    setStatus("paused");
  }

  function fail(reason: typeof problem) {
    wasHere.current = !!stage.current?.contains(document.activeElement);
    game.current?.dispose();
    game.current = null;
    setProblem(reason);
    setAttempt((count) => count + 1);
    setPlace(null);
    setSettled(false);
    setResting(false);
    setRadio(false);
    setLooking(false);
    setStatus("failed");
  }

  function reset() {
    game.current?.reset();
    setPlace(null);
    setSettled(false);
    canvas.current?.focus({ preventScroll: true });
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

  const running = status === "running";
  const card: (Card & Partial<Sign>) | null = place ? places[place] : settled ? null : copy.hint;
  // Nothing covers the sunset, except a card with a link to follow. The buttons come back for a pointer or the keyboard.
  const fade = (away: boolean) => `transition-opacity duration-1000 motion-reduce:transition-none ${away ? "opacity-0" : ""}`;

  return (
    <div
      ref={stage}
      data-drive={status}
      data-resting={resting}
      onKeyDown={(event) => running && event.key === "Escape" && stop()}
      className="relative h-[min(76svh,46rem)] min-h-[min(26rem,calc(100svh-5.5rem))] overflow-hidden bg-lagoon text-petrol"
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

      {!running && (
        <div data-demo className={`absolute inset-0 flex flex-col items-center justify-end p-6 pb-10 sm:pb-14 ${status === "paused" ? "bg-petrol/45" : ""} ${hydrated ? "" : "invisible"}`}>
          {status === "failed" && (
            <p role="alert" className="mb-4 max-w-[34rem] rounded-2xl bg-foam px-6 py-4 text-lg">
              {problem === "download" ? copy.offline : copy.failed}
            </p>
          )}
          <button
            ref={button}
            type="button"
            onClick={start}
            aria-disabled={status === "loading"}
            className="dark-pill min-h-14 cursor-pointer rounded-full px-9 text-xl font-extrabold transition-transform hover:scale-105 active:scale-100 motion-reduce:transition-none"
          >
            {{ idle: copy.start, loading: copy.loading, running: "", paused: copy.resume, failed: copy.retry }[status]}
          </button>
        </div>
      )}

      {running && (
        <>
          <div className={`${fade(resting)} focus-within:opacity-100 hover:opacity-100 pointer-events-none absolute inset-x-4 top-4 flex flex-wrap items-start justify-between gap-x-2 gap-y-2 sm:inset-x-6 sm:top-6`}>
            <div className="pointer-events-auto flex gap-2">
              <button type="button" onClick={stop} className={`${BUTTON} dark-pill`}>{copy.stop}</button>
              <button type="button" onClick={reset} className={`${BUTTON} bg-foam`}>{copy.reset}</button>
            </div>
            <div className="pointer-events-auto ml-auto flex gap-2">
              <ToggleButton label={copy.radio} on={radio} onClick={toggleRadio}>
                <path d="M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Zm10-2a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z" />
              </ToggleButton>
              <ToggleButton label={copy.look} on={looking} onClick={toggleLook}>
                <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Zm12.3 0a2.8 2.8 0 1 1-5.6 0 2.8 2.8 0 0 1 5.6 0Z" />
              </ToggleButton>
            </div>
          </div>
          <div role="status" className={`${fade(resting && !card?.link)} pointer-events-none absolute bottom-4 left-4 max-w-[min(24rem,calc(100%-2rem))] sm:bottom-6 sm:left-6 [@media(max-height:30rem)]:max-w-56 [@media(max-height:30rem)]:text-sm`}>
            {card && <div key={card.title + card.body} className="drive-card rounded-2xl bg-foam px-5 py-4">
              <p className="text-xl font-extrabold tracking-tight">
                {card.title}
                {card.year && <span className="ml-3 text-base font-semibold text-petrol-soft">{card.year}</span>}
              </p>
              <p className="mt-1 leading-snug">{card.body}</p>
              {card.link && (
                <a className="link pointer-events-auto flex min-h-11 w-fit items-center font-bold" href={card.link.href} target="_blank" rel="noopener">
                  {card.link.label}
                </a>
              )}
            </div>}
          </div>
        </>
      )}
    </div>
  );
}

/** An icon on phones, with its name beside it where there is room. */
function ToggleButton({ label, on, onClick, children }: { label: string; on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-full font-bold sm:px-4 ${on ? "dark-pill" : "bg-foam"}`}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {children}
      </svg>
      <span className="max-sm:sr-only">{label}</span>
    </button>
  );
}
