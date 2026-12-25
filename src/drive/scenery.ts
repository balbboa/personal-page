import {
  BackSide, BoxGeometry, type BufferGeometry, CircleGeometry, Color, ConeGeometry, CylinderGeometry, DataTexture, DirectionalLight,
  DodecahedronGeometry, DoubleSide, Float32BufferAttribute, Fog, Group, HemisphereLight, IcosahedronGeometry, InstancedMesh, LinearFilter,
  type Material, Mesh, MeshLambertMaterial, Object3D, PlaneGeometry, RedFormat, Scene, ShaderMaterial, Shape, ShapeGeometry, SphereGeometry,
} from "three";
import { buildSurfer } from "./eggs";
import { bake, buildPalm, COLORS, paint, put } from "./models";
import { clamp, groundHeight, hillHeight, intoBald, isBald, PLACES, placeOf, shoreX, WATER, WORLD } from "./terrain";
import { SURF, WAVE_GLSL } from "./waves";

const SIZE = 560;

/** Something the buggy bumps into. */
export interface Solid {
  x: number;
  z: number;
  radius: number;
}

/** Midday on Ponta Negra beach, with Morro do Careca at the end of it. */
export function buildScenery() {
  const scene = new Scene();
  scene.fog = new Fog(0xc9e9f5, 150, 560);
  const sun = new DirectionalLight(0xfff3d9, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 38, bottom: -38, far: 150 });

  const sky = buildSky();
  const water = buildWater();
  const surf = buildSurf();
  const surfers = [0, 1, 2, 3].map(buildSurfer);
  const daylight = new HemisphereLight(0xeaf7ff, 0xe9d3a6, 2.1);
  scene.add(sun, sun.target, daylight, sky, water, surf, ...surfers, buildGround());

  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const solids: Solid[] = [];
  /** Things that ride the waves. */
  const afloat: Object3D[] = [];
  growBushes(scene, random);
  scatterRocks(scene, random);
  buildVillage(scene, random, solids);
  plantPalms(scene, random, solids);
  openUmbrellas(scene, solids);
  anchorBoats(scene, solids, afloat);

  const tint = new Color();
  /** 0 is midday, about 0.5 is sunset and 1 is a clear night. */
  const setEvening = (evening: number) => {
    const at = (day: number, dusk: number, night: number) => blend(day, dusk, night, evening);
    sky.material.uniforms.evening.value = evening;
    sun.color.copy(at(0xfff3d9, 0xff9a5c, 0x9db8ff));
    sun.intensity = level(2.3, 1.9, 1.25, evening);
    daylight.color.copy(at(0xeaf7ff, 0xffc9b0, 0x4a63a0));
    daylight.groundColor.copy(at(0xe9d3a6, 0xb98a86, 0x1f2a4a));
    daylight.intensity = level(2.1, 1.6, 1.5, evening);
    (scene.fog as Fog).color.copy(at(0xc9e9f5, 0xf0a184, 0x1a2a4a));
    tint.setRGB(level(1, 1, 0.26, evening), level(1, 0.7, 0.4, evening), level(1, 0.68, 0.62, evening));
    water.material.uniforms.tint.value.copy(tint);
    surf.material.uniforms.tint.value.copy(tint);
  };
  const setTime = (time: number) => {
    water.material.uniforms.time.value = surf.material.uniforms.time.value = sky.material.uniforms.time.value = time;
  };
  return { scene, sun, sky, surfers, solids, afloat, setEvening, setTime };
}

/** A value on the way from day through dusk to night. */
const level = (day: number, dusk: number, night: number, evening: number) => (evening < 0.5 ? day + (dusk - day) * evening * 2 : dusk + (night - dusk) * (evening * 2 - 1));
const mixed = new Color();
const other = new Color();
const blend = (day: number, dusk: number, night: number, evening: number) =>
  evening < 0.5 ? mixed.set(day).lerp(other.set(dusk), evening * 2) : mixed.set(dusk).lerp(other.set(night), evening * 2 - 1);

const NOISE = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`;

function buildSky() {
  const material = new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { evening: { value: 0 }, time: { value: 0 } },
    vertexShader: `varying vec3 p;
      void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 p; uniform float evening, time; ${NOISE}
      float clouds(float turn, float height) {
        vec2 q = vec2(turn * 7., height * 26.);
        return noise(q) * .55 + noise(q * 2.3 + 7.) * .3 + noise(q * 5.1) * .15;
      }
      void main() {
        vec3 d = normalize(p);
        vec3 color = mix(vec3(.79, .93, .97), vec3(.36, .69, .93), smoothstep(.0, .16, d.y));
        color = mix(color, vec3(.10, .40, .78), smoothstep(.14, .75, d.y));
        // Natal faces east: the sun goes down behind the village and the moon comes up over the sea.
        float dusk = smoothstep(0., .5, evening), night = smoothstep(.5, 1., evening);
        vec3 warm = mix(vec3(.96, .55, .52), vec3(1., .66, .30), smoothstep(-.4, .9, d.x));
        warm = mix(warm, vec3(.62, .36, .56), smoothstep(.06, .32, d.y));
        warm = mix(warm, vec3(.20, .20, .46), smoothstep(.28, .85, d.y));
        vec3 dark = mix(vec3(.12, .20, .36), vec3(.02, .04, .13), smoothstep(.0, .5, d.y));
        color = mix(mix(color, warm, dusk), dark, night);
        vec3 cell = d * 75.;
        vec3 seat = floor(cell);
        float lot = hash(seat.xy + seat.z * 31.7);
        float star = (1. - smoothstep(.04, .3, length(fract(cell) - .5))) * step(.93, lot) * (.4 + .6 * fract(lot * 77.)) * (.8 + .2 * sin(time * 1.5 + lot * 900.));
        color += star * night * smoothstep(.02, .2, d.y);
        float moon = dot(d, normalize(vec3(-.72, .34, -.6)));
        color = mix(color, vec3(1., .97, .88), smoothstep(.9988, .9991, moon) * night);
        color += vec3(.35, .42, .6) * pow(max(moon, 0.), 90.) * night * .6;
        vec3 cloudy = mix(mix(vec3(1.), vec3(1., .72, .62), dusk), vec3(.13, .19, .33), night);
        // A bank of trade-wind clouds sitting low over the sea.
        if (d.y > .015 && d.y < .34) {
          float turn = atan(d.x, -d.z);
          // Behind the start the angle jumps by a full turn, so both ends are blended there.
          float cloud = mix(clouds(turn, d.y), clouds(turn - 6.2832, d.y), smoothstep(2.3, 3.1416, turn));
          float band = smoothstep(.015, .07, d.y) * smoothstep(.34, .1, d.y);
          color = mix(color, cloudy, smoothstep(.5, .72, cloud) * band * .92);
        }
        gl_FragColor = vec4(color, 1.);
      }`,
  });
  return new Mesh(new SphereGeometry(700, 32, 20), material);
}

/** Depth of the sea as a small texture, so the shader can place shallows and surf where the ground really is. */
function depthTexture() {
  const cells = 400;
  const data = new Uint8Array(cells * cells);
  for (let row = 0; row < cells; row++) {
    for (let col = 0; col < cells; col++) {
      const x = ((col + 0.5) / cells - 0.5) * SIZE;
      const z = ((row + 0.5) / cells - 0.5) * SIZE;
      data[row * cells + col] = Math.round(clamp((WATER - groundHeight(x, z)) / 5, 0, 1) * 255);
    }
  }
  const texture = new DataTexture(data, cells, cells, RedFormat);
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function buildWater() {
  const material = new ShaderMaterial({
    transparent: true,
    uniforms: { time: { value: 0 }, tint: { value: new Color(1, 1, 1) }, depth: { value: depthTexture() } },
    vertexShader: `varying vec3 w;
      void main() { w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `varying vec3 w; uniform float time; uniform vec3 tint; uniform sampler2D depth; ${NOISE}
      void main() {
        vec2 uv = w.xz / ${SIZE.toFixed(1)} + .5;
        bool charted = uv.x > 0. && uv.x < 1. && uv.y > 0. && uv.y < 1.;
        float deep = charted ? texture2D(depth, uv).r : 1.;
        float far = length(w.xz);
        vec3 color = mix(vec3(.56, .93, .84), vec3(.09, .74, .68), smoothstep(.0, .3, deep));
        color = mix(color, vec3(.04, .58, .60), smoothstep(.3, 1., deep));
        color = mix(color, vec3(.03, .36, .66), smoothstep(170., 360., far));
        float swell = noise(w.xz * .35 + vec2(time * .35, time * .2)) + noise(w.xz * .9 - vec2(time * .5, 0.)) * .5;
        color += (swell - .75) * .09;
        float glint = noise(w.xz * vec2(1.4, 3.4) + vec2(time * .8, time * .3));
        color = mix(color, vec3(.93, 1., .98), smoothstep(.86, .95, glint) * .75 * smoothstep(280., 80., far));
        // Surf: lines of foam rolling in, breaking into a ragged edge on the sand.
        float ragged = noise(w.xz * .7 + time * .15);
        float edge = smoothstep(.085, .02, deep - .03 * sin(time * .8 + w.z * .12) - .05 * ragged);
        float roll = abs(fract(deep * 2.6 + time * .09) - .5);
        float line = smoothstep(.09, .02, roll) * smoothstep(.42, .1, deep) * smoothstep(.3, .6, ragged);
        color = mix(color, vec3(1.), charted ? max(edge * .95, line * .85) : 0.);
        color = mix(color, vec3(.70, .88, .95), smoothstep(260., 680., far));
        gl_FragColor = vec4(color * tint, mix(.72, .97, smoothstep(.0, .35, deep)));
      }`,
  });
  const water = new Mesh(new CircleGeometry(690, 48).rotateX(-Math.PI / 2), material);
  water.position.y = WATER;
  return water;
}

/** The breaking waves: a sheet along the beach that is only visible where a wave lifts it. */
function buildSurf() {
  const [across, along] = [90, 130];
  const geometry = new PlaneGeometry(1, 1, across, along);
  const { position } = geometry.attributes;
  const off = new Float32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const z = SURF.south + (0.5 - position.getY(i)) * (SURF.north - SURF.south);
    off[i] = SURF.from + (position.getX(i) + 0.5) * (SURF.to - SURF.from);
    position.setXYZ(i, shoreX(z) - off[i], 0, z);
  }
  geometry.setAttribute("off", new Float32BufferAttribute(off, 1));
  const material = new ShaderMaterial({
    transparent: true,
    side: DoubleSide,
    uniforms: { time: { value: 0 }, tint: { value: new Color(1, 1, 1) } },
    vertexShader: `attribute float off; uniform float time; varying float h, o; varying vec3 w; ${WAVE_GLSL}
      void main() {
        h = waveAt(off, position.z, time);
        o = off;
        w = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(0., h, 0.), 1.);
      }`,
    fragmentShader: `uniform float time; uniform vec3 tint; varying float h, o; varying vec3 w; ${NOISE} ${WAVE_GLSL}
      void main() {
        if (h < .04) discard;
        float crest = crestAt(o, time);
        // The side facing the beach is lit through; foam spills from the top down it as the wave gets old.
        float front = step(crest, crestAt(o + .4, time));
        vec3 color = mix(vec3(.05, .60, .60), vec3(.36, .90, .82), smoothstep(.1, .9, crest) * (.55 + .45 * front));
        float ragged = noise(w.xz * vec2(.9, 1.6) + time * .6) * .6 + noise(w.xz * 3.1 - time * .4) * .4;
        float old = 1. - smoothstep(14., 40., o);
        float foam = smoothstep(.93 - .45 * old * front, 1., crest + ragged * .22);
        color = mix(color, vec3(1.), foam * .95);
        gl_FragColor = vec4(color * tint, smoothstep(.04, .5, h) * .95);
      }`,
  });
  const surf = new Mesh(geometry, material);
  surf.position.y = WATER;
  surf.frustumCulled = false;
  surf.renderOrder = 1;
  return surf;
}

/** Pale rock face above the sea on the headland. */
const isCliff = (x: number, z: number, hill: number) =>
  hill > 2.5 && hill < 11 + 2.5 * Math.sin(x * 0.5) && x > -60 + 3 * Math.sin(z) && x < -30 + 3 * Math.sin(z * 0.8) && z > -98;

function buildGround() {
  const geometry = new PlaneGeometry(SIZE, SIZE, 340, 340).rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  const sand = new Color(0xf6e0b8);
  const sandShade = new Color(0xdfb987);
  const wet = new Color(0xcfae80);
  const white = new Color(0xfffaf0);
  const green = new Color(0x3f8f4a);
  const darkGreen = new Color(0x246b3c);
  const cliff = new Color(0xf3e2c8);
  const ochre = new Color(0xcf9565);
  const color = new Color();
  const colors: number[] = [];
  /** For each point, how far inside the bald strip it is, and how shaded the sand is there. */
  const strip: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const z = position.getZ(i);
    const y = groundHeight(x, z);
    const hill = hillHeight(x, z);
    const patch = Math.sin(x * 0.31 + Math.sin(z * 0.23) * 2) * Math.cos(z * 0.27);
    position.setY(i, y);
    const slope = groundHeight(x + 1, z - 0.8) - y;
    strip.push(Math.min(intoBald(x, z) + 0.6 * Math.sin(z * 0.42) + 0.4 * Math.sin(z * 0.23 + x), hill - 1.3), clamp(slope * 0.35, 0, 0.35));
    if (isCliff(x, z, hill)) color.copy(cliff).lerp(ochre, clamp(0.35 + patch * 0.6, 0, 0.8));
    else if (hill > 1.6 || x > 58) color.copy(green).lerp(darkGreen, 0.5 + patch * 0.5);
    else {
      color.copy(sand).lerp(sandShade, clamp(0.25 + slope * 1.1, 0, 0.9));
      if (y < WATER + 0.45) color.lerp(wet, 0.75);
      else if (z < -122) color.lerp(white, 0.2);
      else if (x - shoreX(z) > 52 && patch > 0.45) color.lerp(green, 0.8);
    }
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setAttribute("strip", new Float32BufferAttribute(strip, 2));
  geometry.computeVertexNormals();
  const material = new MeshLambertMaterial({ vertexColors: true });
  // The strip is coloured for each pixel: from point to point, its edge would show the steps of the mesh.
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { stripLight: { value: white }, stripShade: { value: sandShade } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 strip;\nvarying vec2 vStrip;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvStrip = strip;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 stripLight, stripShade;\nvarying vec2 vStrip;")
      .replace("#include <color_fragment>", "#include <color_fragment>\nfloat soft = max(fwidth(vStrip.x), .12);\ndiffuseColor.rgb = mix(diffuseColor.rgb, mix(stripLight, stripShade, vStrip.y), smoothstep(-soft, soft, vStrip.x));");
  };
  const ground = new Mesh(geometry, material);
  ground.receiveShadow = true;
  return ground;
}

/** Where the buggy is being turned back: nothing solid may stand in its way there. */
const nearEdge = (x: number, z: number) => Math.hypot(x - WORLD.x, z - WORLD.z) > WORLD.radius - 40;

const helper = new Object3D();

/** Many copies of one shape, each with its own place and shade. */
function scatter(scene: Scene, geometry: BufferGeometry, material: Material, items: { matrix: Object3D["matrix"]; color: Color }[], shadows = false) {
  const mesh = new InstancedMesh(geometry, material, items.length);
  items.forEach(({ matrix, color }, i) => {
    mesh.setMatrixAt(i, matrix);
    mesh.setColorAt(i, color);
  });
  mesh.castShadow = mesh.receiveShadow = shadows;
  mesh.frustumCulled = false;
  scene.add(mesh);
}

function placed(x: number, y: number, z: number, sx: number, sy: number, sz: number, turn: number) {
  helper.position.set(x, y, z);
  helper.rotation.set(0, turn, 0);
  helper.scale.set(sx, sy, sz);
  helper.updateMatrix();
  return helper.matrix.clone();
}

/** Atlantic forest over the hill and the slope behind the village. */
function growBushes(scene: Scene, random: () => number) {
  const bushes = [];
  const greens = [0x2c7a41, 0x3c9150, 0x57a552, 0x1f6638].map((hex) => new Color(hex));
  for (let tries = 0; tries < 14000 && bushes.length < 2300; tries++) {
    const onHill = random() < 0.8;
    const x = onHill ? -98 + random() * 210 : 60 + random() * 130;
    const z = onHill ? -146 + random() * 92 : -70 + random() * 250;
    const hill = hillHeight(x, z);
    if (onHill ? hill < 1.8 || isCliff(x, z, hill) : random() < 0.4) continue;
    if (isBald(x - 2, z) || isBald(x + 2, z)) continue;
    const size = 1.1 + random() * 1.5;
    bushes.push({ matrix: placed(x, groundHeight(x, z) + size * 0.15, z, size, size * 0.75, size, random() * 6), color: greens[Math.floor(random() * 4)] });
  }
  scatter(scene, new IcosahedronGeometry(1, 1), new MeshLambertMaterial({ flatShading: true }), bushes);
}

/** The dark reef at the foot of the headland, reaching out to sea. */
function scatterRocks(scene: Scene, random: () => number) {
  const rocks = [];
  const browns = [0x4a3a34, 0x5d483d, 0x6e5a4a].map((hex) => new Color(hex));
  for (let tries = 0; tries < 6000 && rocks.length < 190; tries++) {
    const x = -112 + random() * 96;
    const z = -84 + random() * 34;
    const y = groundHeight(x, z);
    if (y < WATER - 1.1 || y > WATER + 1.3) continue;
    const size = 0.6 + random() * 1.5;
    rocks.push({ matrix: placed(x, y + 0.1, z, size * 1.3, size * 0.7, size, random() * 6), color: browns[Math.floor(random() * 3)] });
  }
  scatter(scene, new DodecahedronGeometry(1), new MeshLambertMaterial({ flatShading: true }), rocks);
}

/** Red-tiled houses at the foot of the slope, and hotels further along the coast, out of reach. */
function buildVillage(scene: Scene, random: () => number, solids: Solid[]) {
  const walls = [];
  const roofs = [];
  const taken: { x: number; z: number }[] = [];
  const paints = [0xfffaf0, 0xf7e3c4, 0xf2c9a1, 0xffffff, 0xf6d77a].map((hex) => new Color(hex));
  const tiles = [0xc8532f, 0xb5472a, 0xd9693f].map((hex) => new Color(hex));
  for (let tries = 0; tries < 2400 && taken.length < 60; tries++) {
    const x = 54 + random() * 38;
    const z = -58 + random() * 200;
    if (hillHeight(x, z) > 3 || nearEdge(x, z) || !keepsClear(x, z, 8) || taken.some((other) => Math.hypot(x - other.x, z - other.z) < 10.5)) continue;
    taken.push({ x, z });
    solids.push({ x, z, radius: 3 });
    const y = groundHeight(x, z);
    const turn = Math.round(random() * 3) * (Math.PI / 2) + (random() - 0.5) * 0.3;
    const [width, height, depth] = [4 + random() * 2, 2.6 + random() * 2.2, 4 + random() * 2.5];
    walls.push({ matrix: placed(x, y + height / 2 - 0.6, z, width, height + 1.2, depth, turn), color: paints[Math.floor(random() * 5)] });
    roofs.push({ matrix: placed(x, y + height + 0.7, z, width * 0.82, 1.5, depth * 0.82, turn), color: tiles[Math.floor(random() * 3)] });
  }
  scatter(scene, new BoxGeometry(1, 1, 1), new MeshLambertMaterial(), walls);
  scatter(scene, new ConeGeometry(1, 1, 4).rotateY(Math.PI / 4), new MeshLambertMaterial({ flatShading: true }), roofs);

  const hotels = new Group();
  for (let i = 0; i < 9; i++) {
    const x = 62 + ((i * 37) % 40);
    const z = 200 + i * 6;
    const height = 14 + ((i * 53) % 17);
    const y = groundHeight(x, z);
    put(hotels, new BoxGeometry(8, height, 7), paint(i % 3 ? 0xffffff : 0xf3e6d2), x, y + height / 2, z);
    for (let floor = 2; floor < height - 1; floor += 2.6) put(hotels, new BoxGeometry(8.2, 0.9, 7.2), paint(0x6fa9bd), x, y + floor, z);
  }
  scene.add(bake(hotels));
}

/** Empty clearings, kept because a palm planted in one would move most of those after it. */
const CLEARINGS = [{ x: 28, z: 106, solid: 2 }, { x: 46, z: 24, solid: 0 }];
const keepsClear = (x: number, z: number, distance: number) => [...PLACES, ...CLEARINGS].every((place) => Math.hypot(x - place.x, z - place.z) > place.solid + distance);

function plantPalms(scene: Scene, random: () => number, solids: Solid[]) {
  const grove = new Group();
  const camp = placeOf("camp");
  for (let tries = 0, planted = 0; tries < 1500 && planted < 78; tries++) {
    // Most line the beach; the rest stand on the dunes behind the hill.
    const behind = random() < 0.25;
    const z = behind ? -184 + random() * 48 : -50 + random() * 220;
    const x = shoreX(z) + (behind ? 16 : 50) + random() * 60;
    if (x > 74 || !keepsClear(x, z, 9) || Math.hypot(x - camp.x, z - camp.z) < 17 || nearEdge(x, z) || hillHeight(x, z) > 1) continue;
    const palm = buildPalm(random);
    palm.position.set(x, groundHeight(x, z) - 0.2, z);
    palm.rotation.set((random() - 0.5) * 0.3, random() * 6, (random() - 0.5) * 0.3);
    grove.add(palm);
    solids.push({ x, z, radius: 0.3 });
    planted++;
  }
  scene.add(bake(grove));
}

function openUmbrellas(scene: Scene, solids: Solid[]) {
  const beach = new Group();
  const cloth = [COLORS.sun, COLORS.lagoon, 0xffffff, COLORS.waste, 0x3f7fd0].map((color) => new MeshLambertMaterial({ color, flatShading: true, side: DoubleSide }));
  const pole = paint(0xffffff);
  const wood = paint(0xb98552);
  for (let i = 0; i < 26; i++) {
    const z = 160 - i * 8;
    const x = shoreX(z) + 7 + (i % 3) * 1.6;
    if (!keepsClear(x, z, 5) || nearEdge(x, z)) continue;
    const y = groundHeight(x, z);
    put(beach, new CylinderGeometry(0.05, 0.05, 2.4, 6), pole, x, y + 1.2, z);
    put(beach, new ConeGeometry(1.5, 0.6, 8, 1, true), cloth[i % 5], x, y + 2.4, z);
    for (const side of [-0.8, 0.8]) put(beach, new BoxGeometry(0.6, 0.12, 1.5), wood, x + side, y + 0.35, z + 0.2).rotation.x = -0.12;
    solids.push({ x, z, radius: 0.7 });
  }
  scene.add(bake(beach));
}

/** Jangadas, the sailing rafts of this coast, and a couple of moored boats. */
function anchorBoats(scene: Scene, solids: Solid[], afloat: Object3D[]) {
  const wood = paint(0xb98552);
  const sailColors = [0xffffff, COLORS.sun, COLORS.waste];
  const sail = new Shape();
  sail.moveTo(0, 0);
  sail.quadraticCurveTo(1.5, 2.2, 0.25, 5.4);
  sail.quadraticCurveTo(3.1, 2.6, 3.3, 0.5);
  sail.closePath();
  [[-104, 56], [-100, 8], [-62, 126]].forEach(([x, z], i) => {
    const raft = new Group();
    for (let log = -2; log <= 2; log++) put(raft, new CylinderGeometry(0.24, 0.24, 5.4 - Math.abs(log) * 0.4, 7).rotateX(Math.PI / 2), wood, log * 0.42, 0.12);
    put(raft, new CylinderGeometry(0.06, 0.09, 5.6, 6), wood, 0, 2.9, 0.7);
    put(raft, new BoxGeometry(1.6, 0.4, 0.4), wood, 0, 0.5, -1.4);
    const cloth = new MeshLambertMaterial({ color: sailColors[i], side: DoubleSide });
    put(raft, new ShapeGeometry(sail, 10).rotateY(Math.PI / 2), cloth, 0, 0.55, 0.7);
    moor(raft, x, z, i * 1.3);
  });
  [[-126, -80], [-120, 62]].forEach(([x, z], i) => {
    const boat = new Group();
    const hull = new Shape();
    hull.moveTo(-0.8, -2);
    hull.lineTo(0.8, -2);
    hull.quadraticCurveTo(1, 1, 0, 2.6);
    hull.quadraticCurveTo(-1, 1, -0.8, -2);
    const deck = put(boat, new ShapeGeometry(hull).rotateX(Math.PI / 2), new MeshLambertMaterial({ color: 0xf3faf9, side: DoubleSide }), 0, 0.6);
    deck.castShadow = false;
    put(boat, new BoxGeometry(1.5, 0.7, 3.6), paint(i % 2 ? 0x3f7fd0 : 0xffffff), 0, 0.25, -0.2);
    put(boat, new BoxGeometry(1, 0.9, 1.2), paint(0xffffff), 0, 1, -0.4);
    moor(boat, x, z, i * 2);
  });

  function moor(boat: Group, x: number, z: number, turn: number) {
    const baked = bake(boat);
    baked.position.set(x, WATER, z);
    baked.rotation.y = turn;
    scene.add(baked);
    afloat.push(baked);
    solids.push({ x, z, radius: 1.8 });
  }
}
