import {
  BoxGeometry, CanvasTexture, CapsuleGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Group, IcosahedronGeometry, Mesh,
  MeshBasicMaterial, MeshLambertMaterial, PlaneGeometry, PointLight, Shape, SphereGeometry, SRGBColorSpace,
} from "three";
import { bake, COLORS, paint, put } from "./models";

/** Things from around Natal, left for whoever wanders off. */

const box = (width: number, height: number, depth: number) => new BoxGeometry(width, height, depth);

/** A quiet spot under a huge cashew tree: a fire, a hammock and a speaker. `fire` is lit from outside. */
export function buildCamp() {
  const camp = new Group();
  const still = new Group();
  const bark = paint(0x7a5b43);
  const leaves = [paint(0x2c7a41), paint(0x3c9150), paint(0x246b3c)];
  const dark = paint(COLORS.petrol);
  put(still, new CylinderGeometry(0.7, 1.2, 5, 9), bark, 0, 2.2, -3);
  // The branches of this kind of tree bend down and spread along the ground.
  for (let i = 0; i < 7; i++) {
    const turn = i * 0.9 + 0.2;
    const limb = put(still, new CylinderGeometry(0.22, 0.42, 7.5, 7), bark, Math.sin(turn) * 3, 4.6, -3 + Math.cos(turn) * 3);
    limb.rotation.set(Math.cos(turn) * 1.1, 0, -Math.sin(turn) * 1.1);
  }
  for (let i = 0; i < 26; i++) {
    const [turn, out] = [i * 2.4, 1.5 + Math.sqrt(i) * 1.45];
    const size = 2.1 + ((i * 7) % 5) * 0.22;
    put(still, new IcosahedronGeometry(size, 1).scale(1, 0.62, 1), leaves[i % 3], Math.sin(turn) * out, 7.6 - out * 0.16, -3 + Math.cos(turn) * out);
    if (i % 2) continue;
    // Cashews: the fruit, with the nut hanging below it.
    const [x, z] = [Math.sin(turn) * out, -3 + Math.cos(turn) * out];
    const low = 7.6 - out * 0.16 - size * 0.62;
    put(still, new SphereGeometry(0.24, 8, 8).scale(1, 1.35, 1), paint(i % 4 ? COLORS.waste : COLORS.sun), x, low - 0.15, z);
    put(still, new SphereGeometry(0.12, 6, 6).scale(1.3, 0.8, 0.8), bark, x, low - 0.52, z);
  }
  for (let i = 0; i < 9; i++) put(still, new IcosahedronGeometry(0.28, 0), paint(0x8a8580), Math.sin(i * 0.7) * 1.05, 0.1, 3.4 + Math.cos(i * 0.7) * 1.05);
  for (let i = 0; i < 4; i++) put(still, new CylinderGeometry(0.11, 0.11, 1.7, 6).rotateZ(1.25).rotateY(i * 0.8), bark, 0, 0.3, 3.4);
  // Hammock, slung between two posts.
  for (const x of [-6.6, -2.8]) put(still, new CylinderGeometry(0.11, 0.14, 2.6, 7), bark, x, 1.2, 2);
  for (let i = 0; i < 9; i++) {
    const along = (i - 4) / 4;
    const slat = put(still, box(0.5, 0.07, 1.15 - 0.55 * along ** 4), paint(i % 2 ? COLORS.lagoon : COLORS.foam), -4.7 + along * 1.8, 0.95 + 1.15 * along * along, 2);
    slat.rotation.z = Math.atan(1.28 * along);
  }
  // A speaker on a crate.
  put(still, box(1, 0.7, 0.8), paint(0xb98552), 3.6, 0.35, 2.2);
  put(still, box(0.85, 1.3, 0.65), dark, 3.6, 1.35, 2.2);
  for (const [y, r] of [[1.1, 0.27], [1.68, 0.15]]) put(still, new CylinderGeometry(r, r, 0.08, 14).rotateX(Math.PI / 2), paint(0x9aa5a8), 3.6, y, 2.55);
  camp.add(bake(still));

  const fire = new Group();
  fire.position.set(0, 0.25, 3.4);
  [[0xff7a2d, 0.55, 1.5], [0xffc94d, 0.36, 1.1], [0xfff1c9, 0.18, 0.65]].forEach(([color, radius, height]) => {
    const flame = new Mesh(new ConeGeometry(radius, height, 7), new MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    flame.position.y = height / 2;
    fire.add(flame);
  });
  const glow = new PointLight(0xff9a4d, 0, 32, 1.4);
  glow.position.y = 2;
  fire.add(glow);
  camp.add(fire);
  return { camp, fire, glow };
}

/** Forte dos Reis Magos: a white five-pointed star on the reef. */
export function buildFort() {
  const fort = new Group();
  const white = paint(0xf6efe2);
  const star = (outer: number, inner: number) => {
    const shape = new Shape();
    for (let i = 0; i < 10; i++) {
      const [turn, reach] = [(i * Math.PI) / 5, i % 2 ? inner : outer];
      shape[i ? "lineTo" : "moveTo"](Math.sin(turn) * reach, Math.cos(turn) * reach);
    }
    shape.closePath();
    return shape;
  };
  const solid = (shape: Shape, height: number) => new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false }).rotateX(-Math.PI / 2);
  put(fort, new CylinderGeometry(11.5, 13, 3, 11), paint(0x5d483d), 0, -1);
  put(fort, solid(star(10.6, 6.4), 3.4), white, 0, 0.4);
  put(fort, solid(star(9.6, 5.7), 0.1), paint(0xdcc9a4), 0, 3.8);
  for (let i = 0; i < 5; i++) {
    const turn = (i * Math.PI * 2) / 5;
    put(fort, new CylinderGeometry(0.75, 0.75, 1.7, 9), white, Math.sin(turn) * 9.4, 4.6, Math.cos(turn) * 9.4);
    put(fort, new ConeGeometry(0.95, 0.9, 9), paint(0xc8532f), Math.sin(turn) * 9.4, 5.9, Math.cos(turn) * 9.4);
  }
  put(fort, box(4.6, 2.4, 3.4), white, 0, 5, -1);
  put(fort, new ConeGeometry(3.6, 1.6, 4).rotateY(Math.PI / 4).scale(1, 1, 0.78), paint(0xc8532f), 0, 7, -1);
  put(fort, box(1.5, 2.2, 0.3), paint(0x6b3f24), 0, 1.5, 7.1);
  return bake(fort);
}

/** A dromedary with its saddle, resting between rides. */
export function buildDromedary() {
  const animal = new Group();
  const coat = paint(0xc79a63);
  const dark = paint(0x7d5a38);
  put(animal, new SphereGeometry(1, 12, 10).scale(0.8, 0.85, 1.6), coat, 0, 2.7);
  put(animal, new SphereGeometry(0.75, 10, 8).scale(0.75, 1.05, 0.8), coat, 0, 3.5, -0.1);
  for (const [x, z] of [[-0.45, 1.05], [0.45, 1.05], [-0.45, -1.05], [0.45, -1.05]]) {
    put(animal, new CylinderGeometry(0.2, 0.13, 2.1, 7), coat, x, 1.1, z);
    put(animal, new CylinderGeometry(0.19, 0.22, 0.2, 8), dark, x, 0.1, z);
  }
  put(animal, new CapsuleGeometry(0.27, 1.5, 4, 8), coat, 0, 3.35, 1.95).rotation.x = 0.55;
  put(animal, new CapsuleGeometry(0.27, 0.55, 4, 8), coat, 0, 4.3, 2.55).rotation.x = 1.35;
  for (const x of [-0.17, 0.17]) {
    put(animal, new ConeGeometry(0.09, 0.25, 5), coat, x, 4.62, 2.25);
    put(animal, new SphereGeometry(0.055, 6, 6), paint(0x17110f), x * 1.5, 4.42, 2.6);
  }
  put(animal, box(1.75, 0.14, 1.5), paint(COLORS.waste), 0, 3.35, -0.1);
  for (const x of [-0.86, 0.86]) put(animal, box(0.1, 1, 1.5), paint(x < 0 ? COLORS.sun : COLORS.lagoon), x, 2.85, -0.1);
  put(animal, new CylinderGeometry(0.05, 0.05, 1.1, 5), dark, 0, 2.5, -1.65).rotation.x = 0.35;
  return bake(animal);
}

/** The launch pad of Barreira do Inferno, and a sounding rocket that can leave it. */
export function buildRocket() {
  const pad = new Group();
  const steel = paint(COLORS.waste);
  put(pad, new CylinderGeometry(4, 4.4, 1.2, 12), paint(0xb9bcbc), 0, 0.1);
  for (const x of [-2.6, -1.7]) for (const z of [-0.45, 0.45]) put(pad, box(0.14, 9, 0.14), steel, x, 5.1, z);
  for (let i = 0; i < 6; i++) put(pad, box(1.05, 0.12, 1.05), steel, -2.15, 1.6 + i * 1.6);
  put(pad, box(1.4, 0.16, 0.3), steel, -1.2, 7.2);
  const rocket = new Group();
  const [white, dark] = [paint(0xffffff), paint(COLORS.petrol)];
  put(rocket, new CylinderGeometry(0.5, 0.5, 6.4, 14), white, 0, 4);
  put(rocket, new CylinderGeometry(0.51, 0.51, 0.8, 14), paint(COLORS.sun), 0, 5.4);
  put(rocket, new ConeGeometry(0.5, 1.7, 14), dark, 0, 8.05);
  for (let i = 0; i < 4; i++) put(rocket, box(0.1, 1.5, 1).translate(0, 0, 0.9), dark, 0, 1.4).rotation.y = (i * Math.PI) / 2;
  return { pad: bake(pad), rocket: bake(rocket) };
}

/** A wall in the village somebody has painted. It is in Portuguese in both languages, as it would be. */
export function buildMural(fontFamily: string) {
  const mural = new Group();
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [1024, 320];
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#ffc94d";
  context.fillRect(0, 0, 1024, 320);
  // A sun coming up over two waves.
  context.fillStyle = "#ff5d52";
  context.beginPath();
  context.arc(850, 205, 120, 0, Math.PI * 2);
  context.fill();
  ["#2dd4bf", "#08303a"].forEach((color, i) => {
    context.fillStyle = color;
    context.beginPath();
    context.moveTo(0, 320);
    for (let x = 0; x <= 1024; x += 16) context.lineTo(x, 262 + i * 26 + Math.sin(x * 0.02 + i * 2) * 11);
    context.lineTo(1024, 320);
    context.fill();
  });
  context.fillStyle = "#08303a";
  context.font = `900 104px ${fontFamily}`;
  context.fillText("GENTE ANTES", 44, 122);
  context.fillText("DO LUCRO", 44, 222);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  put(mural, box(15, 5, 0.6), paint(0xf2e6d3), 0, 2);
  put(mural, box(15.4, 0.3, 0.9), paint(0xc8532f), 0, 4.6);
  const painting = put(mural, new PlaneGeometry(14.6, 4.56), new MeshLambertMaterial({ map }), 0, 2.15, 0.32);
  painting.castShadow = false;
  return mural;
}

/** A bottle with a note in it, larger than life so it can be spotted. */
export function buildBottle() {
  const bottle = new Group();
  const glass = new MeshLambertMaterial({ color: 0x6fd6b4, transparent: true, opacity: 0.55, depthWrite: false });
  const lying = new Group();
  lying.rotation.set(0.25, 0.6, 1.2);
  lying.position.y = 0.5;
  bottle.add(lying);
  put(lying, new CylinderGeometry(0.24, 0.24, 0.95, 8), paint(0xfff1c9));
  put(lying, new CylinderGeometry(0.45, 0.45, 1.5, 12), glass);
  put(lying, new CylinderGeometry(0.17, 0.42, 0.5, 12), glass, 0, 1);
  put(lying, new CylinderGeometry(0.17, 0.17, 0.45, 10), glass, 0, 1.45);
  put(lying, new CylinderGeometry(0.16, 0.14, 0.32, 8), paint(0xb98552), 0, 1.75);
  return bottle;
}

/** Someone standing on a board, facing where they are going (+z). */
export function buildSurfer(i: number) {
  const surfer = new Group();
  const skin = paint([0xc98d64, 0x8a5a3c, 0xe0ac82, 0x6b4329][i % 4]);
  const suit = paint([COLORS.petrol, COLORS.waste, 0x3f7fd0, COLORS.sun][i % 4]);
  put(surfer, new SphereGeometry(1, 14, 8).scale(0.42, 0.09, 1.7), paint([0xffffff, COLORS.sun, COLORS.lagoon, COLORS.waste][i % 4]), 0, 0.12);
  for (const z of [-0.45, 0.5]) put(surfer, new CapsuleGeometry(0.13, 0.55, 3, 7), skin, 0, 0.58, z).rotation.x = z * 0.7;
  put(surfer, new CapsuleGeometry(0.24, 0.5, 4, 8), suit, 0, 1.25, 0.08).rotation.x = 0.35;
  for (const side of [-1, 1]) put(surfer, new CapsuleGeometry(0.08, 0.62, 3, 6), skin, 0, 1.5, 0.2 + side * 0.5).rotation.x = side * 1.25;
  put(surfer, new SphereGeometry(0.22, 10, 8), skin, 0, 1.95, 0.35);
  put(surfer, new SphereGeometry(0.235, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), paint(0x17110f), 0, 1.99, 0.33);
  return bake(surfer);
}

/** The ship that stands for work done for companies abroad: a deck of containers from everywhere. */
export function buildShip() {
  const ship = new Group();
  const colors = [COLORS.lagoon, COLORS.waste, COLORS.sun, 0x3f7fd0, COLORS.foam].map(paint);
  const hull = new Shape();
  hull.moveTo(-3.6, -14);
  hull.lineTo(3.6, -14);
  hull.lineTo(3.6, 8);
  hull.quadraticCurveTo(3.4, 12, 0, 15.5);
  hull.quadraticCurveTo(-3.4, 12, -3.6, 8);
  hull.closePath();
  // Lying flat, the drawing's up becomes the ship's forward (+z).
  const slab = (height: number) => new ExtrudeGeometry(hull, { depth: height, bevelEnabled: false }).rotateX(Math.PI / 2);
  put(ship, slab(2.6), paint(COLORS.waste), 0, 0.9);
  put(ship, slab(2.4), paint(COLORS.petrol), 0, 3.2);
  put(ship, box(6.4, 6.2, 3), paint(0xffffff), 0, 6.2, -11.6);
  put(ship, box(7.4, 0.9, 2.6), paint(0x6fa9bd), 0, 8.4, -11.3);
  put(ship, new CylinderGeometry(0.7, 0.8, 2.4, 10), colors[1], 0, 10.4, -12.4);
  for (let row = 0; row < 6; row++) for (let col = 0; col < 3; col++) for (let level = 0; level < 2 + ((row * 2 + col) % 3); level++) {
    put(ship, box(2.05, 1.6, 2.75), colors[(row * 3 + col * 2 + level) % 5], (col - 1) * 2.15, 4 + level * 1.65, -7.8 + row * 2.9);
  }
  return bake(ship);
}
