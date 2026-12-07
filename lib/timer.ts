/* Cronômetro, temporizador e pomodoro. O estado fica salvo (mesma chave da
   versão original, mt_timer_v1), então continua contando ao trocar de tela
   ou recarregar a página. */

import { useSyncExternalStore } from 'react';
import { Store } from './store';
import { show } from './notify';
import * as U from './utils';
import type { StudyType } from './types';

const KEY = 'mt_timer_v1';

export type TimerMode = 'pomodoro' | 'stopwatch' | 'countdown';
export type Phase = 'focus' | 'short' | 'long';

export interface TimerState {
  profileId: string | null;
  mode: TimerMode;
  running: boolean;
  startedAt: number;
  elapsedBefore: number;
  target: number; // segundos da fase (0 no cronômetro livre)
  phase: Phase;
  pomoCount: number;
  focusAccum: number;
  subjectId: string;
  topicId: string;
  type: StudyType;
  reviewId: string;
  date: string;
  startClock: string;
  notifiedEnd: boolean;
}

export interface StartOpts { mode?: TimerMode; subjectId?: string; topicId?: string; type?: string; minutes?: number | string; reviewId?: string }

const listeners = new Set<() => void>();
let state: TimerState | null = null;
let loop: ReturnType<typeof setInterval> | null = null;
let version = 0;
let loaded = false;

const now = () => Date.now();
function persist() { try { if (state) localStorage.setItem(KEY, JSON.stringify(state)); else localStorage.removeItem(KEY); } catch { /* ok */ } }
function cfg() { return Store.root && Store.d ? Store.settings.pomodoro : { focus: 25, short: 5, long: 15, every: 4, autoBreak: true, autoFocus: false }; }

export const Timer = {
  get state() { return state; },
  get active() { return !!state; },

  load() {
    if (loaded) return;
    loaded = true;
    try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { state = null; }
    if (!loop) loop = setInterval(() => this.tick(), 500);
  },
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  getVersion() { return version; },
  emit() { version++; listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); },

  /* segundos corridos na fase atual */
  elapsed() {
    if (!state) return 0;
    return state.elapsedBefore + (state.running ? (now() - state.startedAt) / 1000 : 0);
  },
  remaining() { return state && state.target ? Math.max(0, state.target - this.elapsed()) : null; },
  /* segundos de estudo efetivo (sem contar as pausas do pomodoro) */
  studiedSeconds() {
    if (!state) return 0;
    if (state.mode === 'stopwatch') return this.elapsed();
    if (state.mode === 'countdown') return Math.min(this.elapsed(), state.target);
    return state.focusAccum + (state.phase === 'focus' ? Math.min(this.elapsed(), state.target) : 0);
  },

  start(opts: StartOpts) {
    const c = cfg();
    const mode = opts.mode || 'stopwatch';
    state = {
      profileId: Store.root.activeProfileId,
      mode,
      running: true,
      startedAt: now(),
      elapsedBefore: 0,
      target: mode === 'countdown' ? Math.max(1, Number(opts.minutes) || 30) * 60 : mode === 'pomodoro' ? c.focus * 60 : 0,
      phase: 'focus',
      pomoCount: 0,
      focusAccum: 0,
      subjectId: opts.subjectId || '',
      topicId: opts.topicId || '',
      type: (opts.type || 'teoria') as StudyType,
      reviewId: opts.reviewId || '',
      date: U.today(),
      startClock: U.timeNow(),
      notifiedEnd: false,
    };
    persist(); this.emit();
  },
  pause() {
    if (!state || !state.running) return;
    state.elapsedBefore = this.elapsed();
    state.running = false;
    persist(); this.emit();
  },
  resume() {
    if (!state || state.running) return;
    state.startedAt = now();
    state.running = true;
    persist(); this.emit();
  },
  toggle() { if (!state) return; if (state.running) this.pause(); else this.resume(); },
  reset() { state = null; persist(); this.emit(); },
  setMeta(patch: Partial<Pick<TimerState, 'subjectId' | 'topicId' | 'type'>>) { if (!state) return; Object.assign(state, patch); persist(); this.emit(); },

  /* avança para a próxima fase do pomodoro */
  nextPhase(fromTick = false) {
    if (!state || state.mode !== 'pomodoro') return;
    const c = cfg();
    const endedAt = fromTick && state.running ? state.startedAt + (state.target - state.elapsedBefore) * 1000 : now();
    if (state.phase === 'focus') {
      state.focusAccum += fromTick ? state.target : Math.min(this.elapsed(), state.target);
      state.pomoCount += 1;
      state.phase = state.pomoCount % c.every === 0 ? 'long' : 'short';
      state.target = (state.phase === 'long' ? c.long : c.short) * 60;
      state.running = fromTick ? !!c.autoBreak : false;
    } else {
      state.phase = 'focus';
      state.target = c.focus * 60;
      state.running = fromTick ? !!c.autoFocus : false;
    }
    state.elapsedBefore = 0;
    state.startedAt = state.running ? Math.min(now(), endedAt) : now();
    persist(); this.emit();
  },

  tick() {
    if (!state) return;
    if (state.running && state.target && (this.remaining() ?? 1) <= 0) {
      if (state.mode === 'pomodoro') {
        const was = state.phase;
        this.nextPhase(true);
        const c = cfg();
        if (was === 'focus') show('Pomodoro concluído', state.phase === 'long' ? 'Hora da pausa longa de ' + c.long + ' minutos.' : 'Hora da pausa curta de ' + c.short + ' minutos.', { tag: 'pomo', beep: 'break', system: true, silentLog: true });
        else show('Pausa encerrada', 'Bora para mais um pomodoro.', { tag: 'pomo', beep: 'end', system: true, silentLog: true });
      } else if (state.mode === 'countdown' && !state.notifiedEnd) {
        state.elapsedBefore = state.target;
        state.running = false;
        state.notifiedEnd = true;
        persist();
        show('Tempo encerrado', 'O temporizador chegou ao fim. Registre o estudo.', { tag: 'countdown', beep: 'end', system: true, silentLog: true });
      }
    }
    this.emit();
  },

  display() {
    if (!state) return '00:00';
    if (state.mode === 'stopwatch') return U.fmtClock(this.elapsed());
    return U.fmtClock(Math.ceil(this.remaining() || 0));
  },
  phaseLabel() {
    if (!state) return '';
    if (state.mode === 'stopwatch') return 'Cronômetro';
    if (state.mode === 'countdown') return 'Temporizador';
    return state.phase === 'focus' ? 'Foco' : state.phase === 'long' ? 'Pausa longa' : 'Pausa curta';
  },
  /* minutos para o registro da sessão ao encerrar */
  studiedMinutes() { return Math.max(1, Math.round(this.studiedSeconds() / 60)); },
};

/* Re-renderiza a cada tique do cronômetro (meio segundo) */
export function useTimer() {
  useSyncExternalStore(Timer.subscribe.bind(Timer), () => Timer.getVersion(), () => -1);
  return Timer;
}
