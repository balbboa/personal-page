import { describe, expect, it } from "vitest";
import { BOTTLES, groundHeight, hillHeight, isBald, isBottle, isProject, laneX, placeNear, PLACES, shoreX, START, WATER, WORLD } from "./terrain";
import { waveHeight } from "./waves";

const projects = PLACES.filter((place) => isProject(place.id));
const dubai = PLACES.find((place) => place.id === "dubai")!;

describe("the beach", () => {
  it("keeps the start and every project on dry, almost level sand", () => {
    for (const { x, z } of [START, ...projects]) {
      expect(groundHeight(x, z)).toBeGreaterThan(WATER + 0.8);
      expect(hillHeight(x, z)).toBeLessThan(0.5);
    }
  });

  it("has a wide, clear lane from the start to the foot of the hill", () => {
    for (let z = START.z; z > -58; z--) {
      expect(groundHeight(laneX(z), z)).toBeGreaterThan(WATER + 1);
      for (const place of projects) expect(Math.hypot(laneX(z) - place.x, z - place.z) - place.solid).toBeGreaterThan(5);
    }
  });

  it("stands the newest project closest to the hill, with room to drive between them", () => {
    for (const [i, a] of projects.entries()) {
      if (i > 0) expect(a.z).toBeGreaterThan(projects[i - 1].z);
      for (const b of projects.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z) - a.solid - b.solid).toBeGreaterThan(6);
    }
  });

  it("slopes gently into the sea, so the buggy can launch and land anywhere along the bay", () => {
    for (let z = -40; z < 150; z += 5) {
      for (let x = shoreX(z) - 8; x < shoreX(z) + 8; x++) expect(Math.abs(groundHeight(x + 1, z) - groundHeight(x, z))).toBeLessThan(0.4);
    }
  });

  it("keeps everything well inside the band where the buggy is turned back", () => {
    for (const { x, z } of [START, ...PLACES]) expect(Math.hypot(x - WORLD.x, z - WORLD.z)).toBeLessThan(WORLD.radius - 36);
  });

  it("makes Morro do Careca the highest point around, bald in the middle and green beside it", () => {
    expect(groundHeight(12, -98)).toBeGreaterThan(40);
    expect(isBald(12, -75)).toBe(true);
    expect(isBald(-30, -75)).toBe(false);
  });

  it("hides a note in every bottle, apart from each other", () => {
    const bottles = PLACES.filter((place) => isBottle(place.id));
    expect(bottles).toHaveLength(BOTTLES);
    for (const a of bottles) for (const b of bottles) if (a !== b) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(30);
  });

  it("rolls waves up the beach that never reach the sand, the platform or the open sea", () => {
    let highest = 0;
    for (let time = 0; time < 12; time += 0.5) {
      for (let z = -40; z < 80; z += 4) {
        expect(waveHeight(shoreX(z) - 3, z, time)).toBe(0);
        for (let off = 4; off < 70; off += 2) highest = Math.max(highest, waveHeight(shoreX(z) - off, z, time));
      }
      expect(waveHeight(dubai.x, dubai.z, time)).toBe(0);
    }
    expect(highest).toBeGreaterThan(1.2);
    expect(highest).toBeLessThan(2);
  });

  it("floats Dubai in deep water, near the hill", () => {
    expect(groundHeight(dubai.x, dubai.z)).toBeLessThan(WATER - 2);
    expect(Math.hypot(dubai.x - 12, dubai.z + 98)).toBeLessThan(140);
  });

  it("names the closest place, and nothing at the start", () => {
    expect(placeNear(START.x, START.z)).toBeNull();
    for (const place of PLACES) expect(placeNear(place.x + place.near * 0.4, place.z)).toBe(place.id);
  });
});
