import { shoreX, smoothstep } from "./terrain";

/** Rolling waves off the beach. The water is drawn on the GPU and ridden on the CPU, so the same maths is written twice. */
const LENGTH = 30;
const PACE = 0.17;
const HEIGHT = 1.9;
export const SURF = { from: 4, to: 70, north: 104, south: -66 };

/** Height of the breaking waves above the sea at a moment. */
export function waveHeight(x: number, z: number, time: number) {
  const off = shoreX(z) - x;
  if (off <= SURF.from || off >= SURF.to || z <= SURF.south || z >= SURF.north) return 0;
  const inside = smoothstep(4, 18, off) * (1 - smoothstep(44, 70, off)) * smoothstep(-66, -44, z) * (1 - smoothstep(78, 104, z));
  const crest = (0.5 + 0.5 * Math.cos(2 * Math.PI * (off / LENGTH + time * PACE))) ** 4;
  return HEIGHT * inside * crest * (0.65 + 0.35 * Math.sin(z * 0.05));
}

/** The same height in the shader, from `off` (metres from the waterline), `z` and `time`. */
export const WAVE_GLSL = `
  float crestAt(float off, float time) { return pow(.5 + .5 * cos(6.28318 * (off / ${LENGTH.toFixed(1)} + time * ${PACE})), 4.); }
  float waveAt(float off, float z, float time) {
    float inside = smoothstep(4., 18., off) * (1. - smoothstep(44., 70., off)) * smoothstep(-66., -44., z) * (1. - smoothstep(78., 104., z));
    return ${HEIGHT.toFixed(1)} * inside * crestAt(off, time) * (.65 + .35 * sin(z * .05));
  }`;

/** Where a surfer is: just in front of a crest, all the way from the outside to the shallows. Every other wave carries one. */
export function surferAt(turn: number, time: number) {
  const ride = (((time * PACE + turn) % 2) + 2) % 2;
  const off = LENGTH * (2 - ride) - 3.4;
  return { off, riding: smoothstep(12, 18, off) * (1 - smoothstep(48, 54, off)) };
}
