import {
  BoxGeometry, type BufferGeometry, CanvasTexture, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, type Material, Matrix4, Mesh, MeshLambertMaterial,
  type Object3D, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, TorusGeometry,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { ProjectId } from "./terrain";

export const COLORS = {
  lagoon: 0x2dd4bf,
  petrol: 0x08303a,
  foam: 0xf3faf9,
  waste: 0xff5d52,
  sun: 0xffc94d,
} as const;

export const paint = (color: number) => new MeshLambertMaterial({ color, flatShading: true });
const box = (width: number, height: number, depth: number) => new BoxGeometry(width, height, depth);

/** Adds a shadow-casting mesh to a parent and returns it. */
export function put(parent: Object3D, geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function buildPalm(random: () => number) {
  const palm = new Group();
  const height = 4.5 + random() * 3;
  put(palm, new CylinderGeometry(0.13, 0.26, height, 6), bark, 0, height / 2);
  for (let i = 0; i < 8; i++) {
    put(palm, frond, i % 2 ? leaf : leafLight, 0, height).rotation.set(0.15 + random() * 0.45, i * 0.785, 0, "YXZ");
  }
  return palm;
}
const bark = paint(0x9a7654);
const leaf = paint(0x1d7a4a);
const leafLight = paint(0x379a55);
const frond = new ConeGeometry(0.42, 3.2, 4).rotateX(Math.PI / 2).translate(0, 0, 1.6).scale(1, 0.16, 1);

/** Bakes everything inside a group into one mesh per material, so hundreds of parts cost a few draw calls. */
export function bake(source: Object3D) {
  source.updateMatrixWorld(true);
  const toSource = new Matrix4().copy(source.matrixWorld).invert();
  const parts = new Map<Material, BufferGeometry[]>();
  source.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const geometry = (object.geometry.index ? object.geometry.toNonIndexed() : object.geometry.clone()) as BufferGeometry;
    geometry.applyMatrix4(new Matrix4().multiplyMatrices(toSource, object.matrixWorld));
    parts.set(object.material, [...(parts.get(object.material) ?? []), geometry]);
  });
  const baked = new Group();
  baked.position.copy(source.position);
  baked.quaternion.copy(source.quaternion);
  baked.scale.copy(source.scale);
  for (const [material, geometries] of parts) put(baked, mergeGeometries(geometries), material);
  return baked;
}

const timber = paint(0xb98552);
const tone = {
  lagoon: paint(COLORS.lagoon), petrol: paint(COLORS.petrol), foam: paint(COLORS.foam),
  waste: paint(COLORS.waste), sun: paint(COLORS.sun), blue: paint(0x3f7fd0),
};

/** One recognisable object per project, each on its own deck. Probatum's chain links are returned so they can sway. */
export function buildLandmark(id: ProjectId) {
  const group = new Group();
  put(group, new CylinderGeometry(4.3, 4, 0.9, 20), timber, 0, 0.1);
  put(group, new CylinderGeometry(4.5, 4.5, 0.3, 20), tone.foam, 0, 0.5);
  const model = new Group();
  model.position.y = 0.6;
  model.scale.setScalar(id === "novas" ? 0.62 : 0.72);
  group.add(model);
  const swaying: Mesh[] = [];
  MODELS[id](model, swaying);
  return { group, swaying };
}

const { lagoon, petrol, foam, waste, sun, blue } = tone;
const MODELS: Record<ProjectId, (group: Group, swaying: Mesh[]) => void> = {
  aferium(group) {
    const bubble = (color: Material, dots: Material, x: number, y: number, z: number, tail: number) => {
      put(group, box(6.4, 3.4, 1.1), color, x, y, z);
      put(group, new ConeGeometry(0.9, 1.8, 4), color, x + tail, y - 2.2, z).rotation.z = Math.PI + tail * 0.12;
      for (const dot of [-1.6, 0, 1.6]) put(group, new CylinderGeometry(0.45, 0.45, 0.3, 14).rotateX(Math.PI / 2), dots, x + dot, y, z + 0.65);
    };
    bubble(blue, foam, -1, 7.6, 0, -2);
    bubble(foam, petrol, 1.4, 3.6, 0.9, 2);
  },
  novas(group) {
    const tyre = new CylinderGeometry(0.95, 0.95, 0.7, 14).rotateX(Math.PI / 2);
    put(group, box(10, 4.6, 3.8), foam, -1.6, 3.9);
    put(group, box(10.1, 0.8, 3.9), lagoon, -1.6, 3.4);
    put(group, box(2.8, 3.7, 3.6), waste, 5.1, 3);
    put(group, box(0.3, 1.4, 2.9), petrol, 6.5, 3.8);
    for (const x of [-5, -2.7, 4.9]) for (const z of [-1.8, 1.8]) put(group, tyre, petrol, x, 0.95, z);
  },
  // A gate that stays shut until the checks pass.
  devkit(group) {
    for (const x of [-3.9, 3.9]) put(group, box(1.2, 7.6, 1.2), petrol, x, 3.8);
    put(group, box(9.6, 1.5, 1.4), petrol, 0, 7.9);
    for (let i = 0; i < 6; i++) put(group, box(1.12, 0.9, 0.5), i % 2 ? foam : waste, -2.8 + i * 1.12, 2.7);
    [lagoon, lagoon, lagoon, sun].forEach((light, i) => put(group, new CylinderGeometry(0.42, 0.42, 0.3, 14).rotateX(Math.PI / 2), light, -2.7 + i * 1.8, 7.9, 0.8));
  },
  // A signed document with its seal.
  p7s(group) {
    put(group, box(6.2, 8.6, 0.7), foam, 0, 4.6);
    [4, 4.6, 3.2, 4.4].forEach((width, i) => put(group, box(width, 0.45, 0.3), petrol, (width - 4.6) / 2, 7.6 - i * 1.15, 0.4));
    put(group, new CylinderGeometry(1.35, 1.35, 0.5, 12).rotateX(Math.PI / 2), waste, 1.5, 2, 0.5);
    for (const x of [1, 2]) put(group, box(0.6, 1.8, 0.3), waste, x, 0.7, 0.4);
  },
  // An entrance ticket with its bar code.
  tickets(group) {
    put(group, box(9, 4.8, 0.7), sun, 0, 4.4);
    put(group, box(0.25, 4.8, 0.8), petrol, 1.6, 4.4);
    [0.5, 0.25, 0.4, 0.2, 0.5].forEach((width, i) => put(group, box(width, 3.2, 0.3), petrol, 2.3 + i * 0.5, 4.4, 0.35));
    put(group, box(4, 0.7, 0.3), waste, -1.8, 5.4, 0.35);
    put(group, box(2.8, 0.45, 0.3), petrol, -2.4, 3.9, 0.35);
    for (const x of [-3, 3]) put(group, box(0.5, 2.4, 0.5), petrol, x, 1);
  },
  gridelo(group) {
    const tiles = [waste, lagoon, sun, foam, lagoon, waste, sun, foam, lagoon];
    put(group, box(9, 9.4, 0.8), petrol, 0, 6);
    for (const x of [-3, 3]) put(group, box(0.7, 2, 0.7), petrol, x, 0.8);
    tiles.forEach((color, i) => put(group, box(2.5, 2.6, 0.5), color, ((i % 3) - 1) * 2.8, 3.2 + Math.floor(i / 3) * 2.85, 0.4));
  },
  probatum(group, swaying) {
    for (let i = 0; i < 5; i++) {
      const link = put(group, new TorusGeometry(1.35, 0.38, 8, 18).scale(0.8, 1.15, 1), [lagoon, foam, waste, foam, lagoon][i], 0, 1.6 + i * 2.05);
      link.rotation.y = (i % 2) * (Math.PI / 2);
      swaying.push(link);
    }
  },
  // A duty roster: a calendar with the shifts filled in.
  rota(group) {
    put(group, box(8, 7.4, 0.7), foam, 0, 4.4);
    put(group, box(8.1, 1.7, 0.9), blue, 0, 7.4);
    for (const x of [-2.4, 2.4]) put(group, box(0.5, 1.6, 0.5), petrol, x, 8.5);
    for (let i = 0; i < 15; i++) put(group, box(1.15, 1.25, 0.3), [0, 4, 5, 9, 13].includes(i) ? blue : i % 7 === 2 ? sun : lagoon, ((i % 5) - 2) * 1.45, 5.5 - Math.floor(i / 5) * 1.6, 0.4);
  },
  pje(group) {
    put(group, box(5.6, 10.6, 0.9), petrol, 0, 5.4);
    put(group, box(4.9, 9.2, 0.3), foam, 0, 5.5, 0.4);
    for (const x of [-1.6, -0.55, 0.55, 1.6]) put(group, new CylinderGeometry(0.26, 0.3, 2.8, 8), lagoon, x, 4.8, 0.8);
    for (const y of [3.2, 6.4]) put(group, box(4.3, 0.45, 0.8), lagoon, 0, y, 0.8);
    put(group, new CylinderGeometry(0, 2.5, 1.3, 4).rotateY(Math.PI / 4).scale(1, 1, 0.3), waste, 0, 7.3, 0.8);
  },
  // A ball carved out of small cubes, with a bite taken out.
  sculptor(group) {
    for (let x = -3; x <= 3; x++) for (let y = -3; y <= 3; y++) for (let z = -3; z <= 3; z++) {
      const radius = Math.hypot(x, y, z);
      if (radius > 3.3 || radius < 2.2 || (x > 0 && y > 0 && z > 0)) continue;
      put(group, box(1.1, 1.1, 1.1), (x + y + z) % 2 ? waste : sun, x * 1.15, 4.4 + y * 1.15, z * 1.15);
    }
  },
  // A balance board with one bar per sensor.
  wii(group) {
    put(group, box(9, 1, 5.4), foam, 0, 1);
    for (const x of [-2.1, 2.1]) put(group, box(3, 0.2, 4.2), lagoon, x, 1.6);
    [[-3.6, -2, 4.6, waste], [3.6, -2, 3, sun], [-3.6, 2, 2, blue], [3.6, 2, 3.8, petrol]].forEach(([x, z, height, color]) =>
      put(group, box(0.9, height as number, 0.9), color as Material, x as number, 1.5 + (height as number) / 2, z as number));
  },
  // A door that opens to the arm wearing the armband.
  myo(group) {
    const skin = paint(0xc98d64);
    for (const x of [-4.2, 0.4]) put(group, box(0.6, 8.6, 0.9), petrol, x, 4.3);
    put(group, box(5.2, 0.6, 0.9), petrol, -1.9, 8.5);
    const door = new Group();
    door.position.set(-3.9, 0, 0);
    door.rotation.y = -0.85;
    group.add(door);
    put(door, box(3.9, 8, 0.35), lagoon, 2, 4.1);
    put(door, new CylinderGeometry(0.28, 0.28, 0.9, 10).rotateX(Math.PI / 2), sun, 3.4, 4);
    put(group, new CylinderGeometry(0.72, 1.05, 5.4, 12), skin, 3.6, 2.7, 0.6);
    for (let i = 0; i < 8; i++) {
      const plate = put(group, box(0.72, 1.5, 0.35), petrol, 3.6 + Math.sin(i * 0.785) * 1.02, 2.6, 0.6 + Math.cos(i * 0.785) * 1.02);
      plate.rotation.y = i * 0.785;
    }
    put(group, box(1.7, 1.7, 0.75), skin, 3.6, 6.1, 0.6);
    for (let i = 0; i < 4; i++) put(group, box(0.36, 1.5 - Math.abs(i - 1.5) * 0.2, 0.5), skin, 2.95 + i * 0.44, 7.5, 0.6);
    put(group, box(0.4, 1.3, 0.5), skin, 2.5, 6.3, 0.6).rotation.z = 0.7;
  },
};

/** "Dubai": the grey floating platform where Ponta Negra's swimmers stop to rest, with a flag and a few of them around it. */
export function buildDubai() {
  const platform = new Group();
  const cube = box(0.94, 0.7, 0.94);
  const grey = paint(0xc3c9cc);
  const [skin, darkSkin] = [paint(0xc98d64), paint(0x8a5a3c)];
  for (let x = 0; x < 7; x++) for (let z = 0; z < 5; z++) put(platform, cube, grey, x - 3, 0.25, z - 2);
  for (const z of [-2.52, 2.52]) put(platform, box(6.6, 0.22, 0.14), sun, 0, 0.35, z);
  for (const x of [-3.52, 3.52]) put(platform, box(0.14, 0.22, 4.6), sun, x, 0.35, 0);
  put(platform, new CylinderGeometry(0.05, 0.05, 5.2, 8), foam, 0.6, 3.1, -0.6);
  put(platform, box(1.7, 1.05, 0.06), sun, 1.5, 5.1, -0.6);
  // Resting on the edge, feet in the water.
  [[-2, 2.1, blue, skin], [0.2, 2.1, waste, darkSkin], [2.4, 2.1, petrol, skin]].forEach(([x, z, suit, tan]) => {
    const [at, depth] = [x as number, z as number];
    put(platform, box(0.55, 0.45, 0.45), suit as Material, at, 0.82, depth);
    put(platform, new CylinderGeometry(0.3, 0.24, 0.75, 8), tan as Material, at, 1.35, depth);
    put(platform, new IcosahedronGeometry(0.27, 1), tan as Material, at, 1.98, depth);
    put(platform, new SphereGeometry(0.29, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), petrol, at, 2.02, depth - 0.03);
    for (const leg of [-0.15, 0.15]) put(platform, box(0.2, 0.95, 0.2), tan as Material, at + leg, 0.35, depth + 0.5);
  });
  // In the water, with bright caps and rescue floats.
  [[-4.9, 1.6, sun], [4.7, 2.4, waste], [-1.4, 4.7, foam], [2.4, 4.6, sun], [4.6, -2, blue], [-4.4, -2.4, waste]].forEach(([x, z, cap], i) => {
    const [at, depth] = [x as number, z as number];
    put(platform, new IcosahedronGeometry(0.3, 1), i % 2 ? darkSkin : skin, at, 0.2, depth);
    put(platform, new SphereGeometry(0.33, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), cap as Material, at, 0.28, depth);
    put(platform, box(0.3, 0.16, 0.9), waste, at + 0.7, 0.08, depth - 0.3);
  });
  return platform;
}

/** What a sign says; projects also carry the year they started. */
export interface SignText {
  text: string;
  year?: string;
}

/** A sign that keeps its size on screen, so it can be read from a distance. */
export function buildSign({ text, year }: SignText, fontFamily: string) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d")!;
  const font = `700 44px ${fontFamily}`;
  context.font = font;
  const yearWidth = year ? context.measureText(year).width + 18 : 0;
  canvas.width = Math.ceil(context.measureText(text).width + yearWidth) + 56;
  canvas.height = 72;
  context.font = font;
  context.fillStyle = "#08303a";
  context.beginPath();
  context.roundRect(0, 0, canvas.width, canvas.height, 36);
  context.fill();
  if (year) {
    context.fillStyle = "#2dd4bf";
    context.fillText(year, 28, 51);
  }
  context.fillStyle = "#f3faf9";
  context.fillText(text, 28 + yearWidth, 51);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const sign = new Sprite(new SpriteMaterial({ map, fog: false, depthTest: false, transparent: true, sizeAttenuation: false }));
  sign.renderOrder = 2;
  // The world slides names into the picture, which the renderer does not take into account when it skips what is outside.
  sign.frustumCulled = false;
  const size = year ? 0.03 : 0.04;
  sign.scale.set((size * canvas.width) / canvas.height, size, 1);
  return sign;
}

/** A round white patch with soft edges, for foam. */
export function softSpot() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const context = canvas.getContext("2d")!;
  const fade = context.createRadialGradient(32, 32, 4, 32, 32, 32);
  fade.addColorStop(0, "rgba(255,255,255,0.9)");
  fade.addColorStop(0.55, "rgba(255,255,255,0.5)");
  fade.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = fade;
  context.fillRect(0, 0, 64, 64);
  return new CanvasTexture(canvas);
}
