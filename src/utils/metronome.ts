import { useCallback, useEffect, useRef, useState } from 'react';

export const MIN_BPM = 20;
export const MAX_BPM = 300;
export const MIN_BEATS = 1;
export const MAX_BEATS = 12;

export function clampBpm(n: number): number {
  return Math.min(MAX_BPM, Math.max(MIN_BPM, Math.round(n)));
}

export function clampBeats(n: number): number {
  return Math.min(MAX_BEATS, Math.max(MIN_BEATS, Math.round(n)));
}

/** BPM from tap timestamps (ms); uses the last few taps, ignores a gap > 2s. null if < 2 taps. */
export function bpmFromTaps(taps: number[]): number | null {
  const recent = taps.slice(-5);
  if (recent.length < 2) return null;
  const intervals = recent.slice(1).map((t, i) => t - recent[i]);
  const avg = intervals.reduce((a, b) => a + b, 0) / intervals.length;
  return clampBpm(60000 / avg);
}

const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_S = 0.1;

function click(ctx: AudioContext, time: number, accent: boolean) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.frequency.value = accent ? 1500 : 1000;
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.exponentialRampToValueAtTime(accent ? 1 : 0.6, time + 0.002);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
  osc.connect(gain).connect(ctx.destination);
  osc.start(time);
  osc.stop(time + 0.06);
}

/**
 * Metronome engine: schedules clicks on the audio clock (accurate), and reports the
 * current beat index for the visual dots. start() must be called from a user gesture.
 * bpm/beats/muted changes apply on the next beat without restarting.
 */
export function useMetronome(bpm: number, beats: number, muted: boolean) {
  const [running, setRunning] = useState(false);
  const [currentBeat, setCurrentBeat] = useState(-1);
  const ctxRef = useRef<AudioContext | null>(null);
  const timerRef = useRef<number | null>(null);
  const uiTimersRef = useRef<number[]>([]);
  const live = useRef({ bpm, beats, muted });
  useEffect(() => {
    live.current = { bpm, beats, muted };
  }, [bpm, beats, muted]);

  const stop = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    uiTimersRef.current.forEach((t) => window.clearTimeout(t));
    uiTimersRef.current = [];
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setRunning(false);
    setCurrentBeat(-1);
  }, []);

  const start = useCallback(() => {
    if (ctxRef.current) return;
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctor();
    void ctx.resume();
    ctxRef.current = ctx;
    let nextTime = ctx.currentTime + 0.05;
    let beat = 0;

    const tick = () => {
      const { bpm: b, beats: n, muted: m } = live.current;
      while (nextTime < ctx.currentTime + SCHEDULE_AHEAD_S) {
        const idx = beat % n;
        if (!m) click(ctx, nextTime, idx === 0);
        const delay = Math.max(0, (nextTime - ctx.currentTime) * 1000);
        uiTimersRef.current.push(window.setTimeout(() => setCurrentBeat(idx), delay));
        if (uiTimersRef.current.length > 32) uiTimersRef.current.shift();
        nextTime += 60 / b;
        beat = idx + 1;
      }
      timerRef.current = window.setTimeout(tick, LOOKAHEAD_MS);
    };
    tick();
    setRunning(true);
  }, []);

  useEffect(() => stop, [stop]);

  return { running, currentBeat, start, stop };
}
