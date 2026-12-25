export const WATER = -1.3;
/** The buggy turns back before it leaves this circle. */
export const WORLD = { x: 0, z: -25, radius: 205 };

export const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export function smoothstep(from: number, to: number, value: number) {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Where the waterline runs: the long curve of the bay. */
export const shoreX = (z: number) => -15 - 0.0009 * (z + 58) ** 2;
/** The open sand between the two rows of projects. */
export const laneX = (z: number) => shoreX(z) + 29;

/** Every project, newest first: the order in which they stand on the sand, starting beside the hill. */
export const PROJECT_IDS = ["aferium", "novas", "devkit", "p7s", "tickets", "gridelo", "probatum", "rota", "pje", "sculptor", "wii", "myo"] as const;
export type ProjectId = (typeof PROJECT_IDS)[number];
/** Places in and around the bay. Only the hill and the ship are announced; the rest are there to be stumbled upon. */
export type SightId = "morro" | "ship" | "dubai" | "camp" | "fort" | "rocket" | "family";
export const BOTTLES = 6;
export type BottleId = `bottle-${number}`;

export interface Place {
  id: ProjectId | SightId | BottleId;
  x: number;
  z: number;
  /** Radius the buggy bumps into; 0 when it can drive through. */
  solid: number;
  /** Distance at which its card shows. */
  near: number;
}
export type PlaceId = Place["id"];

/** The oldest end of the beach, looking along the sand to the hill. */
export const START = { x: laneX(117), z: 117, heading: Math.PI - 0.3 };

/** Middle of the bald strip, at the end of the lane. */
const BALD_X = 12;
const CREST = -98;
const PEAK = 46;

/**
 * Ponta Negra beach, in Natal, seen from the sand: the sea on the left, the village on the right
 * and Morro do Careca straight ahead.
 */
export const PLACES: readonly Place[] = [
  { id: "morro", x: BALD_X, z: CREST, solid: 0, near: 38 },
  { id: "ship", x: -142, z: -28, solid: 14, near: 32 },
  { id: "dubai", x: -98, z: -34, solid: 6, near: 17 },
  { id: "camp", x: 30, z: -156, solid: 0, near: 16 },
  // Beside the hammock, facing whoever comes over the hill.
  { id: "family", x: 25, z: -151.6, solid: 1.7, near: 6.4 },
  { id: "rocket", x: 62, z: -168, solid: 4.6, near: 18 },
  { id: "fort", x: -88, z: 90, solid: 12.5, near: 25 },
  ...[[-20, 40], [-112, 32], [21, -99], [-8, -178], [48, 72], [-30, 134]].map(([x, z], i) => ({ id: `bottle-${i}` as const, x, z, solid: 0, near: 6 })),
  ...PROJECT_IDS.map((id, i) => {
    const z = -42 + i * 12.6;
    return { id, x: laneX(z) + (i % 2 ? -12 : 12), z, solid: 4.6, near: 14 };
  }),
];
export const isProject = (id: PlaceId): id is ProjectId => (PROJECT_IDS as readonly string[]).includes(id);
export const isBottle = (id: PlaceId): id is BottleId => id.startsWith("bottle");
export const placeOf = (id: PlaceId) => PLACES.find((place) => place.id === id)!;
const CAMP = placeOf("camp");

/** Morro do Careca and its headland, which tapers into the sea on the left. */
export function hillHeight(x: number, z: number) {
  const crest = CREST + 4 * Math.sin(x * 0.05);
  const height = PEAK * smoothstep(-100, -50, x) * (1 - 0.45 * smoothstep(24, 74, x)) * (0.94 + 0.06 * Math.sin(x * 0.11 + 0.3));
  return height * Math.exp(-(((z - crest) / (z > crest ? 18 : 22)) ** 2));
}

/** The bald strip of sand that names the hill: narrow at the beach, wide at the top, and down the far side. */
export const isBald = (x: number, z: number) => intoBald(x, z) > 0;
/** How far inside the strip a point is: less than 0 outside it. */
export const intoBald = (x: number, z: number) => 5 + (8 * hillHeight(x, z)) / PEAK - Math.abs(x - BALD_X);

export function groundHeight(x: number, z: number) {
  const inland = x - shoreX(z);
  let height = WATER + (inland < 0 ? Math.max(-5, inland * 0.16) : Math.min(inland, 30) * 0.07);
  height += smoothstep(52, 72, inland) * (0.9 + 1.3 * Math.sin(x * 0.13 + z * 0.05) * Math.cos(z * 0.1));
  // White dunes on the far side of the hill, good for jumping.
  height += smoothstep(-122, -145, z) * smoothstep(14, 40, inland) * 2.6 * (1 + Math.sin(x * 0.12 + 1) * Math.cos(z * 0.14))
    * smoothstep(8, 20, Math.hypot(x - CAMP.x, z - CAMP.z));
  // The forested slope behind the village, then the higher ground that closes the view.
  return height + 14 * smoothstep(52, 96, x) + 34 * smoothstep(125, 215, x) + hillHeight(x, z);
}

/** The place the buggy is visiting, if any. A small thing inside a large place goes first, then the closest. */
export function placeNear(x: number, z: number): PlaceId | null {
  const reach = PLACES.map((place) => ({ id: place.id, distance: Math.hypot(x - place.x, z - place.z), near: place.near }));
  return reach.filter((place) => place.distance < place.near).sort((a, b) => a.near - b.near || a.distance - b.distance)[0]?.id ?? null;
}
