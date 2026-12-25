import { Frustum, InstancedMesh, type Material, Matrix4, Mesh, Sprite, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";
import { groundHeight, isProject, laneX, placeNear, placeOf, PLACES, shoreX, START, WATER, WORLD, type PlaceId } from "./terrain";
import { buildScenery } from "./scenery";
import { en } from "@/content/en";
import { pt } from "@/content/pt";
import { buildDolphins } from "./dolphins";
import { buildFamily } from "./family";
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

function drive({ calm = false, covered }: Pick<WorldOptions, "covered"> & { calm?: boolean } = {}) {
  const seen = { place: null as PlaceId | null, resting: false, drives: 0 };
  const world = createWorld({} as HTMLCanvasElement, {
    signs: Object.fromEntries(PLACES.map(({ id }) => [id, { text: "Novas Transportadoras", year: "2026" }])) as WorldOptions["signs"],
    fontFamily: "serif",
    calm,
    covered,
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

  it.each([
    ["a phone", 360, 562, 112, null],
    ["a phone with a card open", 390, 641, 112, { left: 16, top: 72, width: 300, height: 112 }],
    ["a phone held sideways", 740, 272, 60, null],
    ["a desktop with a card open", 1440, 684, 68, { left: 24, top: 440, width: 384, height: 150 }],
  ])("names at most three places at once on %s, whole and apart", (_, width, height, buttons, card) => {
    const { world, seen, goTo } = drive({ covered: () => card });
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
        if (card) expect(x + w <= card.left + 0.01 || x - w >= card.left + card.width - 0.01 || y + h <= card.top + 0.01 || y - h >= card.top + card.height - 0.01, "clear of the card").toBe(true);
        for (const other of names.slice(i + 1)) expect(Math.abs(other.x - x) > other.w + w - 0.01 || Math.abs(other.y - y) > other.h + h - 0.01).toBe(true);
      }
    }
    // Beside a card, a phone has room for one.
    expect(most).toBeGreaterThan(card && width < 640 ? 0 : 1);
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

  describe("Angélica and Céu, at the camp", () => {
    const [angelica, camp] = [placeOf("family"), placeOf("camp")];
    const visit = (calm = false) => {
      const trip = drive({ calm });
      const { world, seen, goTo, near } = trip;
      const ceu = world.scene.getObjectByName("ceu")!.position;
      /** Céu against the buggy, the fire, the tree, the hammock and Angélica, checked in every step taken from here. */
      const step = world.step;
      let closest = Infinity;
      let leap = 0;
      world.step = (...args: Parameters<typeof step>) => {
        const before = ceu.clone();
        step(...args);
        leap = Math.max(leap, Math.hypot(ceu.x - before.x, ceu.z - before.z));
        const { x, z } = world.where();
        closest = Math.min(closest, Math.hypot(ceu.x - x, ceu.z - z));
        for (const [dx, dz, room] of [[0, 3.4, 2.2], [0, -3, 2.6], [3.6, 2.2, 2], [-6.6, 2, 2], [-5.3, 2, 2], [-4, 2, 2], [-2.8, 2, 2]]) expect(Math.hypot(ceu.x - camp.x - dx, ceu.z - camp.z - dz)).toBeGreaterThan(room);
        expect(Math.hypot(ceu.x - angelica.x, ceu.z - angelica.z)).toBeGreaterThan(1.8);
      };
      goTo(12, -50, 25, near(12, -50));
      const arrive = () => goTo(angelica.x, angelica.z, 40, () => seen.place === "family");
      const wait = (seconds: number) => {
        for (let i = 0; i < seconds * 60; i++) world.step(1 / 60, { throttle: 0, steer: 0 });
      };
      return { ...trip, ceu, arrive, wait, closest: () => closest, leap: () => leap };
    };

    it("greet whoever finds them: Céu comes to the buggy, and goes back when it leaves", () => {
      const { world, seen, goTo, ceu, arrive, wait } = visit();
      const home = ceu.clone();
      expect(goTo(38, -146, 40, () => seen.place === "camp")).toBe(true);
      expect(arrive()).toBe(true);
      wait(5);
      expect(seen.place).toBe("family");
      const { x, z } = world.where();
      expect(Math.hypot(ceu.x - x, ceu.z - z)).toBeLessThan(7);
      expect(ceu.distanceTo(home)).toBeGreaterThan(0.5);
      expect(goTo(70, -140, 30, () => world.where().x > 60)).toBe(true);
      wait(6);
      expect(ceu.distanceTo(home)).toBeLessThan(0.9);
      arrive();
      wait(3);
      world.reset();
      expect(ceu.distanceTo(home)).toBeLessThan(0.01);
    });

    it("are never run over, however the buggy is driven at them", () => {
      const { world, goTo, ceu, arrive, closest, leap } = visit();
      expect(arrive()).toBe(true);
      let nearest = Infinity;
      for (let i = 0; i < 40; i++) {
        // Straight at Céu, then at Angélica, from wherever the last run ended, and now and then from further off.
        goTo(ceu.x, ceu.z, 1.5);
        goTo(angelica.x, angelica.z, 1.5, () => {
          nearest = Math.min(nearest, Math.hypot(world.where().x - angelica.x, world.where().z - angelica.z));
          return false;
        });
        if (i % 4 === 3) goTo(camp.x + 25 * Math.sin(i), camp.z + 25 * Math.cos(i), 2);
      }
      expect(closest()).toBeGreaterThan(3.7);
      expect(leap(), "she runs, and never jumps from one place to another").toBeLessThan(0.6);
      expect(nearest).toBeLessThan(3.5);
      expect(nearest).toBeGreaterThan(2);
    });

    it("stay still with reduced motion, and Céu cannot be driven through", () => {
      const { world, seen, goTo, ceu, wait, closest } = visit(true);
      const home = ceu.clone();
      goTo(home.x, home.z + 20, 40, () => ceu.z + 21 > world.where().z);
      expect(goTo(home.x, home.z, 10, () => closest() < 4.5)).toBe(true);
      // Let go on arrival, it rolls into them and stops there.
      wait(3);
      expect(seen.place, "the card stays after the bump").toBe("family");
      goTo(home.x, home.z, 6);
      expect(ceu.distanceTo(home)).toBe(0);
      expect(closest()).toBeGreaterThan(3.7);
    });

    it("let Céu find her way home from wherever the buggy pushed her", () => {
      const family = buildFamily();
      const ceu = family.dog.position;
      const greet = (x: number, z: number) => family.greet(1 / 60, 0, { x, z }, { x: 0, z: 0 }, false);
      const home = ceu.clone();
      let furthest = 0;
      for (let x = camp.x - 14; x <= camp.x + 12; x += 2) {
        for (let z = camp.z - 10; z <= camp.z + 10; z += 2) {
          // Always right behind her, so that she keeps stepping away towards the spot.
          for (let i = 0; i < 200 && Math.hypot(x - ceu.x, z - ceu.z) > 0.5; i++) {
            const angle = Math.atan2(x - ceu.x, z - ceu.z);
            greet(ceu.x - 3.6 * Math.sin(angle), ceu.z - 3.6 * Math.cos(angle));
          }
          furthest = Math.max(furthest, ceu.distanceTo(home));
          for (let i = 0; i < 60 * 14; i++) greet(0, 0);
          expect(ceu.distanceTo(home), `back from ${x}, ${z}`).toBeLessThan(0.9);
        }
      }
      expect(furthest).toBeGreaterThan(12);
    });

    it("let Céu settle beside a parked buggy, wherever it stands", () => {
      const { dog, greet, reset } = buildFamily();
      const restless: string[] = [];
      for (let x = camp.x - 14; x <= camp.x + 12; x += 1.5) {
        for (let z = camp.z - 10; z <= camp.z + 14; z += 1.5) {
          reset();
          const beside = () => greet(1 / 60, 0, { x, z }, { x: 0, z: 0 }, false);
          for (let i = 0; i < 60 * 10; i++) beside();
          const [before, facing] = [dog.position.clone(), dog.rotation.y];
          let moved = 0;
          for (let i = 0; i < 30; i++) {
            beside();
            moved = Math.max(moved, before.distanceTo(dog.position), Math.abs(dog.rotation.y - facing));
          }
          if (moved > 0.02) restless.push(`${x}, ${z}`);
        }
      }
      expect(restless).toEqual([]);
    });

    it("leave the cashew tree its card, and are not announced by a sign", () => {
      for (const [x, z] of [[camp.x, camp.z], [camp.x + 2.1, camp.z + 3.4], [camp.x, camp.z - 5], [camp.x + 8, camp.z]]) expect(placeNear(x, z)).toBe("camp");
      expect(placeNear(angelica.x, angelica.z + 3)).toBe("family");
      for (const { drive: { sights } } of [en, pt]) expect(sights.family.sign).toBeUndefined();
    });

    it("wave, wag and trot when visited, and none of it with reduced motion", () => {
      const greeted = (calm: boolean) => {
        const { figure, dog, greet } = buildFamily();
        const [wave, tail] = [figure.getObjectByName("wave")!, dog.getObjectByName("tail")!];
        const legs = dog.children.filter((part) => part !== tail && part !== dog.children[0]);
        const spots = [() => wave.rotation.z, () => tail.rotation.y, () => legs[0].position.z, () => figure.rotation.y, () => dog.rotation.y];
        const seen = spots.map(() => new Set<number>());
        /** Over a second beside a buggy that is standing, or driving at Céu. */
        const beside = (speed: number) => {
          for (let i = 0; i < 60; i++) {
            greet(1 / 60, i / 60, { x: dog.position.x + 5, z: dog.position.z + 5 }, { x: -speed, z: -speed }, calm);
            spots.forEach((spot, part) => seen[part].add(spot()));
          }
          return seen.map((values) => Math.max(...values) - Math.min(...values));
        };
        const charging = beside(8);
        seen.forEach((values) => values.clear());
        return { charging, standing: beside(0) };
      };
      const { standing, charging } = greeted(false);
      for (const swing of standing) expect(swing).toBeGreaterThan(0.05);
      expect(charging[2], "her legs move as she dodges").toBeGreaterThan(0.05);
      const calm = greeted(true);
      expect([...calm.standing, ...calm.charging].every((swing) => swing === 0)).toBe(true);
    });

    it("cost nothing to draw until the buggy is near", () => {
      const { world, arrive } = visit();
      const ceu = world.scene.getObjectByName("ceu")!;
      expect(arrive()).toBe(true);
      expect(ceu.visible).toBe(true);
      world.reset();
      expect(ceu.visible).toBe(false);
    });

    it("have the night come as soon as in the rest of the camp", () => {
      const evenings = ["camp", "family"].map((place) => {
        const { world, seen, goTo, arrive, wait } = visit();
        if (place === "camp") goTo(38, -146, 40, () => seen.place === "camp");
        else arrive();
        for (let i = 0; i < 600 && !seen.resting; i++) wait(1 / 60);
        wait(5);
        expect(seen.place).toBe(place);
        return world.mood().evening;
      });
      expect(evenings[0]).toBeGreaterThan(0.4);
      expect(evenings[1]).toBeCloseTo(evenings[0], 1);
    });
  });

  describe("dolphins, off the beach behind the hill", () => {
    const sea = () => WATER;
    const beach = { x: -20, z: -156 };

    it("leap in turn over deep water, clear of the land and the edge of the world", () => {
      const { pod, swim } = buildDolphins();
      const leaps: number[] = [];
      let [most, splashes] = [0, 0];
      for (let time = 0; time < 240; time += 1 / 60) {
        const before = pod.map(({ position }) => position.clone());
        swim(time, beach, false, sea, () => splashes++);
        most = Math.max(most, pod.filter(({ position }) => position.y > WATER + 0.5).length);
        pod.forEach(({ position, visible }, i) => {
          expect(groundHeight(position.x, position.z)).toBeLessThan(Math.min(WATER - 3, position.y - 0.4));
          expect(Math.hypot(position.x - WORLD.x, position.z - WORLD.z)).toBeLessThan(WORLD.radius - 30);
          if (time > 0) expect(position.distanceTo(before[i]), "no jumps").toBeLessThan(0.4);
          if (position.y > WATER) expect(visible).toBe(true);
          if (before[i].y > WATER + 2 || position.y <= WATER + 2) return;
          leaps.push(time);
        });
      }
      expect(leaps.length).toBeGreaterThan(100);
      expect(Math.max(...leaps.slice(1).map((time, i) => time - leaps[i]))).toBeLessThan(6);
      expect(most).toBeGreaterThan(1);
      expect(splashes).toBeGreaterThan(2 * leaps.length - 4);
    });

    it("never swim into each other, and come and go wholly under water", () => {
      const { pod, swim } = buildDolphins();
      const shape = pod[0].geometry.getAttribute("position");
      const points = Array.from({ length: shape.count }, (_, i) => new Vector3().fromBufferAttribute(shape, i));
      const top = (dolphin: Mesh) => Math.max(...points.map((point) => dolphin.localToWorld(point.clone()).y));
      /** The middle line of a dolphin, whose body is less than 0.6 wide on each side. */
      const spine = (dolphin: Mesh) => [-1.8, -1.2, -0.6, 0, 0.6, 1.2, 1.7].map((z) => dolphin.localToWorld(new Vector3(0, 0, z)));
      for (let time = 0; time < 300; time += 1 / 30) {
        const before = pod.map(({ visible }) => visible);
        swim(time, beach, false, sea, () => {});
        pod.forEach((dolphin, i) => {
          dolphin.updateMatrixWorld(true);
          if (time > 0 && dolphin.visible !== before[i]) expect(top(dolphin)).toBeLessThan(WATER);
        });
        for (const [a, b] of [[0, 1], [1, 2], [0, 2]]) {
          if (pod[a].position.distanceTo(pod[b].position) > 6) continue;
          expect(Math.min(...spine(pod[a]).flatMap((p) => spine(pod[b]).map((q) => p.distanceTo(q)))), `at ${time} s`).toBeGreaterThan(1.2);
        }
      }
    });

    it("go in and out of the water nose first", () => {
      const { pod: [dolphin], swim } = buildDolphins();
      let [rising, falling] = [0, 0];
      for (let time = 0; time < 30; time += 1 / 60) {
        const before = dolphin.position.y;
        swim(time, beach, false, sea, () => {});
        const nose = new Vector3(0, 0, 1).applyQuaternion(dolphin.quaternion).y;
        if (Math.abs(dolphin.position.y - WATER) > 0.4 || !dolphin.visible) continue;
        if (dolphin.position.y > before) rising = Math.max(rising, nose);
        else falling = Math.min(falling, nose);
      }
      expect(rising).toBeGreaterThan(0.5);
      expect(falling).toBeLessThan(-0.5);
    });

    it.each([["leaping", false], ["at rest", true]])("never touch a boat that chases them, %s", (_, calm) => {
      const { world, goTo } = drive({ calm });
      goTo(-70, 60, 14, () => world.where().x < -62);
      goTo(-150, -60, 25, () => world.where().z < -50);
      expect(goTo(-75, -150, 40, () => Math.hypot(world.where().x + 75, world.where().z + 150) < 8)).toBe(true);
      const pod = world.scene.getObjectsByProperty("name", "dolphin");
      expect(pod).toHaveLength(3);
      let closest = Infinity;
      for (let i = 0; i < 60; i++) {
        const { x, z } = pod[i % 3].position;
        goTo(x, z, 2, () => {
          const at = world.where();
          for (const { position, visible } of pod) {
            const distance = Math.hypot(position.x - at.x, position.z - at.z);
            closest = Math.min(closest, distance);
            if (distance < 6) expect(visible, `seen ${distance} m away`).toBe(false);
          }
          return false;
        });
      }
      expect(closest).toBeLessThan(6);
    });

    it("rest at the surface with reduced motion", () => {
      const { pod, swim } = buildDolphins();
      let splashes = 0;
      swim(0, beach, true, sea, () => splashes++);
      const places = pod.map(({ position }) => position.clone());
      for (let time = 0; time < 20; time += 0.1) {
        swim(time, beach, true, sea, () => splashes++);
        pod.forEach(({ position, visible, rotation }, i) => {
          expect(visible).toBe(true);
          expect(position.distanceTo(places[i])).toBe(0);
          expect(position.y).toBeCloseTo(WATER, 0);
          expect(rotation.x).toBeCloseTo(0);
        });
      }
      expect(splashes).toBe(0);
    });

    it("carry on through a pause and starting over, and give their memory back", () => {
      const { world } = drive();
      const pod = world.scene.getObjectsByProperty("name", "dolphin") as Mesh[];
      const still = { throttle: 0, steer: 0 };
      for (let i = 0; i < 400; i++) world.step(1 / 60, still);
      const places = () => pod.map(({ position }) => position.clone());
      const paused = places();
      world.step(0, still);
      pod.forEach(({ position }, i) => expect(position.distanceTo(paused[i])).toBe(0));
      world.reset();
      world.step(1 / 60, still);
      pod.forEach(({ position }, i) => {
        expect(position.distanceTo(paused[i])).toBeGreaterThan(0);
        expect(position.distanceTo(paused[i])).toBeLessThan(0.4);
      });
      let freed = 0;
      for (const { geometry, material } of pod) for (const one of [geometry, material as Material]) (one as Material).addEventListener("dispose", () => freed++);
      world.dispose();
      expect(freed).toBeGreaterThanOrEqual(6);
    });

    it("cost nothing to draw from the other side of the hill", () => {
      const { world } = drive();
      for (let i = 0; i < 600; i++) world.step(1 / 60, { throttle: 0, steer: 0 });
      expect(world.scene.getObjectsByProperty("name", "dolphin").every(({ visible }) => !visible)).toBe(true);
    });
  });

  it("plants no palm where the mural and the dromedary stood, so that the others stay where they were", () => {
    const palms = buildScenery().solids.filter(({ radius }) => radius === 0.3);
    expect(palms).toHaveLength(78);
    for (const [x, z, room] of [[46, 24, 9], [28, 106, 11]]) expect(Math.min(...palms.map((palm) => Math.hypot(palm.x - x, palm.z - z)))).toBeGreaterThan(room);
  });

  it("leaves nothing in the way where the mural and the dromedary stood", () => {
    for (const [x, z] of [[46, 24], [28, 106]]) {
      const { world, goTo } = drive();
      expect(goTo(x, z, 25, () => Math.hypot(world.where().x - x, world.where().z - z) < 1.5), `reaches ${x}, ${z}`).toBe(true);
    }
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
