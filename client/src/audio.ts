const MUTE_KEY = "gully-auction-muted";

let context: AudioContext | null = null;
let muted = readMuted();
const heard = new Set<string>();
const listeners = new Set<(value: boolean) => void>();

function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function isMuted(): boolean {
  return muted;
}

export function subscribeMute(listener: (value: boolean) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {
    /* private mode can reject storage; the in-memory flag still works */
  }
  for (const listener of listeners) listener(value);
}

export function toggleMuted(): boolean {
  setMuted(!muted);
  return muted;
}

export function unlockAudio(): void {
  const audio = ensureContext();
  if (audio && audio.state === "suspended") void audio.resume();
}

function ensureContext(): AudioContext | null {
  if (muted) return null;
  const Ctor = window.AudioContext;
  if (!Ctor) return null;
  if (!context) context = new Ctor();
  if (context.state === "suspended") void context.resume();
  return context;
}

function once(key: string, play: () => void): void {
  if (heard.has(key)) return;
  heard.add(key);
  play();
}

function tone(
  audio: AudioContext,
  frequency: number,
  start: number,
  duration: number,
  type: OscillatorType,
  peak: number,
): void {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function noiseBurst(audio: AudioContext, start: number, duration: number, peak: number, frequency: number): void {
  const length = Math.max(1, Math.floor(audio.sampleRate * duration));
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) data[index] = Math.random() * 2 - 1;
  const source = audio.createBufferSource();
  source.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(frequency, start);
  const gain = audio.createGain();
  gain.gain.setValueAtTime(peak, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(audio.destination);
  source.start(start);
  source.stop(start + duration);
}

export function playGavel(auctionId: string, amount: number): void {
  once(`gavel:${auctionId}:${amount}`, () => {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    tone(audio, 196, now, 0.09, "triangle", 0.2);
    tone(audio, 98, now + 0.02, 0.14, "sine", 0.16);
    noiseBurst(audio, now, 0.05, 0.12, 900);
  });
}

export function playScoutChime(): void {
  const audio = ensureContext();
  if (!audio) return;
  const now = audio.currentTime;
  tone(audio, 784, now, 0.16, "sine", 0.08);
  tone(audio, 1046, now + 0.08, 0.18, "sine", 0.07);
  tone(audio, 1568, now + 0.16, 0.28, "sine", 0.06);
}

export function playTick(auctionId: string, endsAt: number, second: number): void {
  once(`tick:${auctionId}:${endsAt}:${second}`, () => {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    tone(audio, second === 1 ? 1480 : 1120, now, 0.06, "square", 0.05);
  });
}

export function playHammer(auctionId: string, sold: boolean): void {
  once(`hammer:${auctionId}:${sold ? "sold" : "unsold"}`, () => {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    tone(audio, sold ? 82 : 140, now, sold ? 0.32 : 0.16, "sine", sold ? 0.28 : 0.12);
    noiseBurst(audio, now, sold ? 0.12 : 0.06, sold ? 0.2 : 0.08, sold ? 500 : 1400);
    if (sold) tone(audio, 55, now + 0.04, 0.4, "triangle", 0.14);
  });
}
