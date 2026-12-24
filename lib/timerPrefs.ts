/* Preferências de som, notificação e janela flutuante do cronômetro. Ficam neste
   aparelho (e não na conta), porque a permissão de notificação também é por aparelho. */

import { useSyncExternalStore } from 'react';

const KEY = 'mt_timer_prefs';

export type Tone = 'sino' | 'digital' | 'suave';
export const TONES: [Tone, string][] = [['sino', 'Sino'], ['suave', 'Suave'], ['digital', 'Digital']];

export interface TimerPrefs {
  asked: boolean; // já perguntamos ao usuário?
  sound: boolean;
  tone: Tone;
  volume: number; // 0 a 100
  notify: boolean;
  pip: boolean;
}

const DEFAULTS: TimerPrefs = { asked: false, sound: true, tone: 'sino', volume: 70, notify: true, pip: false };

let prefs: TimerPrefs | null = null;
const listeners = new Set<() => void>();

export function parsePrefs(raw: string | null): TimerPrefs {
  let o: Partial<TimerPrefs> | null = null;
  try { o = JSON.parse(raw || 'null'); } catch { /* usa o padrão */ }
  const p = { ...DEFAULTS, ...(o && typeof o === 'object' ? o : {}) };
  const volume = Number(p.volume);
  return {
    ...p,
    tone: TONES.some(([t]) => t === p.tone) ? p.tone : DEFAULTS.tone,
    volume: Number.isFinite(volume) ? Math.min(100, Math.max(0, volume)) : DEFAULTS.volume,
  };
}

export function timerPrefs(): TimerPrefs {
  if (!prefs) {
    let raw: string | null = null;
    try { raw = localStorage.getItem(KEY); } catch { /* sem armazenamento */ }
    prefs = parsePrefs(raw);
  }
  return prefs;
}

export function setTimerPrefs(patch: Partial<TimerPrefs>) {
  prefs = { ...timerPrefs(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch { /* ok */ }
  listeners.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const useTimerPrefs = () => useSyncExternalStore(subscribe, timerPrefs, () => DEFAULTS);
