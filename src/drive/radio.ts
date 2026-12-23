/** Where the buggy is, as far as the music cares. Every value goes from 0 to 1. */
export interface Mood {
  sea: number;
  high: number;
  evening: number;
}

/** Seconds per beat. The drop falls on every third beat of four, so it feels half as fast. */
export const BEAT = 60 / 138;
/** Off-beat eighths come a little late, which is what makes it sway. */
const SWING = 0.05;
/** Seconds of music kept ready ahead of time, so a slow picture never holds up the beat. */
const AHEAD = 0.5;
/** Pitch at which the kick starts. */
export const KICK = 95;

/** A minor 7, F major 7, D minor 7, E minor 7, two bars each. MIDI notes: root, third, fifth, seventh. */
const CHORDS = [[45, 48, 52, 55], [41, 45, 48, 52], [38, 41, 45, 48], [40, 43, 47, 50]];
/** The bass over two bars of eighths: which note of the chord to play, or a rest. */
const BASS = [0, null, null, 0, 2, null, 3, null, null, null, 0, null, 2, null, 1, null];
const hertz = (note: number) => 440 * 2 ** ((note - 69) / 12);

/**
 * The buggy's radio: a slow reggae groove made up as it goes, with no recording behind it.
 * Bright on the sand, muffled at sea, full of echo on top of the hill, sparser at night.
 */
export function createRadio() {
  const audio = new AudioContext();
  const master = new GainNode(audio, { gain: 0 });
  const filter = new BiquadFilterNode(audio, { type: "lowpass", frequency: 5000, Q: 0.5 });
  filter.connect(new DynamicsCompressorNode(audio, { threshold: -16, ratio: 4 })).connect(master).connect(audio.destination);

  const drums = new GainNode(audio, { gain: 1 });
  const bass = new BiquadFilterNode(audio, { type: "lowpass", frequency: 420 });
  const chop = new BiquadFilterNode(audio, { type: "bandpass", frequency: 1100, Q: 0.6 });
  const melodica = new BiquadFilterNode(audio, { type: "lowpass", frequency: 1500 });
  for (const part of [drums, bass, chop, melodica]) part.connect(filter);

  // Dub echo: each repeat is quieter and duller than the one before.
  const send = new GainNode(audio, { gain: 0.3 });
  const echo = new DelayNode(audio, { delayTime: BEAT * 1.5, maxDelayTime: 2 });
  const repeat = new GainNode(audio, { gain: 0.42 });
  chop.connect(send);
  melodica.connect(send);
  send.connect(echo).connect(new BiquadFilterNode(audio, { type: "lowpass", frequency: 1700 })).connect(repeat).connect(echo);
  repeat.connect(filter);

  const hiss = audio.createBuffer(1, audio.sampleRate / 2, audio.sampleRate);
  const samples = hiss.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;

  let mood: Mood = { sea: 0, high: 0, evening: 0 };
  let step = 0;
  let next = 0.1;
  let phrase: number[] = [];
  const timer = setInterval(() => {
    if (audio.state !== "running") return;
    for (; next < audio.currentTime + AHEAD; step++, next += BEAT / 2) {
      // After a long stall the missed notes are dropped, and the beat goes on where it would have been.
      if (next >= audio.currentTime) playStep(step, next + (step % 2) * SWING);
    }
  }, 60);

  function playStep(at: number, time: number) {
    const chord = CHORDS[Math.floor(at / 16) % CHORDS.length];
    const eighth = at % 8;
    const low = BASS[at % 16];
    if (low !== null) {
      tone("triangle", hertz(chord[low]), time, 0.55, 0.42, bass);
      tone("sine", hertz(chord[low]), time, 0.6, 0.3, bass);
    }
    // The chop on the second and fourth beats.
    if (eighth === 2 || eighth === 6) for (const note of chord.slice(1)) tone("sawtooth", hertz(note + 24), time, 0.14, 0.09, chop);
    // One drop: the first beat stays empty, and kick and rim land together on the third.
    if (eighth === 4) {
      tone("sine", KICK, time, 0.32, 0.6, drums).exponentialRampToValueAtTime(44, time + 0.12);
      tone("triangle", 820, time, 0.05, 0.16, drums);
      noise(time, 0.06, 0.12, 1900);
    }
    if (eighth % 2 || Math.random() > mood.evening) noise(time, 0.035, eighth % 2 ? 0.035 : 0.055, 7500);
    // Now and then three falling notes on a melodica, left to the echo.
    if (eighth === 0) phrase = Math.random() < 0.35 ? (Math.random() < 0.5 ? [3, 2, 1] : [2, 1, 0]) : [];
    const sung = [1, 3, 6].indexOf(eighth);
    if (sung >= 0 && phrase.length) tone("square", hertz(chord[phrase[sung]] + 24), time, 0.7, 0.045, melodica, 0.04);
  }

  /** One fading note. Returns its pitch, for those that slide. */
  function tone(type: OscillatorType, frequency: number, at: number, length: number, loudness: number, out: AudioNode, attack = 0.005) {
    const source = new OscillatorNode(audio, { type, frequency });
    source.connect(fade(at, length, loudness, attack)).connect(out);
    source.frequency.setValueAtTime(frequency, at);
    source.start(at);
    source.stop(at + length);
    return source.frequency;
  }

  function noise(at: number, length: number, loudness: number, frequency: number) {
    const source = new AudioBufferSourceNode(audio, { buffer: hiss });
    source.connect(new BiquadFilterNode(audio, { type: "highpass", frequency })).connect(fade(at, length, loudness, 0.002)).connect(drums);
    source.start(at);
    source.stop(at + length);
  }

  function fade(at: number, length: number, loudness: number, attack: number) {
    const level = new GainNode(audio, { gain: 0 });
    level.gain.setValueAtTime(0, at);
    level.gain.linearRampToValueAtTime(loudness, at + attack);
    level.gain.exponentialRampToValueAtTime(0.0008, at + length);
    return level;
  }

  return {
    play() {
      void audio.resume();
      master.gain.setTargetAtTime(0.6, audio.currentTime, 0.7);
    },
    pause() {
      master.gain.cancelScheduledValues(audio.currentTime);
      master.gain.setValueAtTime(0, audio.currentTime);
      void audio.suspend();
    },
    tune(next: Mood) {
      mood = next;
      const at = audio.currentTime;
      filter.frequency.setTargetAtTime(5000 - 4200 * next.sea * (1 - next.high), at, 0.8);
      send.gain.setTargetAtTime(0.3 + 0.4 * next.high + 0.2 * next.evening, at, 1);
      drums.gain.setTargetAtTime((1 - 0.6 * next.high) * (1 - 0.4 * next.evening), at, 1);
    },
    dispose() {
      clearInterval(timer);
      void audio.close();
    },
  };
}

export type Radio = ReturnType<typeof createRadio>;
