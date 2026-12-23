import { Frustum, InstancedMesh, Matrix4, Mesh, Sprite, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import { groundHeight, isProject, laneX, PLACES, shoreX, START, WATER, WORLD, type PlaceId } from "./terrain";
import { buildScenery } from "./scenery";
import { createWorld, type WorldOptions } from "./world";

// The physics is real; only what needs a browser is replaced.
vi.mock("three", async (original) => ({
  ...(await original<typeof import("three")>()),
  WebGLRenderer: class {
    shadowMap = {};
    render() {}
    setPixelRatio() {}
    setSize() {}
    dispose() {}
  },
}));
const context = new Proxy({}, {
  get: (_, key) => (key === "measureText" ? (text: string) => ({ width: text.length * 24 }) : key === "createRadialGradient" ? () => ({ addColorStop() {} }) : () => {}),
  set: () => true,
});
vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
vi.stubGlobal("Path2D", class {});

function drive() {
  const seen = { place: null as PlaceId | null, resting: false, drives: 0 };
  const world = createWorld({} as HTMLCanvasElement, {
    signs: Object.fromEntries(PLACES.map(({ id }) => [id, { text: "Novas Transportadoras", year: "2026" }])) as WorldOptions["signs"],
    fontFamily: "serif",
    calm: false,
    onPlace: (place) => (seen.place = place),
    onRest: (resting) => (seen.resting = resting),
    onDrive: () => seen.drives++,
  });
  /** Steers towards a point until `done`, or gives up after some seconds. */
  const goTo = (x: number, z: number, seconds: number, done: () => boolean = () => false) => {
    for (let i = 0; i < seconds * 60 && !done(); i++) {
      const at = world.where();
      const turn = Math.atan2(x - at.x, z - at.z) - at.heading;
      const off = Math.atan2(Math.sin(turn), Math.cos(turn));
      world.step(1 / 60, { throttle: Math.abs(off) > 1.2 ? 0.5 : 0.85, steer: Math.max(-1, Math.min(1, -off * 2.5)) });
    }
    return done();
  };
  const near = (x: number, z: number) => () => Math.hypot(world.where().x - x, world.where().z - z) < 4;
  return { world, seen, goTo, near };
}

describe("driving", () => {
  it("passes every project on the way up the beach, from the oldest to the newest", () => {
    const { world, seen, goTo } = drive();
    const met: PlaceId[] = [];
    for (let z = START.z - 8; z > -56; z -= 6) {
      goTo(laneX(z), z, 5, () => {
        if (seen.place && !met.includes(seen.place)) met.push(seen.place);
        return world.where().z < z + 3;
      });
    }
    expect(met.filter(isProject)).toEqual(PLACES.map(({ id }) => id).filter(isProject).toReversed());
  });

  it.each([["a phone", 360, 562, 112], ["a phone held sideways", 740, 272, 60], ["a desktop", 1440, 684, 68]])("names at most three places at once on %s, whole and apart", (_, width, height, buttons) => {
    const { world, seen, goTo } = drive();
    world.resize(width, height, 1);
    let most = 0;
    for (let z = START.z - 8; z > -56; z -= 2) {
      goTo(laneX(z), z, 5, () => world.where().z < z + 3);
      const names: { x: number; y: number; w: number; h: number }[] = [];
      world.scene.traverse((object) => {
        if (!(object instanceof Sprite) || !object.visible) return;
        object.updateMatrixWorld();
        const view = new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(world.camera.projectionMatrix, world.camera.matrixWorldInverse));
        expect(!object.frustumCulled || view.intersectsSprite(object), "a name that takes a place is drawn").toBe(true);
        const { x, y } = object.position.clone().project(world.camera) as Vector3;
        const w = (object.scale.x * world.camera.projectionMatrix.elements[0] * width) / 4;
        const h = (object.scale.y * world.camera.projectionMatrix.elements[5] * height) / 4;
        names.push({ x: ((x + 1) * width) / 2 + (0.5 - object.center.x) * 2 * w, y: ((1 - y) * height) / 2 - (0.5 - object.center.y) * 2 * h, w, h });
      });
      most = Math.max(most, names.length);
      expect(names.length).toBeLessThanOrEqual(3);
      for (const [i, { x, y, w, h }] of names.entries()) {
        expect(x - w).toBeGreaterThanOrEqual(0);
        expect(x + w).toBeLessThanOrEqual(width);
        expect(y - h).toBeGreaterThan(buttons);
        expect(2 * h).toBeGreaterThan(25);
        for (const other of names.slice(i + 1)) expect(Math.abs(other.x - x) > other.w + w - 0.01 || Math.abs(other.y - y) > other.h + h - 0.01).toBe(true);
      }
    }
    expect(most).toBeGreaterThan(1);
    expect(seen.drives).toBe(1);
  });

  it("climbs Morro do Careca, and comes down on the beach behind it", () => {
    const { world, goTo, near } = drive();
    goTo(laneX(20), 20, 12, near(laneX(20), 20));
    goTo(12, -50, 12, near(12, -50));
    let highest = -Infinity;
    expect(goTo(12, -160, 40, () => {
      highest = Math.max(highest, world.where().y);
      return world.where().z < -140;
    })).toBe(true);
    expect(highest).toBeGreaterThan(40);
    // And back over it.
    expect(goTo(12, -40, 40, () => world.where().z > -56)).toBe(true);
  });

  it("becomes a boat to reach Dubai and a buggy again on the sand", () => {
    const { world, seen, goTo } = drive();
    expect(world.where().boat).toBe(0);
    const { x, z } = PLACES.find((place) => place.id === "dubai")!;
    goTo(-70, 60, 14, () => world.where().x < -62);
    expect(goTo(x, z, 30, () => seen.place === "dubai")).toBe(true);
    expect(world.where().boat).toBeGreaterThan(0.95);
    const ashore = () => groundHeight(world.where().x, world.where().z) > WATER + 0.7;
    expect(goTo(shoreX(-22) + 16, -22, 25, ashore)).toBe(true);
    for (let i = 0; i < 120; i++) world.step(1 / 60, { throttle: 0, steer: 0 });
    expect(world.where().boat).toBeLessThan(0.05);
  });

  it("rests into a starry night when left alone, sooner by the fire, and wakes up when driven", () => {
    const { world, seen, goTo, near } = drive();
    const wait = (seconds: number, throttle = 0) => {
      for (let i = 0; i < seconds * 60; i++) world.step(1 / 60, { throttle, steer: 0 });
    };
    // Long enough to read the opening card.
    expect(seen.drives).toBe(0);
    wait(14);
    expect(seen.resting).toBe(false);
    wait(2);
    expect(seen.resting).toBe(true);
    wait(10);
    const onTheBeach = world.mood().evening;
    expect(onTheBeach).toBeGreaterThan(0.3);
    expect(onTheBeach).toBeLessThan(0.6);
    wait(20);
    expect(world.mood().evening).toBe(1);
    wait(5, 1);
    expect(seen.resting).toBe(false);
    expect(world.mood().evening).toBe(0);
    goTo(12, -50, 25, near(12, -50));
    expect(goTo(24, -146, 40, () => seen.place === "camp")).toBe(true);
    wait(8 + 8);
    expect(world.mood().evening).toBeGreaterThan(onTheBeach);
  });

  it("looks all the way round without moving the buggy, and back to the road once driving", () => {
    const { world } = drive();
    for (let i = 0; i < 300; i++) world.step(1 / 60, { throttle: 0, steer: 0 });
    const side = () => {
      const { x, z, heading } = world.where();
      const angle = Math.atan2(world.camera.position.x - x, world.camera.position.z - z) - heading;
      return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
    };
    const before = world.where();
    expect(side()).toBeGreaterThan(3);
    for (let i = 0; i < 60; i++) {
      world.look(Math.PI / 60, 0);
      world.step(1 / 60, { throttle: 0, steer: 0 });
    }
    expect(side()).toBeLessThan(0.35);
    expect(world.where().x).toBeCloseTo(before.x, 1);
    for (let i = 0; i < 300; i++) world.step(1 / 60, { throttle: 1, steer: 0 });
    expect(side()).toBeGreaterThan(2.9);
  });

  it("is carried to the beach by the waves when left floating in them", () => {
    const { world, goTo } = drive();
    goTo(-90, 40, 20, () => world.where().x < shoreX(world.where().z) - 20);
    const off = () => shoreX(world.where().z) - world.where().x;
    const speed = () => {
      const { x, z } = world.where();
      world.step(1 / 60, { throttle: -0.8, steer: 0 });
      return Math.hypot(world.where().x - x, world.where().z - z) * 60;
    };
    for (let i = 0; i < 300 && speed() > 3; i++);
    const start = off();
    for (let i = 0; i < 60 * 16; i++) world.step(1 / 60, { throttle: 0, steer: 0 });
    expect(start).toBeGreaterThan(20);
    expect(off()).toBeLessThan(start - 8);
  });

  it("has nothing solid standing where the buggy is turned back", () => {
    for (const { x, z, radius } of buildScenery().solids) expect(Math.hypot(x - WORLD.x, z - WORLD.z) + radius).toBeLessThan(WORLD.radius - 34);
  });

  it.each([["the sea", -1, 0], ["the village", 1, 0.35], ["the start", 0.1, 1], ["the far dunes", 0.15, -1]])("curves back at the edge by %s without stopping, even at full speed", (_, dx, dz) => {
    const { world } = drive();
    const out = () => Math.hypot(world.where().x - WORLD.x, world.where().z - WORLD.z);
    const reach = Math.hypot(dx, dz);
    // Held on an outward course for a minute: the visitor keeps pushing against the edge.
    let [furthest, slowest, turns, before] = [0, Infinity, 0, world.where()];
    for (let i = 0; i < 60 * 60; i++) {
      const at = world.where();
      const off = Math.atan2(dx / reach, dz / reach) - at.heading;
      const steer = out() > WORLD.radius - 40 ? 0 : Math.max(-1, Math.min(1, -Math.atan2(Math.sin(off), Math.cos(off)) * 2.5));
      world.step(1 / 60, { throttle: 1, steer });
      const now = world.where();
      furthest = Math.max(furthest, out());
      if (out() > WORLD.radius - 25) {
        slowest = Math.min(slowest, Math.hypot(now.x - before.x, now.z - before.z) * 60);
        turns++;
      }
      before = now;
    }
    expect(turns).toBeGreaterThan(0);
    expect(furthest).toBeLessThan(WORLD.radius - 1);
    expect(slowest).toBeGreaterThan(4);
  });

  it("starts over from the sea as it did the first time", () => {
    const { world, goTo } = drive();
    goTo(-90, 110, 8);
    expect(world.where().boat).toBeGreaterThan(0.95);
    world.reset();
    expect(world.where()).toMatchObject({ x: START.x, z: START.z, boat: 0 });
    expect(world.camera.fov).toBe(52);
  });

  it("gives back the graphics memory it took", () => {
    const { world } = drive();
    const held = new Set<{ addEventListener: (type: "dispose", listener: () => void) => void }>();
    world.scene.traverse((object) => {
      if (object instanceof InstancedMesh) held.add(object);
      const { material } = object as Mesh;
      if (material && "map" in material && material.map) held.add(material.map as never);
    });
    let freed = 0;
    for (const one of held) one.addEventListener("dispose", () => freed++);
    world.dispose();
    expect(held.size).toBeGreaterThan(13);
    expect(freed).toBe(held.size);
  });
});
