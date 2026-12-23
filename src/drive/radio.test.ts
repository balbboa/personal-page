import { afterEach, expect, it, vi } from "vitest";
import { BEAT, createRadio, KICK } from "./radio";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("keeps a steady one-drop beat while the page stalls, and drops what a long stall missed", () => {
  vi.useFakeTimers();
  const audio = { state: "running", currentTime: 0, sampleRate: 100, createBuffer: () => ({ getChannelData: () => new Float32Array(50) }), close() {} };
  const param = new Proxy({}, { get: () => () => param });
  const started: { frequency?: number; at: number; now: number }[] = [];
  class Node {
    gain = param;
    frequency = param;
    constructor(_: unknown, private options: { frequency?: number }) {}
    connect(to: unknown) {
      return to;
    }
    start(at: number) {
      started.push({ frequency: this.options.frequency, at, now: audio.currentTime });
    }
    stop() {}
  }
  vi.stubGlobal("AudioContext", function () {
    return audio;
  });
  for (const name of ["GainNode", "BiquadFilterNode", "DynamicsCompressorNode", "DelayNode", "OscillatorNode", "AudioBufferSourceNode"]) vi.stubGlobal(name, Node);

  const radio = createRadio();
  // Timers that come late by up to 0.4 s, as when frames are slow, and one stall of three seconds.
  for (let i = 0; i < 200; i++) {
    audio.currentTime += i === 100 ? 3 : [0.06, 0.4, 0.15][i % 3];
    vi.advanceTimersByTime(60);
  }
  radio.dispose();

  const kicks = started.filter(({ frequency }) => frequency === KICK).map(({ at }) => at);
  const bars = kicks.slice(1).map((at, i) => (at - kicks[i]) / (BEAT * 4));
  expect(kicks.length).toBeGreaterThan(15);
  for (const bar of bars) expect(bar).toBeCloseTo(Math.round(bar), 6);
  expect(bars.filter((bar) => Math.round(bar) !== 1).length).toBeLessThanOrEqual(1);
  // Nothing is ever asked for in the past, where it would sound late and all at once.
  for (const { at, now } of started) expect(at).toBeGreaterThanOrEqual(now);
});
