import { existsSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BOTTLES, PROJECT_IDS } from "@/drive/terrain";
import { en } from "./en";
import { pt } from "./pt";

const shape = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(shape);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, shape(v)]));
  return value === null ? null : typeof value;
};

describe("content", () => {
  it("has the same roles, projects and steps in both languages", () => {
    expect(shape(pt)).toEqual(shape(en));
  });

  it.each([["en", en], ["pt", pt]] as const)("%s has no empty text, and links only to live projects, all but PJe with a picture", (_, content) => {
    expect(JSON.stringify(content)).not.toContain('""');
    expect(content.drive.bottles).toHaveLength(BOTTLES);
    const live = content.projects.items.filter((item) => item.link);
    expect(live.map((item) => item.id)).toEqual(["aferium", "novas", "gridelo", "pje"]);
    for (const { id, image, early } of live) expect([!!image, !!early]).toEqual([id !== "pje", false]);
    expect(content.projects.items.filter((item) => item.early).map((item) => item.id)).toEqual(["tickets"]);
  });

  it.each([["en", en], ["pt", pt]] as const)("%s opens the current job with three results, and keeps the other three for a tap", (_, content) => {
    expect(content.experience.roles[0].points.map((point) => !!point.more)).toEqual([false, false, false, true, true, true]);
    expect(content.experience.roles.slice(1).flatMap((role) => role.points).some((point) => point.more)).toBe(false);
  });

  it("has a small picture of every project's object on the beach", () => {
    for (const id of PROJECT_IDS) {
      const file = `public/objects/${id}.webp`;
      expect(existsSync(file), file).toBe(true);
      expect(statSync(file).size, file).toBeLessThan(15 * 1024);
    }
  });

  it.each([["en", en], ["pt", pt]] as const)("%s lists projects newest first, in the order they stand on the beach", (_, content) => {
    expect(content.projects.items.map((item) => item.id)).toEqual(PROJECT_IDS);
    const years = content.projects.items.map((item) => Number(item.year));
    expect(years).toEqual(years.toSorted((a, b) => b - a));
  });
});
