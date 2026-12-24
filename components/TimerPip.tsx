'use client';

/* Cronômetro dentro da janela flutuante. Fica na casca do app para continuar
   aberto ao trocar de tela. */

import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Pip, usePipWindow } from '@/lib/pip';
import { Store } from '@/lib/store';
import { useTimer } from '@/lib/timer';
import { useStore } from '@/lib/useStore';
import { useDialogs } from './Dialogs';
import { Icon } from './Icon';
import { subjectName } from './ui';

export function TimerPip() {
  const win = usePipWindow();
  return win ? <Mini win={win} /> : null;
}

function Mini({ win }: { win: Window }) {
  useStore();
  const timer = useTimer();
  const dialogs = useDialogs();
  const st = timer.state;
  const theme = Store.user?.theme;

  // sem cronômetro (registrado, descartado ou saiu da conta) a janela fecha
  useEffect(() => { if (!st) Pip.close(); }, [st]);
  useEffect(() => Pip.attach(), []);
  useEffect(() => {
    win.document.documentElement.setAttribute('data-theme', document.documentElement.getAttribute('data-theme') || 'light');
  }, [win, theme]);

  if (!st) return null;
  const rest = st.mode === 'pomodoro' && st.phase !== 'focus';
  const over = st.mode === 'countdown' && st.notifiedEnd;
  const pct = st.target ? Math.min(100, (timer.elapsed() / st.target) * 100) : 0;
  const finish = () => { window.focus(); dialogs.finishTimer(); };

  return createPortal(
    <div className={'pip' + (rest ? ' break' : '')}>
      <div className="pip-phase">{over ? 'Tempo encerrado' : timer.phaseLabel()}{st.running || over ? '' : ' (pausado)'}</div>
      <div className="pip-time" role="timer" aria-live="off">{timer.display()}</div>
      {st.subjectId && <div className="pip-sub">{subjectName(st.subjectId)}</div>}
      {st.target > 0 && <div className="pip-bar"><i style={{ width: pct + '%' }} /></div>}
      <div className="pip-actions">
        {!over && (
          <button className={'btn sm ' + (st.running ? '' : 'mark')} onClick={() => timer.toggle()}>
            <Icon name={st.running ? 'pause' : 'play'} />{st.running ? 'Pausar' : 'Continuar'}
          </button>
        )}
        {st.mode === 'pomodoro' && (
          <button className="btn sm" aria-label={rest ? 'Pular descanso' : 'Encerrar foco'} title={rest ? 'Pular descanso' : 'Encerrar foco'} onClick={() => timer.nextPhase(false)}><Icon name="skip" /></button>
        )}
        <button className={'btn sm ' + (over ? 'primary' : '')} aria-label="Encerrar e registrar" title="Encerrar e registrar" onClick={finish}><Icon name="stop" />{over && 'Registrar'}</button>
      </div>
    </div>,
    win.document.body,
  );
}
