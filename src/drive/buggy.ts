import {
  BoxGeometry, CanvasTexture, CapsuleGeometry, CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, IcosahedronGeometry, type Material,
  MeshLambertMaterial, Path, Shape, SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3,
} from "three";
import { bake, COLORS, paint, put } from "./models";

/** Smooth-shaded paint, for fibreglass and skin. */
const gloss = (color: number) => new MeshLambertMaterial({ color });
const box = (width: number, height: number, depth: number) => new BoxGeometry(width, height, depth);

/** A tube between two points. */
function tube(parent: Group, material: Material, from: [number, number, number], to: [number, number, number], radius = 0.055) {
  const a = new Vector3(...from);
  const b = new Vector3(...to);
  const mesh = put(parent, new CapsuleGeometry(radius, a.distanceTo(b), 3, 8), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), b.sub(a).normalize());
  return mesh;
}

/** Extrudes a side view (z forward, y up) across the width of the car, centred on x. */
function sideways(shape: Shape, width: number, bevel: number, x = 0) {
  const geometry = new ExtrudeGeometry(shape, { depth: width, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 14 });
  return geometry.rotateY(-Math.PI / 2).translate(x + width / 2, 0, 0);
}

function picture(width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

const WHEELS = [
  { x: 1.04, z: 1.28, radius: 0.54 },
  { x: -1.04, z: 1.28, radius: 0.54 },
  { x: 1.04, z: -1.22, radius: 0.62 },
  { x: -1.04, z: -1.22, radius: 0.62 },
];

/**
 * A Brazilian beach buggy: fibreglass tub, bulging fenders with black flares over fat tyres, bug-eye
 * headlights, flat windscreen, roll cage and a bench on the back. On water it grows a hull and an outboard.
 */
export function buildBuggy(fontFamily: string) {
  const car = new Group();
  const body = new Group();
  car.add(body);
  body.add(buildBody(fontFamily), buildDriver());

  const hull = buildHull();
  const motor = buildOutboard();
  body.add(hull, motor);

  const black = paint(0x1d2527);
  const rim = gloss(0xf4f4ee);
  const wheels = WHEELS.map(({ x, z, radius }) => {
    const mount = new Group();
    const roll = new Group();
    mount.position.set(x, radius, z);
    const parts = new Group();
    put(parts, new CylinderGeometry(radius, radius, 0.5, 20).rotateZ(Math.PI / 2), black);
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      put(parts, box(0.52, 0.07, 0.11), black, 0, Math.cos(angle) * radius, Math.sin(angle) * radius).rotation.x = angle;
    }
    put(parts, new CylinderGeometry(radius * 0.6, radius * 0.6, 0.52, 14).rotateZ(Math.PI / 2), rim);
    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      put(parts, new CylinderGeometry(0.075, 0.075, 0.54, 8).rotateZ(Math.PI / 2), black, 0, Math.cos(angle) * radius * 0.38, Math.sin(angle) * radius * 0.38);
    }
    roll.add(bake(parts));
    mount.add(roll);
    car.add(mount);
    return { mount, roll, radius, side: Math.sign(x), front: z > 0 };
  });

  return {
    car,
    body,
    wheels,
    propeller: motor.getObjectByName("propeller")!,
    /** 0 is a buggy, 1 is a boat, and anything between is the change happening. */
    setBoat(amount: number) {
      hull.visible = motor.visible = amount > 0.02;
      hull.scale.set(0.75 + 0.25 * amount, Math.max(0.01, amount), 0.8 + 0.2 * amount);
      motor.scale.setScalar(Math.max(0.01, amount));
      motor.rotation.x = (1 - amount) * 1.8;
      for (const { mount, side, radius } of wheels) {
        // The wheels tuck up under the fenders and lie flat, clear of the water.
        mount.position.y = radius + amount * 0.36;
        mount.position.x = side * (1.04 + amount * 0.3);
        mount.rotation.z = side * amount * (Math.PI / 2);
      }
    },
  };
}

function buildBody(fontFamily: string) {
  const parts = new Group();
  const red = gloss(COLORS.waste);
  const dark = paint(0x1d2527);
  const light = gloss(COLORS.foam);
  const lagoon = gloss(COLORS.lagoon);
  const chrome = gloss(0xd5dcdc);

  const side = new Shape();
  side.moveTo(-1.82, 0.62);
  side.lineTo(1.5, 0.52);
  side.quadraticCurveTo(1.98, 0.56, 1.94, 0.78);
  side.quadraticCurveTo(1.86, 1.02, 1.35, 1.07);
  side.lineTo(0.72, 1.2);
  side.lineTo(0.58, 1.18);
  side.quadraticCurveTo(0.5, 0.84, 0.3, 0.82);
  side.lineTo(-0.42, 0.82);
  side.quadraticCurveTo(-0.62, 0.86, -0.7, 1.16);
  side.lineTo(-1.72, 1.24);
  side.quadraticCurveTo(-2.0, 1.2, -1.98, 0.9);
  side.closePath();
  put(parts, sideways(side, 1.22, 0.1), red);
  put(parts, box(1.26, 0.1, 3), dark, 0, 0.5);
  // Raised spine on the bonnet, and a stripe along each flank.
  put(parts, box(0.42, 0.06, 0.62), light, 0, 1.235, 1.04).rotation.x = 0.2;
  for (const x of [-0.73, 0.73]) put(parts, box(0.03, 0.1, 1.15), lagoon, x, 0.7, 0.02);

  for (const { x, z, radius } of WHEELS) {
    const arch = (outer: number, inner: number) => {
      const shape = new Shape();
      shape.absarc(z, radius, outer, 0.12, Math.PI - 0.12, false);
      shape.absarc(z, radius, inner, Math.PI - 0.12, 0.12, true);
      return shape;
    };
    const out = Math.sign(x);
    put(parts, sideways(arch(radius + 0.24, radius + 0.08), 0.56, 0.05, x - out * 0.06), red);
    put(parts, sideways(arch(radius + 0.27, radius + 0.07), 0.08, 0.03, x + out * 0.27), dark);
    put(parts, box(0.4, 0.3, 0.9), red, out * 0.68, radius + 0.42, z);
  }

  const lens = new MeshLambertMaterial({ color: 0xfffbe6, emissive: 0xffefb0, emissiveIntensity: 0.55 });
  for (const x of [-0.98, 0.98]) {
    const z = 1.78;
    put(parts, new SphereGeometry(0.23, 14, 10).scale(1, 1, 0.8), red, x, 1.1, z);
    put(parts, new CylinderGeometry(0.21, 0.21, 0.1, 18).rotateX(Math.PI / 2), chrome, x, 1.1, z + 0.14);
    put(parts, new SphereGeometry(0.175, 14, 10).scale(1, 1, 0.5), lens, x, 1.1, z + 0.19);
    put(parts, new CylinderGeometry(0.1, 0.1, 0.06, 12).rotateX(Math.PI / 2), new MeshLambertMaterial({ color: 0xb3261e, emissive: 0x7a1510 }), x * 0.62, 1.02, -2.1);
  }
  // Nudge bar at the front, bumper and the air-cooled engine at the back.
  for (const y of [0.55, 0.85]) tube(parts, light, [-0.6, y, 2.14], [0.6, y, 2.14], 0.05);
  for (const x of [-0.42, 0.42]) tube(parts, light, [x, 0.45, 2.12], [x, 0.98, 2.12], 0.05);
  tube(parts, light, [-0.85, 0.62, -2.12], [0.85, 0.62, -2.12], 0.06);
  put(parts, box(0.72, 0.36, 0.4), dark, 0, 0.62, -1.98);
  for (const x of [-0.3, 0.3]) tube(parts, chrome, [x, 0.42, -1.8], [x * 1.3, 0.5, -2.3], 0.065);

  // Windscreen: a flat frame in body colour, leaning back a little.
  const frame = new Shape([new Vector2(-0.72, 0), new Vector2(0.72, 0), new Vector2(0.64, 0.68), new Vector2(-0.64, 0.68)]);
  frame.holes.push(new Path([new Vector2(-0.63, 0.08), new Vector2(-0.56, 0.6), new Vector2(0.56, 0.6), new Vector2(0.63, 0.08)]));
  const screen = put(parts, new ExtrudeGeometry(frame, { depth: 0.05, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1 }), red, 0, 1.17, 0.68);
  screen.rotation.x = -0.3;

  // Roll cage, open above the driver.
  for (const x of [-0.66, 0.66]) {
    tube(parts, light, [x, 1.1, -0.78], [x * 0.92, 2.28, -0.86]);
    tube(parts, light, [x * 0.92, 2.28, -0.86], [x, 1.2, -1.78]);
    tube(parts, light, [x * 0.92, 2.26, -0.86], [x * 0.94, 1.86, 0.48], 0.045);
  }
  tube(parts, light, [-0.61, 2.28, -0.86], [0.61, 2.28, -0.86]);

  // Seats, the bench where passengers sit on the back, and the steering wheel.
  for (const x of [-0.36, 0.36]) {
    put(parts, box(0.52, 0.14, 0.5), dark, x, 0.95, -0.12);
    put(parts, box(0.5, 0.5, 0.12), dark, x, 1.18, -0.42).rotation.x = -0.16;
  }
  put(parts, box(1.16, 0.14, 0.62), dark, 0, 1.32, -1.3);
  const wheel = put(parts, new TorusGeometry(0.19, 0.028, 6, 18), dark, 0.36, 1.36, 0.42);
  wheel.rotation.x = -0.6;

  const plate = picture(256, 80, (context) => {
    context.fillStyle = "#f3faf9";
    context.fillRect(0, 0, 256, 80);
    context.fillStyle = "#08303a";
    context.font = `800 58px ${fontFamily}`;
    context.textAlign = "center";
    context.fillText("NATAL", 128, 61);
  });
  put(parts, box(0.78, 0.24, 0.03), new MeshLambertMaterial({ map: plate }), 0, 1.0, -2.1).rotation.y = Math.PI;
  return bake(parts);
}

/** Curly black hair, thin rectangular glasses, moustache, goatee, earrings, black tank top and a fully tattooed right arm. */
function buildDriver() {
  const parts = new Group();
  const skin = gloss(0xc98d64);
  const black = gloss(0x16181b);
  const hair = paint(0x17110f);
  const metal = new MeshLambertMaterial({ color: 0xffffff, emissive: 0x9aa5a8, emissiveIntensity: 0.6 });
  const steel = gloss(0x56646b);
  const ink = new MeshLambertMaterial({ map: tattoo() });

  put(parts, new CylinderGeometry(0.25, 0.2, 0.52, 14).scale(1, 1, 0.62), black, 0, 0.3);
  put(parts, new SphereGeometry(0.25, 14, 8).scale(1, 0.36, 0.62), skin, 0, 0.555);
  for (const x of [-0.13, 0.13]) {
    const strap = put(parts, new TorusGeometry(0.13, 0.034, 6, 10, Math.PI).rotateY(Math.PI / 2), black, x, 0.525);
    strap.scale.set(1.5, 0.95, 1);
  }
  put(parts, new CylinderGeometry(0.085, 0.1, 0.2, 10), skin, 0, 0.7);

  // His right is -x. Shoulder, elbow, hand on the wheel.
  const arm = (side: 1 | -1, material: Material) => {
    const shoulder: [number, number, number] = [side * 0.29, 0.52, 0];
    const elbow: [number, number, number] = [side * 0.42, 0.26, 0.16];
    put(parts, new SphereGeometry(0.105, 12, 8), material, ...shoulder);
    tube(parts, material, shoulder, elbow, 0.08);
    tube(parts, material, elbow, [side * 0.17, 0.33, 0.47], 0.066);
    put(parts, new SphereGeometry(0.075, 10, 8), side < 0 ? ink : skin, side * 0.16, 0.34, 0.5);
  };
  arm(1, skin);
  arm(-1, ink);

  const head = new Group();
  head.position.set(0, 0.98, 0.02);
  parts.add(head);
  put(head, new SphereGeometry(0.21, 18, 14).scale(0.92, 1.08, 0.98), skin);
  put(head, new SphereGeometry(0.15, 14, 10).scale(1, 0.8, 1), skin, 0, -0.13, 0.05);
  put(head, new SphereGeometry(0.036, 8, 6).scale(0.9, 1.2, 1), skin, 0, -0.02, 0.21);
  for (const side of [-1, 1]) {
    put(head, new SphereGeometry(0.052, 8, 8).scale(0.5, 1, 0.8), skin, side * 0.2, -0.02, 0);
    put(head, new TorusGeometry(0.032, 0.011, 6, 12).rotateY(Math.PI / 2), metal, side * 0.217, -0.095, 0.005);
    put(head, new SphereGeometry(0.02, 8, 6), black, side * 0.078, 0.028, 0.193);
    const [inner, outer, top, low] = [side * 0.018, side * 0.142, 0.07, -0.022];
    const rim: [number, number, number][] = [[inner, top, 0.222], [outer, top, 0.205], [outer, low, 0.205], [inner, low, 0.222]];
    rim.forEach((corner, i) => tube(head, i ? steel : black, corner, rim[(i + 1) % 4], 0.0065));
    tube(head, black, [side * 0.148, 0.04, 0.2], [side * 0.205, 0.03, 0.02], 0.008);
    put(head, new CapsuleGeometry(0.012, 0.055, 3, 6).rotateZ(Math.PI / 2 - side * 0.12), hair, side * 0.08, 0.115, 0.195);
    put(head, new CapsuleGeometry(0.019, 0.055, 3, 8).rotateZ(Math.PI / 2 + side * 0.32), hair, side * 0.042, -0.078, 0.212);
  }
  tube(head, black, [-0.018, 0.035, 0.222], [0.018, 0.035, 0.222], 0.008);
  put(head, new TorusGeometry(0.05, 0.011, 5, 12, Math.PI * 0.8).rotateZ(Math.PI * 1.1), gloss(0xa9553f), 0, -0.092, 0.2);

  put(head, new SphereGeometry(0.066, 12, 8).scale(1.05, 0.8, 0.55), hair, 0, -0.19, 0.165);

  // Curls: small lumps over the crown, tighter and shorter on the sides and the nape.
  const curl = new IcosahedronGeometry(1, 0);
  const count = 150;
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / count) * 1.28;
    const around = i * 2.39996;
    const flat = Math.sqrt(Math.max(0, 1 - y * y));
    const [x, z] = [Math.cos(around) * flat, Math.sin(around) * flat];
    const face = z > 0.42 && y < 0.62;
    const overEar = Math.abs(x) > 0.75 && y < 0.05 && z > -0.3;
    if (face || overEar) continue;
    const top = y > 0.45 ? 1 : 0.62;
    const lump = put(head, curl, hair, x * 0.205, 0.03 + y * 0.225, z * 0.21 - 0.012);
    lump.scale.setScalar((0.052 + ((i * 7) % 5) * 0.005) * top);
    lump.rotation.set(i, i * 2, 0);
  }

  const driver = bake(parts);
  driver.position.set(0.36, 0.98, -0.16);
  driver.scale.setScalar(1.22);
  return driver;
}

/** A blackwork sleeve: bands, leaves, triangles and dots, dense enough to read as fully tattooed. */
function tattoo() {
  return picture(256, 256, (context) => {
    context.fillStyle = "#c98d64";
    context.fillRect(0, 0, 256, 256);
    context.fillStyle = context.strokeStyle = "#1d2b30";
    context.lineWidth = 7;
    for (let y = 0; y < 256; y += 64) {
      context.fillRect(0, y, 256, 13);
      for (let x = 0; x < 256; x += 32) {
        context.beginPath();
        if ((y / 64) % 2) {
          context.moveTo(x, y + 18);
          context.lineTo(x + 32, y + 18);
          context.lineTo(x + 16, y + 46);
          context.fill();
          context.fillRect(x + 28, y + 40, 9, 9);
        } else {
          context.ellipse(x + 16, y + 38, 8, 21, x % 64 ? 0.5 : -0.5, 0, Math.PI * 2);
          context.fill();
          context.stroke(new Path2D(`M${x} ${y + 18}q16 20 0 42`));
        }
      }
    }
  });
}

function buildHull() {
  const parts = new Group();
  const outline = (grow: number) => {
    const shape = new Shape();
    shape.moveTo(-1.1 - grow, -2.35 - grow);
    shape.lineTo(1.1 + grow, -2.35 - grow);
    shape.quadraticCurveTo(1.55 + grow, 0.4, 1.12 + grow, 1.6);
    shape.quadraticCurveTo(0.7, 2.75, 0, 3.15 + grow * 2);
    shape.quadraticCurveTo(-0.7, 2.75, -1.12 - grow, 1.6);
    shape.quadraticCurveTo(-1.55 - grow, 0.4, -1.1 - grow, -2.35 - grow);
    return shape;
  };
  const layer = (grow: number, height: number, top: number, color: number) =>
    put(parts, new ExtrudeGeometry(outline(grow), { depth: height, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 10 }).rotateX(Math.PI / 2), gloss(color), 0, top);
  layer(-0.16, 0.25, 0.22, COLORS.petrol);
  layer(0, 0.3, 0.52, COLORS.foam);
  layer(0.09, 0.08, 0.64, COLORS.lagoon);
  return bake(parts);
}

function buildOutboard() {
  const motor = new Group();
  const parts = new Group();
  put(parts, new SphereGeometry(0.3, 12, 10).scale(0.85, 1, 1.15), gloss(0x26343a), 0, 0.5, -0.1);
  put(parts, box(0.4, 0.07, 0.5), gloss(COLORS.lagoon), 0, 0.42, -0.1);
  put(parts, box(0.16, 0.95, 0.24), gloss(0x26343a), 0, -0.05, -0.12);
  const propeller = new Group();
  propeller.name = "propeller";
  propeller.position.set(0, -0.45, -0.3);
  for (let i = 0; i < 3; i++) {
    const blade = put(propeller, box(0.1, 0.24, 0.03), new MeshLambertMaterial({ color: 0xd5dcdc, side: DoubleSide }));
    blade.rotation.z = (i / 3) * Math.PI * 2;
    blade.translateY(0.13);
  }
  motor.add(bake(parts), propeller);
  motor.position.set(0, 0.72, -2.42);
  return motor;
}
