/**
 * Tiny synthesized sound effects (no audio files to load).
 * Audio starts after the first user tap, as browsers require.
 */

const MUTE_KEY = 'flurryfort:muted';

let ctx: AudioContext | null = null;
let muted = readMuted();
let lastThrow = 0;

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

const audio = (): AudioContext | null => {
  if (muted) return null;
  if (!ctx) {
    try {
      ctx = new AudioContext();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
};

export const isMuted = (): boolean => muted;

export const setMuted = (value: boolean): void => {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? '1' : '0');
  } catch {
    // Storage may be unavailable in some webviews; muting still works for this session.
  }
};

/** Call from a user gesture so later sounds are allowed to play. */
export const unlockAudio = (): void => {
  audio();
};

const tone = (
  freq: number,
  endFreq: number,
  duration: number,
  volume: number,
  type: OscillatorType = 'sine',
  delay = 0
): void => {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + delay;
  const osc = a.createOscillator();
  const gain = a.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(endFreq, 1), t + duration);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + duration);
  osc.connect(gain).connect(a.destination);
  osc.start(t);
  osc.stop(t + duration + 0.02);
};

const noise = (duration: number, volume: number, filterFreq: number): void => {
  const a = audio();
  if (!a) return;
  const length = Math.floor(a.sampleRate * duration);
  const buffer = a.createBuffer(1, length, a.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const src = a.createBufferSource();
  src.buffer = buffer;
  const filter = a.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = a.createGain();
  gain.gain.value = volume;
  src.connect(filter).connect(gain).connect(a.destination);
  src.start();
};

export const sfx = {
  throw: () => {
    // Many snowmen throw at once late in the match; keep it from turning into noise.
    const now = performance.now();
    if (now - lastThrow < 70) return;
    lastThrow = now;
    noise(0.08, 0.05, 2400);
  },
  hit: () => {
    noise(0.1, 0.12, 900);
    tone(180, 90, 0.08, 0.06, 'triangle');
  },
  knockout: (team: 'red' | 'blue') => {
    if (team === 'blue') tone(660, 990, 0.12, 0.07, 'triangle');
    else tone(330, 140, 0.3, 0.08, 'sawtooth');
  },
  treeHit: () => {
    tone(1320, 660, 0.25, 0.07, 'triangle');
    tone(1980, 990, 0.3, 0.04, 'sine', 0.04);
  },
  treeShatter: () => [1760, 1320, 990, 740, 550].forEach((f, i) => tone(f, f * 0.6, 0.3, 0.06, 'triangle', i * 0.06)),
  save: () => [880, 1175].forEach((f, i) => tone(f, f, 0.12, 0.05, 'triangle', i * 0.08)),
  reinforcement: () => tone(220, 260, 0.12, 0.035, 'square'),
  respawn: () => tone(520, 780, 0.1, 0.05, 'sine'),
  tick: () => tone(880, 880, 0.06, 0.05, 'sine'),
  /** A snowman is picked up, then sent to a spot. */
  pick: () => tone(600, 900, 0.08, 0.04, 'triangle'),
  order: () => [700, 520].forEach((f, i) => tone(f, f, 0.07, 0.04, 'triangle', i * 0.06)),
  go: () => tone(660, 1320, 0.18, 0.07, 'triangle'),
  victory: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 0.07, 'triangle', i * 0.12)),
  defeat: () => [392, 330, 262, 196].forEach((f, i) => tone(f, f * 0.98, 0.26, 0.07, 'triangle', i * 0.15)),
};
