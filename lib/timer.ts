/* Cronômetro, temporizador e pomodoro. O estado fica salvo (mesma chave da
   versão original, mt_timer_v1), então continua contando ao trocar de tela
   ou recarregar a página. */

import { useSyncExternalStore } from 'react';
import { Store } from './store';
import { chime, notifyPermission, systemNotification, type Chime } from './notify';
import { timerPrefs } from './timerPrefs';
import { toast } from './toast';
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
function cfg() { return Store.loaded ? Store.settings.pomodoro : { focus: 25, short: 5, long: 15, every: 4, autoBreak: true, autoFocus: false }; }

/* som, aviso na tela e notificação do sistema, conforme o usuário escolheu */
function announce(kind: Chime, title: string, body: string) {
  const p = timerPrefs();
  if (p.asked ? p.sound : !Store.loaded || Store.settings.notify.sound) chime(kind, p.tone, p.volume);
  if (kind !== 'start') toast(title + ': ' + body, 'mark');
  notifySystem(title, body);
}
function notifySystem(title: string, body: string) {
  if (!timerPrefs().notify || notifyPermission() !== 'granted') return;
  // o som já é nosso; a tag faz cada aviso substituir o anterior
  systemNotification(title, { body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: 'mt-timer', renotify: true, silent: timerPrefs().sound });
}

/* Relógio num worker: com a aba em segundo plano, o navegador atrasa o
   setInterval da página em até um minuto, e o aviso de fim chegaria tarde */
function startClock(tick: () => void) {
  const fallback = () => { loop = loop || setInterval(tick, 500); };
  try {
    const url = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 500)'], { type: 'text/javascript' }));
    const w = new Worker(url);
    w.onmessage = tick;
    w.onerror = fallback;
  } catch { fallback(); }
}

export const Timer = {
  get state() { return state; },
  get active() { return !!state; },

  load() {
    if (loaded) return;
    loaded = true;
    try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { state = null; }
    startClock(() => this.tick());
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
      profileId: Store.user?.id || null,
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
    this.announceStart();
  },
  startText(): [title: string, body: string] {
    const sub = Store.subject(state?.subjectId)?.name || '';
    const time = state?.target ? U.fmtMin(Math.round(state.target / 60)) : '';
    return [this.phaseLabel() + ' iniciado', [time, sub].filter(Boolean).join(', ') || 'Bom estudo!'];
  },
  announceStart() { announce('start', ...this.startText()); },
  /* só a notificação (quando a permissão chega depois de iniciar) */
  notifyStart() { if (state) notifySystem(...this.startText()); },
  pause() {
    if (!state || !state.running) return;
    state.elapsedBefore = this.elapsed();
    state.running = false;
    persist(); this.emit();
  },
  resume() {
    if (!state || state.running) return;
    const fresh = state.elapsedBefore === 0;
    state.startedAt = now();
    state.running = true;
    persist(); this.emit();
    if (fresh) this.announceStart(); // próxima fase do pomodoro começando
  },
  toggle() { if (!state) return; if (state.running) this.pause(); else this.resume(); },
  reset() { state = null; persist(); this.emit(); },
  setMeta(patch: Partial<Pick<TimerState, 'subjectId' | 'topicId' | 'type'>>) { if (!state) return; Object.assign(state, patch); persist(); this.emit(); },

  /* os tempos do pomodoro mudaram com ele em andamento */
  retime() {
    if (!state || state.mode !== 'pomodoro') return;
    const target = cfg()[state.phase] * 60;
    if (target > this.elapsed()) state.target = target;
    persist(); this.emit();
  },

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
        const rest = (state.phase === 'long' ? 'descanso longo de ' + c.long : 'descanso de ' + c.short) + ' min';
        if (was === 'focus') announce('focusEnd', 'Foco concluído', state.running ? 'Começou o ' + rest + '.' : 'Continue quando quiser começar o ' + rest + '.');
        else announce('breakEnd', 'Descanso encerrado', state.running ? 'Começou o foco de ' + c.focus + ' min.' : 'Continue quando quiser começar o foco de ' + c.focus + ' min.');
      } else if (state.mode === 'countdown' && !state.notifiedEnd) {
        state.elapsedBefore = state.target;
        state.running = false;
        state.notifiedEnd = true;
        persist();
        announce('end', 'Tempo encerrado', 'O temporizador chegou ao fim. Registre o estudo.');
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
    return state.phase === 'focus' ? 'Foco' : state.phase === 'long' ? 'Descanso longo' : 'Descanso';
  },
  /* minutos para o registro da sessão ao encerrar */
  studiedMinutes() { return Math.max(1, Math.round(this.studiedSeconds() / 60)); },
};

/* Re-renderiza a cada tique do cronômetro (meio segundo) */
export function useTimer() {
  useSyncExternalStore(Timer.subscribe.bind(Timer), () => Timer.getVersion(), () => -1);
  return Timer;
}
