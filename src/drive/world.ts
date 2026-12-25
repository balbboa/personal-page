import {
  BufferAttribute, BufferGeometry, InstancedMesh, type Material, Matrix4, type Mesh, MeshBasicMaterial, MeshLambertMaterial, NoToneMapping, Object3D,
  PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, ShaderMaterial, type Sprite, Vector3, WebGLRenderer,
} from "three";
import { buildBuggy } from "./buggy";
import { buildDolphins } from "./dolphins";
import { buildBottle, buildCamp, buildFort, buildRocket, buildShip } from "./eggs";
import { buildFamily } from "./family";
import { bake, buildDubai, buildLandmark, buildSign, softSpot, type SignText } from "./models";
import { buildScenery } from "./scenery";
import { clamp, groundHeight, isBottle, isProject, PLACES, placeNear, placeOf, shoreX, smoothstep, START, WATER, WORLD, type PlaceId } from "./terrain";
import { surferAt, waveHeight } from "./waves";

const GRAVITY = 24;
const PARTICLES = 420;
const TRACKS = 1400;
const FOAM = 150;
/** Seconds a patch of wake lasts. */
const FOAM_LIFE = 2.6;
/** Seconds the camera takes to swing from the driver's face to behind the buggy. */
const INTRO = 3.2;
/** Width of the band, at the end of the world, where the buggy is turned back. */
const EDGE = 34;
/** Seconds without driving before the scene starts to rest: time to read a card, and longer for the opening one. */
const REST = 8;
const FIRST_REST = 15;
/** Seconds from midday to a starry night while resting, and back while driving. */
const NIGHTFALL = 26;
const DAYBREAK = 4;
/** Names over the projects: how many at once, how tall in pixels, and the strip at the top left to the buttons, which take two rows on a phone. */
const NAMES = 3;
const NAME_HEIGHT = 26;
const CONTROLS = { wide: 72, tall: 124 };
/** The rocket counts down, climbs out of sight and is back on its pad a while later. */
const COUNTDOWN = 3;
const FLIGHT = 14;
const RETURN = 45;

export interface WorldOptions {
  /** Places without a sign are for those who stumble upon them. */
  signs: Partial<Record<PlaceId, SignText>>;
  fontFamily: string;
  /** Reduced motion: no flying sand, no speed zoom and no opening camera move. */
  calm: boolean;
  /** What the page shows over the picture, in CSS pixels from its top left: no name may show behind it. */
  covered?: () => { left: number; top: number; width: number; height: number } | null;
  onPlace: (place: PlaceId | null) => void;
  /** The buggy has been still for a while, or is off again. */
  onRest: (resting: boolean) => void;
  /** The visitor drives for the first time, or for the first time after starting over. */
  onDrive: () => void;
}

export interface Controls {
  /** -1 reverse, 1 forward. */
  throttle: number;
  /** -1 left, 1 right. */
  steer: number;
}

const spread = (amount: number) => (Math.random() - 0.5) * amount;
/** The same angle, between half a turn left and half a turn right. */
const wrap = (angle: number) => Math.atan2(Math.sin(angle), Math.cos(angle));
/** Share of the way to a target covered in `dt`, whatever the frame rate. */
const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

/** The scene and its physics. Time only passes in `step`, so it can be paused, tested and photographed. */
export function createWorld(canvas: HTMLCanvasElement, options: WorldOptions) {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
  renderer.toneMapping = NoToneMapping;

  const { scene, sun, sky, surfers, solids, afloat, setEvening, setTime } = buildScenery();
  const camera = new PerspectiveCamera(52, 1, 0.1, 800);
  const swaying: Mesh[] = [];
  /** Each name shows between two distances. */
  const signs: { sign: Sprite; size: number; from: number; to: number }[] = [];
  /** Height of the picture in CSS pixels. */
  let viewHeight = 600;
  /** These swing round to show their front to the visitor. */
  const turning: Object3D[] = [];
  const { camp, fire, glow } = buildCamp();
  const { pad, rocket } = buildRocket();
  const family = buildFamily();
  const dolphins = buildDolphins();
  const models = { ship: buildShip, dubai: buildDubai, camp: () => camp, family: () => family.figure, fort: buildFort, rocket: () => pad };
  for (const { id, x, z, solid } of PLACES) {
    const ground = groundHeight(x, z);
    const text = options.signs[id];
    const sign = text ? buildSign(text, options.fontFamily) : null;
    if (sign) scene.add(sign);
    if (id === "morro") {
      sign?.position.set(x, ground + 4, z);
      if (sign) signs.push({ sign, size: sign.scale.y, from: 42, to: Infinity });
      continue;
    }
    let model: Object3D;
    if (isProject(id)) {
      const { group, swaying: links } = buildLandmark(id);
      model = links.length ? group : bake(group);
      swaying.push(...links);
      turning.push(model);
    } else if (isBottle(id)) model = buildBottle();
    else model = id === "dubai" ? bake(models.dubai()) : models[id]();
    const floats = ground < WATER - 1 && id !== "fort";
    if (id === "ship") model.rotation.y = 0.35;
    model.position.set(x, floats || id === "fort" ? WATER : ground, z);
    scene.add(model);
    if (floats) afloat.push(model);
    if (solid) solids.push({ x, z, radius: solid });
    if (!sign) continue;
    sign.position.set(x, model.position.y + (id === "ship" ? 15 : id === "dubai" ? 7.4 : 10.4), z);
    // All the names at once would cover each other, so each shows up as the buggy gets closer.
    signs.push({ sign, size: sign.scale.y, from: 0, to: id === "ship" ? 170 : isProject(id) ? 36 : 24 });
  }
  scene.add(rocket, family.dog, ...dolphins.pod);
  const launchpad = placeOf("rocket");
  const campsite = placeOf("camp");
  solids.push({ x: campsite.x, z: campsite.z - 3, radius: 1.4 }, { x: campsite.x, z: campsite.z + 3.4, radius: 1.1 }, { x: campsite.x + 3.6, z: campsite.z + 2.2, radius: 0.8 });
  // Céu gets out of the way, but where she cannot, the buggy stops short of her.
  solids.push(family.solid);

  const buggy = buildBuggy(options.fontFamily);
  const { car, body, wheels } = buggy;
  scene.add(car);
  const sand = buildParticles();
  const tracks = buildTracks();
  const foam = buildFoam();

  const position = new Vector3();
  const velocity = new Vector3();
  const up = new Vector3();
  const forward = new Vector3();
  const right = new Vector3();
  const lookAt = new Vector3();
  const lastTrack = new Vector3();
  const helper = new Object3D();
  const basis = new Matrix4();
  let time = 0;
  let yaw = 0;
  let steering = 0;
  let lastGround = 0;
  let airTime = 0;
  let squash = 0;
  /** 0 on wheels, 1 as a boat. */
  let boat = 0;
  let intro = 0;
  let place: PlaceId | null = null;
  /** Seconds since the last throttle or steering. */
  let idle = 0;
  let driven = false;
  let resting = false;
  /** 0 at midday, 0.5 at sunset, 1 on a clear night. */
  let evening = 0;
  /** The visitor's look around the buggy: round it, and up or down. */
  let swing = 0;
  let tilt = 0;
  let sinceLook = Infinity;
  /** World time at which the rocket was set off. */
  let launched = -Infinity;
  reset();

  function buildParticles() {
    const positions = new Float32Array(PARTICLES * 3).fill(-99);
    const colors = new Float32Array(PARTICLES * 3);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(positions, 3));
    geometry.setAttribute("color", new BufferAttribute(colors, 3));
    const points = new Points(geometry, new PointsMaterial({ size: 0.34, vertexColors: true, transparent: true, opacity: 0.85 }));
    points.frustumCulled = false;
    scene.add(points);
    return { geometry, positions, colors, next: 0, motion: Array.from({ length: PARTICLES }, () => ({ velocity: new Vector3(), life: 0 })) };
  }

  function buildTracks() {
    const material = new MeshLambertMaterial({
      color: 0x8a5a34, transparent: true, opacity: 0.33, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2,
    });
    const mesh = new InstancedMesh(new PlaneGeometry(0.42, 0.62).rotateX(-Math.PI / 2), material, TRACKS);
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, next: 0 };
  }

  /** Patches of white water that widen and fade behind the boat. */
  function buildFoam() {
    const material = new MeshBasicMaterial({ map: softSpot(), transparent: true, opacity: 0.7, depthWrite: false });
    const mesh = new InstancedMesh(new PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), material, FOAM);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    scene.add(mesh);
    return { mesh, next: 0, wait: 0, patches: Array.from({ length: FOAM }, () => ({ x: 0, z: 0, dx: 0, dz: 0, age: FOAM_LIFE })) };
  }

  /** Height of the sea: a swell that dies out in the shallows, and the waves that break off the beach. */
  function swell(x: number, z: number) {
    const depth = smoothstep(0.2, 2.5, WATER - groundHeight(x, z));
    return WATER + depth * (0.16 * Math.sin(x * 0.22 + time * 1.3) + 0.12 * Math.sin(z * 0.31 - time * 1.1)) + waveHeight(x, z, time);
  }

  /** What carries the buggy: the ground, or the sea once it is deep enough to float. */
  function surface(x: number, z: number) {
    return Math.max(groundHeight(x, z), swell(x, z) - 0.32);
  }

  /** Puts the buggy back at the start. */
  function reset() {
    position.set(START.x, groundHeight(START.x, START.z), START.z);
    velocity.set(0, 0, 0);
    up.set(0, 1, 0);
    yaw = START.heading;
    steering = airTime = squash = boat = idle = evening = swing = tilt = 0;
    driven = false;
    sinceLook = Infinity;
    launched = -Infinity;
    if (resting) options.onRest((resting = false));
    intro = options.calm ? 0 : INTRO;
    lastGround = position.y;
    lastTrack.set(1e3, 0, 0);
    tracks.next = tracks.mesh.count = 0;
    foam.patches.forEach((patch) => (patch.age = FOAM_LIFE));
    sand.positions.fill(-99);
    sand.motion.forEach((grain) => (grain.life = 0));
    camera.fov = 52;
    camera.updateProjectionMatrix();
    forward.set(Math.sin(yaw), 0, Math.cos(yaw));
    camera.position.copy(position).addScaledVector(forward, -11).setY(position.y + 5.2);
    lookAt.copy(position).addScaledVector(forward, 6).setY(position.y + 1.9);
    place = null;
    family.reset();
    step(0, { throttle: 0, steer: 0 });
  }

  function throwSand(x: number, y: number, z: number, vx: number, vy: number, vz: number, wet: boolean) {
    if (options.calm) return;
    const i = sand.next++ % PARTICLES;
    sand.positions.set([x, y, z], i * 3);
    sand.colors.set(wet ? [0.75, 1, 0.96] : [1, 0.84, 0.6], i * 3);
    sand.motion[i].velocity.set(vx + spread(2), vy + Math.random() * 2, vz + spread(2));
    sand.motion[i].life = 0.5 + Math.random() * 0.5;
  }

  /** `real` is the time that truly passed: on a slow machine a frame is cut short, but waiting is not. */
  function step(dt: number, { throttle, steer }: Controls, real = dt) {
    time += dt;
    drive(dt, throttle, steer);
    moveSand(dt);
    moveFoam(dt);
    for (const thing of afloat) {
      const { x, z } = thing.position;
      thing.position.y = swell(x, z);
      thing.rotation.z = Math.sin(time * 0.9 + x) * 0.045;
      thing.rotation.x = Math.cos(time * 0.8 + z) * 0.035;
    }
    swaying.forEach((link, i) => (link.rotation.z = Math.sin(time * 1.4 + i * 0.7) * 0.09));
    setTime(time);
    rest(dt, real, throttle !== 0 || steer !== 0);
    for (const model of turning) {
      const turn = Math.atan2(position.x - model.position.x, position.z - model.position.z) - model.rotation.y;
      model.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (dt > 0 ? ease(1.6, dt) : 1);
    }
    surf();
    fly(dt);
    family.greet(dt, time, position, velocity, options.calm);
    dolphins.swim(time, position, options.calm, swell, (x, y, z) => {
      for (let i = 0; i < 16; i++) throwSand(x + spread(1.2), y + 0.2, z + spread(1.2), spread(5), 2.5, spread(5), true);
    });
    fire.scale.set(1 + 0.1 * Math.sin(time * 9), 1 + 0.22 * Math.sin(time * 13) * Math.sin(time * 5), 1 + 0.1 * Math.cos(time * 11));
    glow.intensity = 26 * evening * (1 + 0.15 * Math.sin(time * 12));
    follow(dt, throttle !== 0);
    nameplates();
    const here = placeNear(position.x, position.z);
    if (here !== place) options.onPlace((place = here));
  }

  /** Shows the nearest names, large enough to read, slid in from the edges of the picture and never over one another. */
  function nameplates() {
    camera.updateMatrixWorld();
    const { 0: perWidth, 5: perHeight } = camera.projectionMatrix.elements;
    const reach = ({ sign }: { sign: Sprite }) => Math.hypot(position.x - sign.position.x, position.z - sign.position.z);
    const shown: { x: number; y: number; w: number; h: number }[] = [];
    const card = options.covered?.();
    const viewWidth = viewHeight * camera.aspect;
    const behind = (x: number, y: number, w: number, h: number) =>
      !!card && Math.abs((2 * card.left + card.width) / viewWidth - 1 - x) < card.width / viewWidth + w && Math.abs(1 - (2 * card.top + card.height) / viewHeight - y) < card.height / viewHeight + h;
    for (const plate of signs.toSorted((a, b) => reach(a) - reach(b))) {
      const { sign, size, from, to } = plate;
      const distance = reach(plate);
      const height = Math.max(size, (2 * NAME_HEIGHT) / (viewHeight * perHeight));
      sign.scale.set((sign.scale.x / sign.scale.y) * height, height, 1);
      const at = helper.position.copy(sign.position).project(camera);
      const [w, h] = [(sign.scale.x * perWidth) / 2, (height * perHeight) / 2];
      const inView = distance > from && distance < to && at.z < 1 && Math.abs(at.x) < 1;
      const x = clamp(at.x, w - 0.97, 0.97 - w);
      const y = Math.min(at.y, 1 - (2 * (camera.aspect < 1 ? CONTROLS.tall : CONTROLS.wide)) / viewHeight - h);
      sign.center.set(0.5 - (x - at.x) / (2 * w), 0.5 - (y - at.y) / (2 * h));
      sign.visible = !resting && inView && shown.length < NAMES && !behind(x, y, w, h) && shown.every((other) => Math.abs(other.x - x) > other.w + w || Math.abs(other.y - y) > other.h + h);
      if (sign.visible) shown.push({ x, y, w, h });
    }
  }

  /** Doing nothing is rewarded: the afternoon ends, and the stars come out. By the fire they come sooner. */
  function rest(dt: number, real: number, driving: boolean) {
    idle = driving ? 0 : idle + real;
    if (driving && !driven) {
      driven = true;
      options.onDrive();
    }
    const still = idle > (driven ? REST : FIRST_REST) && intro === 0 && time - launched > FLIGHT;
    if (still !== resting) options.onRest((resting = still));
    const speed = resting ? (place === "camp" || place === "family" ? 2.5 : 1) / NIGHTFALL : driving ? -1 / DAYBREAK : 0;
    evening = clamp(evening + speed * dt, 0, 1);
    setEvening(evening);
  }

  function surf() {
    surfers.forEach((surfer, i) => {
      const { off, riding } = surferAt(i, time);
      const z = [52, -22, 20, -40][i] + 5 * Math.sin(time * 0.35 + i);
      const x = shoreX(z) - off;
      surfer.visible = riding > 0.02;
      surfer.position.set(x, swell(x, z), z);
      surfer.scale.setScalar(riding);
      surfer.rotation.set(0.1, Math.PI / 2 + 0.6 * Math.cos(time * 0.35 + i), 0);
    });
  }

  function fly(dt: number) {
    const base = groundHeight(launchpad.x, launchpad.z) + 0.7;
    if (place === "rocket" && time - launched > RETURN) launched = time;
    const since = time - launched - COUNTDOWN;
    const up = since > 0 && since < FLIGHT ? 4.5 * since * since : 0;
    rocket.visible = since < FLIGHT || since > RETURN - COUNTDOWN;
    rocket.position.set(launchpad.x, base + up, launchpad.z);
    if (dt === 0 || since < -1.2 || since > 7) return;
    for (let i = 0; i < 4; i++) throwSand(launchpad.x + spread(1.5), base + up + 0.4, launchpad.z + spread(1.5), spread(11), since > 0 ? -2 : 1, spread(11), true);
  }

  function drive(dt: number, throttle: number, steer: number) {
    steering += (steer - steering) * ease(9, dt);
    forward.set(Math.sin(yaw), 0, Math.cos(yaw));
    right.set(-forward.z, 0, forward.x);
    const sailing = groundHeight(position.x, position.z) < WATER - 0.32;
    const grounded = position.y <= surface(position.x, position.z) + 0.12;
    let along = velocity.dot(forward);
    let across = velocity.dot(right);
    if (grounded) {
      const slope = sailing
        ? 0
        : (groundHeight(position.x + forward.x, position.z + forward.z) - groundHeight(position.x - forward.x, position.z - forward.z)) / 2;
      along += (throttle * (sailing ? 21 : 25) - Math.max(slope, -0.8) * 7 - along * 0.85) * dt;
      // A hull slides sideways through a turn; tyres grip.
      across *= Math.exp(-(sailing ? 1.3 : 3.2) * dt);
      yaw -= steering * clamp(along / 9, -1, 1) * (sailing ? 1.75 : 2.1) * dt;
    } else {
      yaw -= steering * 0.6 * dt;
    }
    if (grounded && sailing) {
      // A wave carries the boat down its face, towards the beach, and pulls less on its way past.
      const slopeX = swell(position.x + 1, position.z) - swell(position.x - 1, position.z);
      const [pushX, pushZ] = [slopeX * (slopeX < 0 ? 1.3 : 0.3), swell(position.x, position.z + 1) - swell(position.x, position.z - 1)];
      along -= (pushX * forward.x + pushZ * forward.z) * 8 * dt;
      across -= (pushX * right.x + pushZ * right.z) * 8 * dt;
    }
    velocity.x = forward.x * along + right.x * across;
    velocity.z = forward.z * along + right.z * across;
    position.x += velocity.x * dt;
    position.z += velocity.z * dt;
    turnBack(dt);
    bounceOff();
    settle(dt);
    change(dt, sailing, Math.abs(along));

    if (airTime > 0.08) up.lerp(helper.up, ease(1.2, dt)).normalize();
    else {
      const tiltX = surface(position.x - 1, position.z) - surface(position.x + 1, position.z);
      const tiltZ = surface(position.x, position.z - 1) - surface(position.x, position.z + 1);
      up.lerp(right.set(tiltX, 2, tiltZ).normalize(), ease(11, dt)).normalize();
    }
    forward.set(Math.sin(yaw), 0, Math.cos(yaw));
    const nose = forward.clone().addScaledVector(up, -forward.dot(up)).normalize();
    const side = new Vector3().crossVectors(up, nose);
    car.quaternion.setFromRotationMatrix(basis.makeBasis(side, up, nose));
    car.position.copy(position);

    squash *= Math.exp(-7 * dt);
    body.position.y = -squash + Math.sin(time * 31) * 0.012 * (1 - boat) * Math.min(1, Math.abs(along) / 6);
    // On land the body leans out of a turn; a boat lifts its bow and leans into it.
    const pace = clamp(along / 20, -1, 1);
    body.rotation.set(-throttle * 0.035 - boat * Math.max(0, pace) * 0.13, 0, steering * pace * (0.13 - 0.42 * boat));
    buggy.propeller.rotation.z += along * dt * 3;
    for (const wheel of wheels) {
      wheel.roll.rotation.x += (along * dt * (1 - boat)) / wheel.radius;
      if (wheel.front) wheel.mount.rotation.y = -steering * 0.5 * (1 - boat);
    }
    if (airTime > 0.05) return;
    if (Math.abs(along) > 5 || Math.abs(across) > 4) {
      for (const x of [-1, 1]) {
        if (Math.random() > dt * 36) continue;
        const back = sailing ? -1.6 : 1.5;
        const [sx, sz] = [position.x - nose.x * back + side.x * x, position.z - nose.z * back + side.z * x];
        const out = sailing ? 4 * x : 0;
        throwSand(sx, position.y + (sailing ? 0.4 : 0.15), sz, side.x * out - velocity.x * 0.12, sailing ? 2.4 : 1.1, side.z * out - velocity.z * 0.12, sailing);
      }
    }
    if (sailing) leaveWake(dt, nose, side, Math.abs(along));
    else if (groundHeight(position.x, position.z) > WATER + 0.05 && lastTrack.distanceTo(position) > 0.5) leaveTrack(side);
  }

  /**
   * Near the end of the world the buggy curves back, keeping its speed, so there is no wall to hit.
   * The pull grows towards the edge and wins over the steering.
   */
  function turnBack(dt: number) {
    const [outX, outZ] = [position.x - WORLD.x, position.z - WORLD.z];
    const distance = Math.hypot(outX, outZ);
    const pull = smoothstep(WORLD.radius - EDGE, WORLD.radius - EDGE * 0.3, distance);
    const speed = Math.hypot(velocity.x, velocity.z);
    const leaving = (velocity.x * outX + velocity.z * outZ) / distance;
    if (pull === 0 || speed < 0.5 || leaving < -0.35 * speed) return;
    const off = Math.atan2(-outX, -outZ) - Math.atan2(velocity.x, velocity.z);
    const turn = Math.sign(Math.sin(off) || 1) * pull * (1 + speed * 0.13) * dt;
    yaw += turn;
    const [vx, vz] = [velocity.x, velocity.z];
    velocity.x = vx * Math.cos(turn) + vz * Math.sin(turn);
    velocity.z = vz * Math.cos(turn) - vx * Math.sin(turn);
    if (distance <= WORLD.radius) return;
    position.x = WORLD.x + (outX * WORLD.radius) / distance;
    position.z = WORLD.z + (outZ * WORLD.radius) / distance;
  }

  /** Buggy to boat and back, with a splash if it happens at speed. */
  function change(dt: number, sailing: boolean, speed: number) {
    const before = boat;
    boat += (Number(sailing) - boat) * ease(5, dt);
    buggy.setBoat(boat);
    if (before < 0.5 === boat < 0.5 || speed < 4) return;
    for (let i = 0; i < 40; i++) throwSand(position.x + spread(3), WATER + 0.3, position.z + spread(3), spread(10), 4, spread(10), true);
  }

  function leaveWake(dt: number, nose: Vector3, side: Vector3, speed: number) {
    foam.wait -= dt * speed;
    if (foam.wait > 0 || speed < 1.5) return;
    foam.wait = 0.45;
    for (const x of [-1, 1]) {
      const patch = foam.patches[foam.next++ % FOAM];
      patch.x = position.x - nose.x * 2.3 + side.x * x * 0.7;
      patch.z = position.z - nose.z * 2.3 + side.z * x * 0.7;
      patch.dx = side.x * x * 1.5;
      patch.dz = side.z * x * 1.5;
      patch.age = 0;
    }
  }

  function moveFoam(dt: number) {
    foam.patches.forEach((patch, i) => {
      patch.age += dt;
      patch.x += patch.dx * dt;
      patch.z += patch.dz * dt;
      const life = patch.age / FOAM_LIFE;
      helper.position.set(patch.x, swell(patch.x, patch.z) + 0.05, patch.z);
      helper.quaternion.identity();
      helper.scale.setScalar(life < 1 ? (0.7 + 1.5 * life) * (1 - life * life) : 0);
      helper.updateMatrix();
      foam.mesh.setMatrixAt(i, helper.matrix);
    });
    helper.scale.setScalar(1);
    foam.mesh.instanceMatrix.needsUpdate = true;
  }

  function bounceOff() {
    for (const { x, z, radius } of solids) {
      const reach = radius + 1;
      const dx = position.x - x;
      const dz = position.z - z;
      if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) continue;
      const distance = Math.hypot(dx, dz) || 1;
      if (distance >= reach) continue;
      position.x = x + (dx / distance) * reach;
      position.z = z + (dz / distance) * reach;
      const into = (velocity.x * dx + velocity.z * dz) / distance;
      // Beside Angélica and Céu it stops without being thrown back, so that their card stays.
      const push = (place === "family" ? -1 : -1.5) * into;
      if (into < 0) velocity.add(right.set((push * dx) / distance, 0, (push * dz) / distance));
    }
  }

  function settle(dt: number) {
    const ground = surface(position.x, position.z);
    velocity.y -= GRAVITY * dt;
    position.y += velocity.y * dt;
    if (position.y > ground) airTime += dt;
    else {
      if (airTime > 0.25) {
        const wet = ground < WATER;
        squash = clamp(-velocity.y * 0.035, 0, 0.4);
        for (let i = 0; i < 26; i++) throwSand(position.x, ground + 0.2, position.z, spread(9), 2, spread(9), wet);
      }
      // Leaving a crest keeps the climbing speed, which is what makes the buggy fly.
      velocity.y = dt > 0 ? clamp((ground - lastGround) / dt, -12, 13) : 0;
      position.y = ground;
      airTime = 0;
    }
    lastGround = ground;
  }

  function leaveTrack(side: Vector3) {
    lastTrack.copy(position);
    for (const offset of [-1.05, 1.05]) {
      const x = position.x + side.x * offset;
      const z = position.z + side.z * offset;
      helper.position.set(x, groundHeight(x, z) + 0.05, z);
      helper.quaternion.copy(car.quaternion);
      helper.updateMatrix();
      tracks.mesh.setMatrixAt(tracks.next++ % TRACKS, helper.matrix);
    }
    tracks.mesh.count = Math.min(tracks.next, TRACKS);
    tracks.mesh.instanceMatrix.needsUpdate = true;
  }

  function moveSand(dt: number) {
    sand.motion.forEach((grain, i) => {
      if (grain.life <= 0) return;
      grain.life -= dt;
      grain.velocity.y -= 7 * dt;
      sand.positions[i * 3] += grain.velocity.x * dt;
      sand.positions[i * 3 + 1] = grain.life > 0 ? sand.positions[i * 3 + 1] + grain.velocity.y * dt : -99;
      sand.positions[i * 3 + 2] += grain.velocity.z * dt;
    });
    sand.geometry.attributes.position.needsUpdate = sand.geometry.attributes.color.needsUpdate = true;
  }

  function follow(dt: number, hurry: boolean) {
    const speed = Math.hypot(velocity.x, velocity.z);
    const portrait = camera.aspect < 0.8;
    if (intro > 0) {
      // Opens on the driver's face, then swings round the open side to the driving view.
      intro = Math.max(0, intro - dt * (hurry ? 3.5 : 1));
      const turn = smoothstep(0.12, 1, 1 - intro / INTRO);
      const angle = yaw + 0.55 + (Math.PI - 0.55) * turn;
      const distance = (portrait ? 6.2 : 4.6) + turn * (portrait ? 7.3 : 5.4);
      const height = 2.3 + turn * (portrait ? 4.1 : 2.3);
      camera.position.set(position.x + Math.sin(angle) * distance, position.y + height, position.z + Math.cos(angle) * distance);
      lookAt.set(position.x + forward.x * 6 * turn, position.y + 1.6 + 0.3 * turn, position.z + forward.z * 6 * turn);
      camera.lookAt(lookAt);
      light();
      return;
    }
    sinceLook += dt;
    // Driving on brings the camera back behind the buggy; resting lets it wander round.
    if (hurry && sinceLook > 1.2) {
      swing *= Math.exp(-2.2 * dt);
      tilt *= Math.exp(-2.2 * dt);
    } else if (resting && !options.calm && sinceLook > 5) {
      swing = wrap(swing + 0.05 * dt);
      tilt += (0.05 - tilt) * ease(0.3, dt);
    }
    const looking = Math.min(1, Math.abs(swing) / 0.7 + Math.abs(tilt) / 0.5);
    const distance = ((portrait ? 13.5 : 10) + speed * 0.13 + (resting ? 2 : 0)) * Math.cos(tilt);
    const k = ease(sinceLook < 1 ? 14 : 4.2, dt);
    const from = yaw + Math.PI + swing;
    camera.position.x += (position.x + Math.sin(from) * distance - camera.position.x) * k;
    camera.position.z += (position.z + Math.cos(from) * distance - camera.position.z) * k;
    const floor = Math.max(WATER, groundHeight(camera.position.x, camera.position.z));
    const height = Math.max(position.y + (portrait ? 6.4 : 4.6) + tilt * 13, floor + (looking > 0.2 ? 0.9 : 2.2));
    camera.position.y += (height - camera.position.y) * k;
    // Looking down low tips the view up to the sky.
    const ahead = 6 * (1 - looking);
    helper.position.set(position.x + forward.x * ahead, position.y + 1.9 + Math.max(0, -tilt) * 12 + (resting ? evening * 1.6 : 0), position.z + forward.z * ahead);
    camera.lookAt(lookAt.lerp(helper.position, ease(8, dt)));
    if (!options.calm) camera.fov += (52 + speed * 0.55 - camera.fov) * k;
    camera.updateProjectionMatrix();
    light();
  }

  /** By day the sun is over the viewer's left shoulder, so the hill is lit; it sets inland, and the moon rises from the sea. */
  function light() {
    const dusk = smoothstep(0, 0.5, evening);
    const night = smoothstep(0.5, 1, evening);
    const [x, y, z] = [-30 + 86 * dusk - 92 * night, 52 - 34 * dusk + 24 * night, 28 - 18 * dusk - 40 * night];
    sun.position.set(position.x + x, position.y + y, position.z + z);
    sun.target.position.copy(position);
    sky.position.copy(camera.position);
  }

  return {
    scene,
    camera,
    step,
    reset,
    render: () => renderer.render(scene, camera),
    /** Turns the camera round the buggy, in radians. */
    look(round: number, up: number) {
      swing = wrap(swing + round);
      tilt = clamp(tilt + up, -0.45, 0.9);
      sinceLook = 0;
    },
    /** What the radio needs to know. */
    mood: () => ({ sea: boat, high: smoothstep(12, 38, position.y), evening }),
    /** Where the buggy is, and how much of a boat it is: 0 to 1. */
    where: () => ({ x: position.x, y: position.y, z: position.z, heading: yaw, boat }),
    resize(width: number, height: number, pixelRatio: number) {
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(width, height, false);
      viewHeight = height;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      // The picture may stay still after this, so the names are placed again here.
      nameplates();
    },
    setShadows(on: boolean) {
      sun.castShadow = on;
    },
    dispose() {
      scene.traverse((object) => {
        const { geometry, material } = object as Partial<Mesh>;
        geometry?.dispose();
        if (object instanceof InstancedMesh) object.dispose();
        for (const one of [material].flat() as (Material | undefined)[]) {
          if (!one) continue;
          (one as MeshBasicMaterial).map?.dispose();
          if (one instanceof ShaderMaterial) one.uniforms.depth?.value.dispose();
          one.dispose();
        }
      });
      sun.dispose();
      renderer.dispose();
    },
  };
}
