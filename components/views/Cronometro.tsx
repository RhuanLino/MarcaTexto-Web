'use client';

/* Cronômetro, pomodoro e temporizador */

import { useEffect, useState } from 'react';
import { STUDY_TYPES, Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { Timer, useTimer, type TimerMode, type TimerState } from '@/lib/timer';
import { beep } from '@/lib/notify';
import * as U from '@/lib/utils';
import { SubjectSelect, TopicSelect, TypeSelect, useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { SubjectDot, subjectName } from '../ui';
import { NoPlan } from './NoPlan';

const CIRC = 2 * Math.PI * 140;
const MODE_KEY = 'mt_last_mode';

export function Cronometro() {
  useStore();
  const timer = useTimer();
  const dialogs = useDialogs();

  // barra de espaço pausa e continua
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as Element).matches?.('input, textarea, select, [contenteditable]')) return;
      if (e.key === ' ' && Timer.active) { e.preventDefault(); Timer.toggle(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  if (!Store.loaded || !Store.me) return null;
  if (!Store.plan()) return <NoPlan msg="Para usar o cronômetro, crie um plano de estudos com as suas disciplinas." />;

  const st = timer.state;
  return (
    <div className="timer-stage">
      {st ? <Active st={st} onFinish={dialogs.finishTimer} confirm={dialogs.confirm} /> : <Setup />}
      <Today onLog={() => dialogs.openSession()} />
    </div>
  );
}

/* ---------- antes de começar ---------- */
function Setup() {
  const c = Store.settings.pomodoro;
  const cyc = Store.cycleState();
  const next = cyc && cyc.currentIndex >= 0 ? cyc.items[cyc.currentIndex] : null;
  const [mode, setModeState] = useState<TimerMode>(() => {
    try { return (localStorage.getItem(MODE_KEY) as TimerMode) || 'pomodoro'; } catch { return 'pomodoro'; }
  });
  const [f, setF] = useState({
    subjectId: next?.subjectId || '', topicId: '', type: 'teoria', minutes: next ? next.minutes - next.done : 50,
    focus: c.focus, short: c.short, long: c.long, every: c.every, autoBreak: c.autoBreak, autoFocus: c.autoFocus,
  });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const setMode = (m: TimerMode) => { setModeState(m); try { localStorage.setItem(MODE_KEY, m); } catch { /* ok */ } };

  const start = () => {
    const pc = Store.settings.pomodoro;
    pc.focus = U.clamp(Number(f.focus) || 25, 1, 180);
    pc.short = U.clamp(Number(f.short) || 5, 1, 60);
    pc.long = U.clamp(Number(f.long) || 15, 1, 90);
    pc.every = U.clamp(Number(f.every) || 4, 1, 12);
    pc.autoBreak = f.autoBreak; pc.autoFocus = f.autoFocus;
    Store.commit();
    Timer.start({ mode, subjectId: f.subjectId, topicId: f.topicId, type: f.type, minutes: f.minutes });
    beep();
  };

  const num = (k: 'focus' | 'short' | 'long' | 'every', label: string) => (
    <label className="field"><span>{label}</span><input className="input num" type="number" min={1} value={f[k]} onChange={(e) => set({ [k]: Number(e.target.value) })} /></label>
  );

  return (
    <section className="timer-face">
      <form className="stack" style={{ width: '100%', maxWidth: 520, textAlign: 'left' }} onSubmit={(e) => { e.preventDefault(); start(); }}>
        <div className="seg" style={{ alignSelf: 'center' }}>
          {([['pomodoro', 'Pomodoro'], ['stopwatch', 'Cronômetro'], ['countdown', 'Temporizador']] as const).map(([m, label]) => (
            <button key={m} type="button" className={mode === m ? 'on' : ''} onClick={() => setMode(m)}>{label}</button>
          ))}
        </div>
        <div className="form-grid">
          <label className="field"><span>Disciplina</span><SubjectSelect value={f.subjectId} onChange={(subjectId) => set({ subjectId, topicId: '' })} /></label>
          <label className="field"><span>Tópico</span><TopicSelect subjectId={f.subjectId} value={f.topicId} onChange={(topicId) => set({ topicId })} /></label>
          <label className="field"><span>Tipo de estudo</span><TypeSelect value={f.type} onChange={(type) => set({ type })} /></label>
          {mode === 'countdown' && (
            <label className="field"><span>Duração (min)</span><input className="input num" type="number" min={1} value={f.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })} /></label>
          )}
        </div>
        {mode === 'pomodoro' && (
          <fieldset style={{ border: '1px solid var(--line)', borderRadius: 12, padding: '12px 14px' }}>
            <legend className="small" style={{ fontWeight: 700, padding: '0 6px' }}>Pomodoro</legend>
            <div className="form-grid" style={{ gridTemplateColumns: 'repeat(4,minmax(0,1fr))' }}>
              {num('focus', 'Foco')}{num('short', 'Pausa curta')}{num('long', 'Pausa longa')}{num('every', 'Longa a cada')}
            </div>
            <div className="row" style={{ marginTop: 10 }}>
              <label className="check small"><input type="checkbox" checked={f.autoBreak} onChange={(e) => set({ autoBreak: e.target.checked })} /> Iniciar pausas sozinho</label>
              <label className="check small"><input type="checkbox" checked={f.autoFocus} onChange={(e) => set({ autoFocus: e.target.checked })} /> Voltar ao foco sozinho</label>
            </div>
          </fieldset>
        )}
        <button className="btn mark lg" type="submit"><Icon name="play" />Começar</button>
        {next && <p className="muted small" style={{ textAlign: 'center', margin: 0 }}>Sugestão do ciclo: {subjectName(next.subjectId)}, faltam {U.fmtMin(next.minutes - next.done)}.</p>}
      </form>
    </section>
  );
}

/* ---------- cronômetro em andamento ---------- */
function Active({ st, onFinish, confirm }: { st: TimerState; onFinish: () => void; confirm: (m: string, o?: { ok?: string; danger?: boolean }) => Promise<boolean> }) {
  const c = Store.settings.pomodoro;
  const isBreak = st.mode === 'pomodoro' && st.phase !== 'focus';
  const frac = st.mode === 'stopwatch' ? (Timer.elapsed() % 3600) / 3600 : st.target ? Math.min(1, Timer.elapsed() / st.target) : 0;
  const filled = st.pomoCount % c.every || (st.pomoCount && st.phase === 'long' ? c.every : 0);

  return (
    <section className="timer-face">
      <div className={'ring ' + (isBreak ? 'break' : '')}>
        <svg viewBox="0 0 300 300">
          <circle className="track" cx="150" cy="150" r="140" fill="none" strokeWidth="12" />
          <circle className="prog" cx="150" cy="150" r="140" fill="none" strokeWidth="12" strokeDasharray={CIRC.toFixed(1)} strokeDashoffset={(CIRC * (1 - frac)).toFixed(1)} />
        </svg>
        <div className="readout">
          <div className="time" role="timer" aria-live="off">{Timer.display()}</div>
          <div className="phase">{Timer.phaseLabel()}{st.running ? '' : ' (pausado)'}</div>
          {st.mode === 'pomodoro' && (
            <div className="pomo-dots" aria-label={st.pomoCount + ' pomodoros concluídos'}>
              {Array.from({ length: c.every }, (_, i) => <i key={i} className={i < filled ? 'on' : ''} />)}
            </div>
          )}
        </div>
      </div>
      <div className="muted">
        Estudo efetivo: <strong className="num" style={{ color: 'var(--ink)' }}>{U.fmtClock(Timer.studiedSeconds())}</strong>
        {st.mode === 'pomodoro' ? ', ' + U.plural(st.pomoCount, 'pomodoro', 'pomodoros') : ''}
      </div>
      <div className="timer-controls">
        <button className={'btn lg ' + (st.running ? '' : 'mark')} onClick={() => Timer.toggle()}>
          {st.running ? <><Icon name="pause" />Pausar</> : <><Icon name="play" />Continuar</>}
        </button>
        {st.mode === 'pomodoro' && (
          <button className="btn lg" onClick={() => Timer.nextPhase(false)}><Icon name="skip" />{isBreak ? 'Pular pausa' : 'Encerrar pomodoro'}</button>
        )}
        <button className="btn primary lg" onClick={onFinish}><Icon name="stop" />Encerrar e registrar</button>
      </div>
      <form className="form-grid three" style={{ width: '100%', textAlign: 'left' }} onSubmit={(e) => e.preventDefault()}>
        <label className="field"><span>Disciplina</span><SubjectSelect value={st.subjectId} onChange={(subjectId) => Timer.setMeta({ subjectId, topicId: '' })} /></label>
        <label className="field"><span>Tópico</span><TopicSelect subjectId={st.subjectId} value={st.topicId} onChange={(topicId) => Timer.setMeta({ topicId })} /></label>
        <label className="field"><span>Tipo</span><TypeSelect value={st.type} onChange={(type) => Timer.setMeta({ type: type as TimerState['type'] })} /></label>
      </form>
      <button className="btn ghost sm danger" onClick={async () => {
        if (await confirm('Descartar o tempo deste cronômetro sem registrar?', { danger: true, ok: 'Descartar' })) Timer.reset();
      }}>Descartar cronômetro</button>
      <p className="muted small" style={{ margin: 0 }}>Dica: a barra de espaço pausa e continua. O tempo continua contando se você trocar de tela.</p>
    </section>
  );
}

/* ---------- resumo do dia ---------- */
function Today({ onLog }: { onLog: () => void }) {
  const today = U.today();
  const ss = Store.sessions({ from: today, to: today }).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const t = Store.totals(ss);
  const goal = Store.settings.dailyGoalMin;
  const typeLabel = (id: string) => STUDY_TYPES.find((x) => x.id === id)?.label || id;
  return (
    <section className="panel">
      <div className="panel-head"><h2>Hoje</h2><span className="spacer" /><button className="btn sm" onClick={onLog}><Icon name="plus" />Registro manual</button></div>
      <div className="stat"><span className="value">{U.fmtMin(t.minutes)}</span><span className="sub">de {U.fmtMin(goal)} na meta diária</span></div>
      <div className="bar" style={{ margin: '10px 0 16px' }}><i style={{ width: Math.min(100, U.pct(t.minutes, goal)) + '%' }} /></div>
      {ss.length
        ? <ul className="list">{ss.map((s) => (
          <li key={s.id}>
            <SubjectDot s={Store.subject(s.subjectId)} />
            <div className="grow">
              <div className="title">{subjectName(s.subjectId)}</div>
              <div className="meta">{typeLabel(s.type)}{s.startTime ? ', ' + s.startTime : ''}{s.right + s.wrong ? ', ' + s.right + '/' + (s.right + s.wrong) + ' questões' : ''}</div>
            </div>
            <strong className="num">{U.fmtMin(s.minutes)}</strong>
          </li>
        ))}</ul>
        : <p className="muted">Nenhuma sessão registrada hoje ainda.</p>}
    </section>
  );
}
