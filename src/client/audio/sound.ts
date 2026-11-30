/**
 * Audio de Agartha: música de fondo aleatoria + efectos de sonido sintetizados (Web Audio).
 * Los ajustes (prendido/apagado y volúmenes) se guardan por persona en este navegador.
 */
import { useSyncExternalStore } from 'react';
import { TRACKS, type Track } from './tracks';

export interface SoundSettings {
  musicOn: boolean;
  musicVolume: number; // 0..1
  sfxOn: boolean;
  sfxVolume: number; // 0..1
}

const KEY = 'agartha.sonido';
const DEFAULTS: SoundSettings = { musicOn: true, musicVolume: 0.35, sfxOn: true, sfxVolume: 0.7 };

let settings: SoundSettings = (() => {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULTS; }
})();
let nowPlaying: Track | null = null;
const listeners = new Set<() => void>();
let snapshot: { settings: SoundSettings; nowPlaying: Track | null } = { settings, nowPlaying };
const emit = () => { snapshot = { settings, nowPlaying }; listeners.forEach((l) => l()); };

export function useSound() {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => snapshot);
}

export function updateSettings(p: Partial<SoundSettings>) {
  settings = { ...settings, ...p };
  localStorage.setItem(KEY, JSON.stringify(settings));
  applyMusic();
  emit();
}

// ───────────────────────── Música ─────────────────────────

let audio: HTMLAudioElement | null = null;
let queue: Track[] = [];
let unlocked = false;

function shuffled(): Track[] {
  const a = TRACKS.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  // que no repita el último tema al volver a mezclar
  if (nowPlaying && a[0].file === nowPlaying.file) a.push(a.shift()!);
  return a;
}

export function nextTrack() {
  if (!audio) return;
  if (!queue.length) queue = shuffled();
  nowPlaying = queue.shift()!;
  audio.src = `/music/${nowPlaying.file}`;
  if (settings.musicOn && unlocked) audio.play().catch(() => {});
  emit();
}

function applyMusic() {
  if (!audio) return;
  audio.volume = settings.musicVolume;
  if (settings.musicOn && unlocked) {
    if (!audio.src) nextTrack();
    else audio.play().catch(() => {});
  } else audio.pause();
}

/** Los navegadores no dejan sonar nada hasta que la persona toca algo: arrancamos con el primer clic. */
export function initAudio() {
  if (audio) return;
  audio = new Audio();
  audio.preload = 'auto';
  audio.addEventListener('ended', nextTrack);
  audio.addEventListener('error', () => setTimeout(nextTrack, 1000));
  const unlock = () => {
    unlocked = true;
    ctx();
    applyMusic();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);
  // Sonido de clic en cualquier botón
  document.addEventListener('click', (e) => {
    const el = (e.target as HTMLElement).closest('button, input[type=checkbox], input[type=radio]');
    if (el && !(el as HTMLButtonElement).disabled) sfx.click();
  }, true);
}

// ───────────────────────── Efectos (sintetizados) ─────────────────────────

let ac: AudioContext | null = null;
function ctx(): AudioContext | null {
  if (!ac) {
    try { ac = new AudioContext(); } catch { return null; }
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

function out(c: AudioContext, gain: number): GainNode {
  const g = c.createGain();
  g.gain.value = gain * settings.sfxVolume;
  g.connect(c.destination);
  return g;
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; gain?: number; at?: number; slide?: number; attack?: number } = {}) {
  if (!settings.sfxOn || !unlocked) return;
  const c = ctx();
  if (!c) return;
  const t = c.currentTime + (opts.at ?? 0);
  const o = c.createOscillator();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, t);
  if (opts.slide) o.frequency.exponentialRampToValueAtTime(opts.slide, t + dur);
  const g = out(c, opts.gain ?? 0.3);
  const env = c.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(1, t + (opts.attack ?? 0.005));
  env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(env).connect(g);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(dur: number, opts: { gain?: number; at?: number; freq?: number; q?: number } = {}) {
  if (!settings.sfxOn || !unlocked) return;
  const c = ctx();
  if (!c) return;
  const t = c.currentTime + (opts.at ?? 0);
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = opts.freq ?? 1200;
  f.Q.value = opts.q ?? 1;
  src.connect(f).connect(out(c, opts.gain ?? 0.4));
  src.start(t);
}

export const sfx = {
  /** Clic de madera en botones y menús. */
  click() { noise(0.04, { freq: 2400, q: 3, gain: 0.35 }); tone(900, 0.05, { type: 'triangle', gain: 0.08 }); },
  /** Loseta apoyada en la mesa. */
  place() { tone(140, 0.18, { slide: 70, gain: 0.5 }); noise(0.09, { freq: 500, q: 0.8, gain: 0.5 }); },
  /** Seguidor de madera. */
  meeple() { tone(520, 0.07, { type: 'triangle', gain: 0.25 }); tone(780, 0.09, { type: 'triangle', gain: 0.2, at: 0.05 }); noise(0.03, { freq: 3000, q: 4, gain: 0.25 }); },
  /** Puntos: monedas. */
  score() { [988, 1319, 1568].forEach((f, i) => tone(f, 0.22, { type: 'triangle', gain: 0.18, at: i * 0.07 })); },
  /** Te toca: campana. */
  yourTurn() { [523, 1046, 1568].forEach((f, i) => tone(f, 1.2 - i * 0.3, { gain: 0.16 / (i + 1), attack: 0.004 })); tone(659, 0.9, { gain: 0.1, at: 0.18 }); },
  /** Tic-tac de los últimos 10 segundos (más agudo y fuerte al final). */
  tick(secondsLeft: number) {
    const urgent = secondsLeft <= 3;
    noise(0.03, { freq: urgent ? 4200 : 3000, q: 6, gain: urgent ? 0.5 : 0.35 });
    tone(urgent ? 1400 : 1000, 0.06, { type: 'square', gain: urgent ? 0.07 : 0.04 });
    if (urgent) tone(1400, 0.06, { type: 'square', gain: 0.06, at: 0.15 });
  },
  /** Se acabó el tiempo: cuerno grave. */
  timeout() { tone(220, 0.6, { type: 'sawtooth', gain: 0.08, slide: 160, attack: 0.04 }); tone(110, 0.7, { type: 'triangle', gain: 0.2, slide: 80 }); },
  /** Fin de partida: fanfarria. */
  fanfare() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i === 3 ? 1.1 : 0.22, { type: 'triangle', gain: 0.2, at: i * 0.16 })); },
  /** Error / no se puede. */
  error() { tone(200, 0.15, { type: 'square', gain: 0.06 }); tone(150, 0.2, { type: 'square', gain: 0.06, at: 0.1 }); },
};
