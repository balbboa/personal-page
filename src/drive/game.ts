import { clamp } from "./terrain";
import { createRadio, type Radio } from "./radio";
import { createWorld, type WorldOptions } from "./world";

const KEYS: Record<string, "forward" | "back" | "left" | "right"> = {
  ArrowUp: "forward", KeyW: "forward",
  ArrowDown: "back", KeyS: "back",
  ArrowLeft: "left", KeyA: "left",
  ArrowRight: "right", KeyD: "right",
};
/** Q and E turn the camera, for those who do not use a pointer. */
const LOOK: Record<string, number> = { KeyQ: -1, KeyE: 1 };
const MAX_STEP = 1 / 60;

export interface GameOptions extends WorldOptions {
  /** The browser took the graphics away. */
  onLost: () => void;
}

/** Input, frame loop and quality around the world. Runs only while started and on screen. */
export function createGame(canvas: HTMLCanvasElement, options: GameOptions) {
  const world = createWorld(canvas, options);
  const pressed = new Set<string>();
  const looks = new Set<string>();
  const pointer = { id: -1, x: 0, y: 0 };
  /** The finger or mouse drag that turns the camera. */
  const viewer = { id: -1, x: 0, y: 0 };
  let lookMode = false;
  let radio: Radio | null = null;
  let radioOn = false;
  let tuned = 0;
  let running = false;
  let visible = true;
  let frame = 0;
  let last = 0;

  // Quality drops a level when frames stay slow, and never goes back up, so it cannot flicker.
  const ratios = [Math.min(window.devicePixelRatio || 1, 1.75), 1, 0.75];
  let level = 0;
  let slowFrames = 0;

  const resize = () => {
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    world.resize(canvas.clientWidth, canvas.clientHeight, ratios[level]);
    world.render();
  };

  const controls = () => {
    if (pointer.id >= 0) return { throttle: pointer.y > 0.86 ? -1 : 1, steer: Math.sign(pointer.x) * Math.abs(pointer.x) ** 1.4 };
    const has = (key: string) => Number(pressed.has(key));
    return { throttle: has("forward") - has("back"), steer: has("right") - has("left") };
  };

  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    const elapsed = last ? now - last : 0;
    last = now;
    // Long gaps (a background tab, a stall) are cut short instead of simulated.
    const dt = Math.min(0.05, elapsed / 1000);
    const steps = Math.ceil(dt / MAX_STEP);
    for (let i = 0; i < steps; i++) world.step(dt / steps, controls(), Math.min(1, elapsed / 1000) / steps);
    for (const key of looks) world.look(LOOK[key] * 1.7 * dt, 0);
    if (radio && radioOn && now - tuned > 400) {
      tuned = now;
      radio.tune(world.mood());
    }
    world.render();
    slowFrames = elapsed > 24 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
    if (slowFrames > 30 && level < ratios.length - 1) {
      level++;
      slowFrames = 0;
      if (level === ratios.length - 1) world.setShadows(false);
      resize();
    }
  };

  const update = () => {
    const shouldRun = running && visible && !document.hidden;
    if (shouldRun === frame > 0) return;
    cancelAnimationFrame(frame);
    frame = last = 0;
    if (shouldRun) frame = requestAnimationFrame(loop);
    else release();
    playRadio(shouldRun);
  };
  const release = () => {
    pressed.clear();
    looks.clear();
    pointer.id = viewer.id = -1;
  };
  /** The radio stops with the scene, so it never plays over the rest of the page. */
  const playRadio = (on: boolean) => {
    if (on && radioOn) radio?.play();
    else radio?.pause();
  };

  const aim = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    pointer.x = clamp((event.clientX - box.left - box.width / 2) / (Math.min(box.width, 900) * 0.32), -1, 1);
    pointer.y = (event.clientY - box.top) / box.height;
  };

  const abort = new AbortController();
  const { signal } = abort;
  canvas.addEventListener("keydown", (event) => {
    if (!running || event.ctrlKey || event.metaKey || event.altKey) return;
    // Space would scroll the page away from under the buggy.
    if (event.code === "Space") event.preventDefault();
    if (event.code in LOOK) looks.add(event.code);
    const key = KEYS[event.code];
    if (!key) return;
    pressed.add(key);
    event.preventDefault();
  }, { signal });
  canvas.addEventListener("keyup", (event) => {
    pressed.delete(KEYS[event.code]);
    looks.delete(event.code);
  }, { signal });
  canvas.addEventListener("blur", release, { signal });
  canvas.addEventListener("pointerdown", (event) => {
    if (!running || event.button === 1) return;
    // A second finger, the right button, or a drag while the keys drive turns the camera instead.
    if (lookMode || event.button === 2 || pointer.id >= 0 || pressed.size) {
      if (viewer.id >= 0) return;
      canvas.setPointerCapture(event.pointerId);
      Object.assign(viewer, { id: event.pointerId, x: event.clientX, y: event.clientY });
      return;
    }
    canvas.setPointerCapture(event.pointerId);
    pointer.id = event.pointerId;
    aim(event);
  }, { signal });
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerId === pointer.id) aim(event);
    if (event.pointerId !== viewer.id) return;
    world.look((viewer.x - event.clientX) * 0.006, (event.clientY - viewer.y) * 0.004);
    Object.assign(viewer, { x: event.clientX, y: event.clientY });
  }, { signal });
  canvas.addEventListener("contextmenu", (event) => running && event.preventDefault(), { signal });
  for (const type of ["pointerup", "pointercancel"] as const) {
    canvas.addEventListener(type, (event) => {
      if (event.pointerId === pointer.id) pointer.id = -1;
      if (event.pointerId === viewer.id) viewer.id = -1;
    }, { signal });
  }
  canvas.addEventListener("webglcontextlost", () => options.onLost(), { signal });
  document.addEventListener("visibilitychange", update, { signal });
  const sizes = new ResizeObserver(resize);
  sizes.observe(canvas);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  });
  visibility.observe(canvas);
  resize();

  return {
    start() {
      running = true;
      update();
    },
    stop() {
      running = false;
      update();
    },
    /** With this on, dragging looks around instead of driving. */
    setLook(on: boolean) {
      lookMode = on;
      release();
    },
    /** Must follow a click: browsers only allow sound then. */
    setRadio(on: boolean) {
      radioOn = on;
      if (on) radio ??= createRadio();
      if (on) radio?.tune(world.mood());
      playRadio(running);
    },
    reset() {
      world.reset();
      world.render();
    },
    dispose() {
      running = false;
      cancelAnimationFrame(frame);
      abort.abort();
      sizes.disconnect();
      visibility.disconnect();
      radio?.dispose();
      world.dispose();
    },
  };
}

export type Game = ReturnType<typeof createGame>;
