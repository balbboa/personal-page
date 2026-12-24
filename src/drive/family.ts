import {
  type BufferGeometry, CapsuleGeometry, Color, CylinderGeometry, Float32BufferAttribute, Group, IcosahedronGeometry, type Material, type Mesh, MeshLambertMaterial,
  SphereGeometry, TorusGeometry, Vector3,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bake, COLORS, paint, put } from "./models";
import { groundHeight, placeOf } from "./terrain";

/** Angélica and Céu, by the hammock at the camp. */

type Point = [number, number, number];
interface Spot {
  x: number;
  z: number;
}

const camp = placeOf("camp");
const angelica = placeOf("family");
/** Where Céu waits, between Angélica and the fire. */
const HOME: Spot = { x: angelica.x + 1.9, z: angelica.z + 0.7 };
/** Her nose is this far from her middle. */
const NOSE = 1.5;
/** What Céu's middle stays out of, so that her nose does too: Angélica, the hammock, the fire, the tree and the speaker. */
const OBSTACLES = [
  { ...angelica, radius: 0.35 + NOSE },
  ...[-6.6, -5.3, -4, -2.8].map((x) => ({ x: camp.x + x, z: camp.z + 2, radius: 0.55 + NOSE })),
  { x: camp.x, z: camp.z + 3.4, radius: 0.8 + NOSE },
  { x: camp.x, z: camp.z - 3, radius: 1.2 + NOSE },
  { x: camp.x + 3.6, z: camp.z + 2.2, radius: 0.6 + NOSE },
];
/** How far from the buggy's middle Céu always stays, nose to nose, and where she stops to greet it. */
const CLEAR = 3.8;
const GREET = 4.8;
/** They notice the buggy from here. */
const NOTICE = 18;
/** Beyond this the hill or the distance hides them, so they are not drawn. */
const SIGHT = 90;
const TROT = 5;
const DASH = 10;

const smooth = (color: number) => new MeshLambertMaterial({ color });
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const toward = (from: Spot, to: Spot) => Math.atan2(to.x - from.x, to.z - from.z);
const turnTo = (from: number, to: number, share: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * share;

const clear = (spot: Spot, room = 0) => OBSTACLES.every((thing) => gap(spot, thing) >= thing.radius + room);

/** The way home from anywhere near the camp: steps left from each square of a grid, counted outwards from home. */
const SQUARE = 0.5;
const HALF = 60;
function mapHome() {
  const steps = new Map<string, number>([["0,0", 0]]);
  const queue: [number, number][] = [[0, 0]];
  for (const [i, j] of queue) {
    for (const [di, dj] of AROUND) {
      const [a, b] = [i + di, j + dj];
      if (steps.has(`${a},${b}`) || Math.max(Math.abs(a), Math.abs(b)) > HALF || !clear({ x: HOME.x + a * SQUARE, z: HOME.z + b * SQUARE }, 0.1)) continue;
      steps.set(`${a},${b}`, steps.get(`${i},${j}`)! + 1);
      queue.push([a, b]);
    }
  }
  return steps;
}
const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function limb(parent: Group, material: Material, from: Point, to: Point, radius: number) {
  const [a, b] = [new Vector3(...from), new Vector3(...to)];
  const mesh = put(parent, new CapsuleGeometry(radius, a.distanceTo(b), 3, 8), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.sub(a).normalize());
}

/** One mesh for everything in a group, its colours kept per vertex, so that each moving part is a single draw call. */
export function fuse(source: Group) {
  const geometries = bake(source).children.map((child) => {
    const { geometry, material } = child as Mesh<BufferGeometry, MeshLambertMaterial>;
    const { r, g, b } = new Color(material.color);
    const count = geometry.getAttribute("position").count;
    return geometry.setAttribute("color", new Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
  });
  return put(new Group(), mergeGeometries(geometries), painted);
}
const painted = new MeshLambertMaterial({ vertexColors: true });

/** Long curly brown hair, glasses and a summer dress. The raised arm is separate, so it can wave. */
function buildAngelica() {
  const parts = new Group();
  const skin = smooth(0xf2c9ae);
  const hair = paint(0x5b3821);
  const dress = smooth(COLORS.waste);
  const dark = smooth(0x1f1a1c);

  for (const side of [-1, 1]) {
    limb(parts, skin, [side * 0.075, 0.95, 0], [side * 0.08, 0.5, 0.02], 0.062);
    limb(parts, skin, [side * 0.08, 0.5, 0.02], [side * 0.085, 0.09, 0], 0.046);
    put(parts, new SphereGeometry(0.06, 10, 6).scale(0.8, 0.55, 1.6), skin, side * 0.087, 0.05, 0.045);
    put(parts, new CylinderGeometry(0.065, 0.065, 0.03, 10).scale(0.85, 1, 1.75), dark, side * 0.087, 0.015, 0.045);
    limb(parts, dress, [side * 0.095, 1.3, 0.06], [side * 0.1, 1.42, -0.01], 0.014);
  }
  put(parts, new CylinderGeometry(0.115, 0.3, 0.52, 18, 1).scale(1, 1, 0.8), dress, 0, 0.8);
  put(parts, new CylinderGeometry(0.15, 0.115, 0.32, 16).scale(1, 1, 0.68), dress, 0, 1.2);
  put(parts, new SphereGeometry(0.18, 14, 8).scale(1, 0.36, 0.6), skin, 0, 1.37);
  put(parts, new CylinderGeometry(0.055, 0.065, 0.18, 10), skin, 0, 1.48);
  // Her left hand rests on her waist.
  limb(parts, skin, [0.185, 1.36, 0], [0.38, 1.16, -0.05], 0.043);
  limb(parts, skin, [0.38, 1.16, -0.05], [0.16, 1.02, 0.06], 0.036);

  const head = new Group();
  head.position.set(0, 1.72, 0.01);
  parts.add(head);
  put(head, new SphereGeometry(0.185, 18, 14).scale(0.88, 1.1, 0.96), skin);
  put(head, new SphereGeometry(0.12, 14, 10).scale(1, 0.8, 1), skin, 0, -0.125, 0.045);
  put(head, new SphereGeometry(0.026, 8, 6).scale(0.9, 1.1, 1), skin, 0, -0.03, 0.182);
  for (const side of [-1, 1]) {
    put(head, new SphereGeometry(0.02, 8, 6).scale(1, 1.15, 0.7), dark, side * 0.068, 0.022, 0.17);
    put(head, new TorusGeometry(0.052, 0.0075, 6, 18).rotateY(side * 0.2), dark, side * 0.07, 0.018, 0.187);
    limb(head, dark, [side * 0.12, 0.025, 0.175], [side * 0.165, 0.02, 0.02], 0.006);
    limb(head, hair, [side * 0.045, 0.092, 0.178], [side * 0.098, 0.09, 0.163], 0.008);
  }
  limb(head, dark, [-0.018, 0.025, 0.195], [0.018, 0.025, 0.195], 0.006);
  put(head, new TorusGeometry(0.045, 0.011, 5, 12, Math.PI * 0.8).rotateZ(Math.PI * 1.1), dress, 0, -0.085, 0.165);

  const curl = new IcosahedronGeometry(1, 0);
  const lock = (x: number, y: number, z: number, size: number, i: number) => {
    const lump = put(head, curl, hair, x, y, z);
    lump.scale.setScalar(size);
    lump.rotation.set(i, i * 2, 0);
  };
  for (let i = 0; i < 120; i++) {
    const y = 1 - (i / 120) * 1.3;
    const flat = Math.sqrt(Math.max(0, 1 - y * y));
    const [x, z] = [Math.cos(i * 2.39996) * flat, Math.sin(i * 2.39996) * flat];
    if (z > 0.35 && y < 0.72) continue;
    lock(x * 0.19, 0.035 + y * 0.21, z * 0.195 - 0.015, 0.05 + ((i * 7) % 5) * 0.004, i);
  }
  // Long curls, from one cheek round the back to the other, falling past the shoulders.
  for (let strand = 0; strand < 21; strand++) {
    const around = (strand / 20 - 0.5) * Math.PI * 1.5;
    for (let i = 0; i < 9; i++) {
      const out = 0.18 + 0.05 * Math.sin((i / 8) * Math.PI) + 0.018 * Math.sin(i * 2.2 + strand);
      const twist = around + 0.09 * Math.cos(i * 2.2 + strand);
      lock(Math.sin(twist) * out, 0.05 - i * 0.068, -Math.cos(twist) * out * 0.9 - 0.02, 0.05 - (i > 6 ? 0.012 : 0), strand + i);
    }
  }

  const arm = new Group();
  limb(arm, skin, [0, 0, 0], [-0.2, -0.05, 0.05], 0.043);
  limb(arm, skin, [-0.2, -0.05, 0.05], [-0.27, 0.27, 0.09], 0.036);
  put(arm, new SphereGeometry(0.046, 10, 8).scale(1, 1.1, 0.55), skin, -0.28, 0.34, 0.1);
  for (let i = 0; i < 4; i++) limb(arm, skin, [-0.312 + i * 0.021, 0.37, 0.1], [-0.325 + i * 0.028, 0.43 + (i % 3 ? 0.015 : 0), 0.1], 0.0105);
  limb(arm, skin, [-0.25, 0.33, 0.1], [-0.215, 0.37, 0.105], 0.0115);
  const waving = fuse(arm);
  waving.name = "wave";
  waving.position.set(-0.185, 1.36, 0);

  const figure = fuse(parts);
  figure.add(waving);
  figure.scale.setScalar(1.25);
  return { figure, waving };
}

/** A black and tan dachshund, nose towards +z. Legs move in diagonal pairs. */
function buildCeu() {
  const dog = new Group();
  const parts = new Group();
  const coat = smooth(0x211d1e);
  const tan = smooth(0xb8692f);
  const shine = smooth(COLORS.foam);
  put(parts, new CapsuleGeometry(0.19, 0.85, 6, 14).rotateX(Math.PI / 2), coat, 0, 0.42);
  put(parts, new SphereGeometry(0.21, 14, 10).scale(0.95, 1.05, 1), coat, 0, 0.44, 0.42);
  put(parts, new SphereGeometry(0.13, 12, 8).scale(1.1, 0.9, 0.6), tan, 0, 0.38, 0.59);
  limb(parts, coat, [0, 0.5, 0.5], [0, 0.72, 0.7], 0.115);
  put(parts, new TorusGeometry(0.128, 0.022, 6, 16).rotateX(Math.PI / 2 - 0.75), paint(COLORS.sun), 0, 0.61, 0.6);
  put(parts, new SphereGeometry(0.15, 14, 10).scale(0.92, 0.95, 1.1), coat, 0, 0.8, 0.77);
  put(parts, new CylinderGeometry(0.05, 0.1, 0.32, 12).rotateX(Math.PI / 2), tan, 0, 0.755, 0.98);
  put(parts, new CylinderGeometry(0.035, 0.08, 0.32, 10).rotateX(Math.PI / 2), coat, 0, 0.79, 0.985);
  put(parts, new SphereGeometry(0.042, 10, 8), coat, 0, 0.785, 1.15);
  for (const side of [-1, 1]) {
    put(parts, new SphereGeometry(0.1, 10, 8).scale(0.32, 1.45, 0.85), coat, side * 0.15, 0.71, 0.71).rotation.z = side * 0.18;
    put(parts, new SphereGeometry(0.028, 8, 6).scale(1, 0.7, 0.6), tan, side * 0.06, 0.888, 0.897);
    put(parts, new SphereGeometry(0.05, 10, 8).scale(0.4, 0.9, 1.2), tan, side * 0.108, 0.755, 0.86);
    put(parts, new SphereGeometry(0.027, 10, 8), tan, side * 0.078, 0.835, 0.9);
    put(parts, new SphereGeometry(0.023, 10, 8), coat, side * 0.081, 0.836, 0.91);
    put(parts, new SphereGeometry(0.008, 6, 6), shine, side * 0.083, 0.845, 0.931);
  }
  dog.add(fuse(parts));
  const legs = [-1, 1].map((pair) => {
    const two = new Group();
    for (const end of [-1, 1]) {
      const x = pair * end * 0.12;
      limb(two, tan, [x, 0.3, end * 0.42], [x, 0.06, end * 0.42], 0.055);
      put(two, new SphereGeometry(0.062, 8, 6).scale(1, 0.65, 1.4), tan, x, 0.04, end * 0.42 + 0.03);
    }
    return fuse(two);
  });
  const wagging = new Group();
  limb(wagging, coat, [0, 0, 0], [0, 0.2, -0.36], 0.032);
  const tail = fuse(wagging);
  tail.name = "tail";
  tail.position.set(0, 0.5, -0.56);
  dog.add(...legs, tail);
  dog.scale.setScalar(1.25);
  dog.name = "ceu";
  return { dog, legs, tail };
}

export function buildFamily() {
  const { figure, waving } = buildAngelica();
  const { dog, legs, tail } = buildCeu();
  const wayHome = mapHome();
  /** Where she is. The buggy itself takes up the last metre of what separates them. */
  const at = { ...HOME, radius: CLEAR - 1 };
  let heading = 0;
  let stride = 0;
  let wag = 0;
  let trotting = false;

  const free = (spot: Spot, buggy: Spot) => gap(spot, buggy) >= CLEAR && clear(spot);
  const ahead = (from: Spot, angle: number, distance: number) => ({ x: from.x + Math.sin(angle) * distance, z: from.z + Math.cos(angle) * distance });

  /** The nearest free spot within a step, for when the buggy has come too close. */
  function escape(buggy: Spot) {
    for (let distance = 0.05; distance <= 0.4; distance += 0.05) {
      for (let i = 0; i < 32; i++) {
        const spot = ahead(at, (i * Math.PI) / 16, distance);
        if (free(spot, buggy)) return spot;
      }
    }
    return at;
  }

  /** Home if nothing is in between, or else the best square close by on the way there. */
  function homeward() {
    const [far, angle] = [gap(at, HOME), toward(at, HOME)];
    let open = true;
    for (let distance = 0; open && distance < far; distance += 0.25) open = clear(ahead(at, angle, distance), -0.01);
    if (open) return HOME;
    const [i, j] = [Math.round((at.x - HOME.x) / SQUARE), Math.round((at.z - HOME.z) / SQUARE)];
    let [best, least] = [HOME, Infinity];
    for (let a = i - 2; a <= i + 2; a++) for (let b = j - 2; b <= j + 2; b++) {
      const steps = wayHome.get(`${a},${b}`) ?? Infinity;
      if (steps < least) [best, least] = [{ x: HOME.x + a * SQUARE, z: HOME.z + b * SQUARE }, steps];
    }
    return best;
  }

  /** One step towards a target, turning just enough to pass what stands in the way, or none if that takes too wide a turn. */
  function walk(angle: number, distance: number, buggy: Spot, widest = 1.6) {
    for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6]) {
      if (Math.abs(turn) > widest) break;
      const spot = ahead(at, angle + turn, distance);
      if (free(spot, buggy)) return spot;
    }
    return at;
  }

  function pose() {
    dog.position.set(at.x, groundHeight(at.x, at.z) + (trotting ? 0.05 * Math.abs(Math.sin(stride)) : 0), at.z);
    dog.rotation.y = heading;
    legs.forEach((pair, i) => {
      const swing = Math.sin(stride + i * Math.PI);
      pair.position.set(0, trotting ? 0.05 * Math.max(0, swing) : 0, trotting ? 0.09 * Math.cos(stride + i * Math.PI) : 0);
    });
    tail.rotation.y = 0.6 * Math.sin(wag);
  }

  function reset() {
    Object.assign(at, HOME);
    heading = figure.rotation.y = waving.rotation.z = 0;
    trotting = false;
    pose();
  }

  /** Angélica waves at the buggy, and Céu comes to meet it but never gets under it. When calm, both stay still. */
  function greet(dt: number, time: number, buggy: Spot, velocity: Spot, calm: boolean) {
    figure.visible = dog.visible = gap(buggy, angelica) < SIGHT;
    if (dt === 0 || calm) return;
    const seen = gap(buggy, angelica) < NOTICE;
    const share = 1 - Math.exp(-4 * dt);
    figure.rotation.y = turnTo(figure.rotation.y, seen ? toward(angelica, buggy) : 0, share);
    waving.rotation.z += ((seen ? 0.28 * Math.sin(time * 7) : 0) - waving.rotation.z) * (1 - Math.exp(-14 * dt));

    const before = { ...at };
    const speed = Math.hypot(velocity.x, velocity.z);
    const closing = (velocity.x * (at.x - buggy.x) + velocity.z * (at.z - buggy.z)) / (gap(at, buggy) || 1);
    if (gap(at, buggy) < CLEAR + 4 && closing > 1) {
      // Out of its way: to the side of its path she is already on.
      const side = Math.sign(velocity.z * (at.x - buggy.x) - velocity.x * (at.z - buggy.z)) || 1;
      Object.assign(at, walk(Math.atan2(velocity.x, velocity.z) + (side * Math.PI) / 2, DASH * dt, buggy));
    } else {
      const goal = seen && speed < 12 ? ahead(buggy, toward(buggy, at), GREET) : homeward();
      const left = gap(at, goal);
      trotting = left > (trotting ? 0.15 : 0.8) || (goal !== HOME && !seen);
      // Beside the buggy every step has to bring her closer, or she would pace up and down where something is in between.
      if (trotting) Object.assign(at, walk(toward(at, goal), Math.min(left, TROT * dt), buggy, seen ? 1.2 : 1.6));
    }
    if (!free(at, buggy)) Object.assign(at, escape(buggy));

    const moved = gap(at, before);
    trotting = moved > 0.2 * dt;
    if (trotting) heading = turnTo(heading, toward(before, at), 1 - Math.exp(-12 * dt));
    else if (seen) heading = turnTo(heading, toward(at, buggy), share);
    stride += moved * 6;
    wag += dt * (seen ? 17 : 5);
    pose();
  }

  reset();
  return { figure, dog, solid: at, reset, greet };
}
