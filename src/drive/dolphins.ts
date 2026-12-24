import { CapsuleGeometry, ConeGeometry, Group, MeshLambertMaterial, SphereGeometry } from "three";
import { fuse } from "./family";
import { put } from "./models";
import { smoothstep, WATER } from "./terrain";

/** Three dolphins off the beach behind the hill. */

interface Spot {
  x: number;
  z: number;
}

/** They swim round and round here, in deep water. */
const HAUNT = { x: -55.5, z: -160, across: 8, along: 18 };
const PACE = 0.55;
/** Seconds from one leap to the next, how long one takes, and how far behind the one ahead each dolphin is. */
const EVERY = 5;
const LEAP = 2;
const BEHIND = 1.1;
/** From how deep they come, out of sight, and how high they go. */
const DEEP = WATER - 2.4;
const HIGH = WATER + 2.6;
/** They stay down when the buggy is this close to them, and leap freely from the second distance on. */
const SHY = [10, 18] as const;
/** Beyond this the hill, or the haze far out at sea, hides them, so they are not drawn. */
const SIGHT = 270;

/** One dolphin, nose towards +z, larger than life so that it can be told from the beach. */
function buildDolphin() {
  const parts = new Group();
  const [back, belly, dark] = [0x6d8796, 0xdbe6e8, 0x16242b].map((color) => new MeshLambertMaterial({ color }));
  put(parts, new SphereGeometry(1, 18, 14).scale(0.46, 0.5, 1.35), back, 0, 0, 0.2);
  put(parts, new SphereGeometry(1, 16, 12).scale(0.4, 0.4, 1.15), belly, 0, -0.14, 0.3);
  put(parts, new SphereGeometry(0.36, 14, 10), back, 0, 0.04, 1.25);
  put(parts, new CapsuleGeometry(0.1, 0.36, 4, 10).rotateX(Math.PI / 2).scale(1.2, 0.8, 1), back, 0, -0.06, 1.68);
  put(parts, new ConeGeometry(0.36, 1.5, 12).rotateX(-Math.PI / 2), back, 0, -0.06, -1.35).rotation.x = -0.12;
  put(parts, new ConeGeometry(0.3, 0.75, 8).scale(0.22, 1, 1), back, 0, 0.62, -0.1).rotation.x = -0.6;
  for (const side of [-1, 1]) {
    put(parts, new ConeGeometry(0.2, 0.8, 8).scale(1, 1, 0.25), back, side * 0.5, -0.3, 0.6).rotation.set(-0.7, 0, side * 2.2);
    put(parts, new ConeGeometry(0.24, 0.85, 8).scale(1, 1, 0.25).rotateX(-Math.PI / 2), back, side * 0.3, -0.16, -2).rotation.y = side * -0.95;
    put(parts, new SphereGeometry(0.045, 8, 6), dark, side * 0.31, 0.07, 1.42);
  }
  const dolphin = fuse(parts);
  dolphin.name = "dolphin";
  dolphin.rotation.order = "YXZ";
  return dolphin;
}

export function buildDolphins() {
  const pod = [0, 1, 2].map(buildDolphin);

  /**
   * Where they are follows from the time and the buggy alone. When calm they rest at the surface, but still make way for a boat.
   * `splash` is called where one breaks the surface.
   */
  function swim(time: number, buggy: Spot, calm: boolean, sea: (x: number, z: number) => number, splash: (x: number, y: number, z: number) => void) {
    const near = Math.hypot(buggy.x - HAUNT.x, buggy.z - HAUNT.z) < SIGHT;
    pod.forEach((dolphin, i) => {
      const own = calm ? -i * 1.4 : time - i * BEHIND;
      const angle = own * PACE;
      // Each on its own ring, so that they never swim into each other.
      const [across, along] = [HAUNT.across + (i - 1) * 1.5, HAUNT.along + (i - 1) * 1.5];
      const x = HAUNT.x + across * Math.cos(angle);
      const z = HAUNT.z + along * Math.sin(angle);
      const [vx, vz] = [-across * PACE * Math.sin(angle), along * PACE * Math.cos(angle)];
      const free = smoothstep(...SHY, Math.hypot(buggy.x - x, buggy.z - z));
      const part = (((own % EVERY) + EVERY) % EVERY) / LEAP;
      const arc = calm || part > 1 ? 0 : 4 * part * (1 - part);
      const top = calm ? sea(x, z) + 0.05 : DEEP + (HIGH - DEEP) * arc;
      const climb = arc ? ((HIGH - DEEP) * 4 * (1 - 2 * part) * free) / LEAP : 0;
      const before = dolphin.position.y;
      dolphin.position.set(x, DEEP + (top - DEEP) * free, z);
      dolphin.rotation.set(-Math.atan2(climb, Math.hypot(vx, vz)), Math.atan2(vx, vz), 0);
      const surface = sea(x, z);
      if (near && !calm && dolphin.visible && before > surface !== dolphin.position.y > surface) splash(x, surface, z);
      dolphin.visible = near && dolphin.position.y > DEEP + 0.05;
    });
  }

  return { pod, swim };
}
