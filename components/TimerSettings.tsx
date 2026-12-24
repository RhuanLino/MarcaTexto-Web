'use client';

/* Ajustes do cronômetro: tempos do pomodoro, sons, notificações e janela flutuante */

import { useState } from 'react';
import { notifyPermission, chime, requestNotify } from '@/lib/notify';
import { Pip } from '@/lib/pip';
import { Store } from '@/lib/store';
import { Timer, type StartOpts } from '@/lib/timer';
import { TONES, setTimerPrefs, timerPrefs, type Tone } from '@/lib/timerPrefs';
import * as U from '@/lib/utils';
import { Icon } from './Icon';
import { Modal } from './ui';

/* ---------- tempos do pomodoro ---------- */
export interface PomoForm { focus: string; short: string; long: string; every: string; autoBreak: boolean; autoFocus: boolean }
type PomoNum = 'focus' | 'short' | 'long' | 'every';

const LIMITS: Record<PomoNum, [def: number, min: number, max: number]> = { focus: [25, 1, 180], short: [5, 1, 60], long: [15, 1, 90], every: [4, 1, 12] };
const PRESETS: [focus: number, short: number, long: number, every: number][] = [[25, 5, 15, 4], [50, 10, 20, 3], [90, 20, 30, 2]];

export function pomoForm(): PomoForm {
  const c = Store.settings.pomodoro;
  return { focus: String(c.focus), short: String(c.short), long: String(c.long), every: String(c.every), autoBreak: c.autoBreak, autoFocus: c.autoFocus };
}

const pomoValue = (f: PomoForm, k: PomoNum) => { const [def, lo, hi] = LIMITS[k]; return U.clamp(Math.round(Number(f[k])) || def, lo, hi); };

/* guarda na conta, já dentro dos limites */
export function savePomo(f: PomoForm) {
  Object.assign(Store.settings.pomodoro, {
    focus: pomoValue(f, 'focus'), short: pomoValue(f, 'short'), long: pomoValue(f, 'long'), every: pomoValue(f, 'every'),
    autoBreak: f.autoBreak, autoFocus: f.autoFocus,
  });
  Store.commit();
  Timer.retime();
}

export function PomodoroFields({ value, onChange }: { value: PomoForm; onChange: (patch: Partial<PomoForm>) => void }) {
  const field = (k: PomoNum, label: string, unit: string) => (
    <label className="field"><span>{label}</span>
      <span className="with-unit"><input className="input num" type="number" inputMode="numeric" min={LIMITS[k][1]} max={LIMITS[k][2]} value={value[k]} onChange={(e) => onChange({ [k]: e.target.value })} /><i>{unit}</i></span>
    </label>
  );
  const [focus, short, long, every] = (['focus', 'short', 'long', 'every'] as const).map((k) => pomoValue(value, k));
  return (
    <div className="stack" style={{ gap: 12 }}>
      <div className="row" style={{ gap: 6 }} role="group" aria-label="Tempos prontos">
        {PRESETS.map(([a, b, c, n]) => {
          const on = focus === a && short === b && long === c && every === n;
          return (
            <button key={a} type="button" className={'chip pomo-preset' + (on ? ' primary' : '')} aria-pressed={on}
              onClick={() => onChange({ focus: String(a), short: String(b), long: String(c), every: String(n) })}>{a} / {b} / {c}</button>
          );
        })}
      </div>
      <div className="pomo-grid">
        {field('focus', 'Foco', 'min')}
        {field('short', 'Descanso', 'min')}
        {field('long', 'Descanso longo', 'min')}
        {field('every', 'Longo a cada', 'focos')}
      </div>
      <p className="muted small" style={{ margin: 0 }}>
        Uma volta: {U.plural(every, 'foco', 'focos')} de {focus} min{every > 1 && <>, com {short} min de descanso entre eles</>}, e {long} min de descanso longo. Total de {U.fmtMin(every * focus + (every - 1) * short + long)}.
      </p>
      <div className="row">
        <label className="check small"><input type="checkbox" checked={value.autoBreak} onChange={(e) => onChange({ autoBreak: e.target.checked })} /> Iniciar o descanso sozinho</label>
        <label className="check small"><input type="checkbox" checked={value.autoFocus} onChange={(e) => onChange({ autoFocus: e.target.checked })} /> Voltar ao foco sozinho</label>
      </div>
    </div>
  );
}

/* tempos com o pomodoro em andamento */
export function PomodoroModal({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState(pomoForm);
  return (
    <Modal title="Tempos do pomodoro" onClose={onClose} actions={[{ label: 'Cancelar' }, { label: 'Salvar', cls: 'primary', onClick: () => savePomo(f) }]}>
      <PomodoroFields value={f} onChange={(p) => setF((x) => ({ ...x, ...p }))} />
      <p className="muted small" style={{ marginBottom: 0 }}>A fase atual também muda, a não ser que o novo tempo dela já tenha passado.</p>
    </Modal>
  );
}

/* ---------- sons, notificações e janela flutuante ---------- */
/* Com `start`, é a pergunta feita na primeira vez que o usuário inicia o cronômetro */
export function TimerPrefsModal({ start, onStart, onClose }: { start?: StartOpts; onStart: (o: StartOpts) => void; onClose: () => void }) {
  const [f, setF] = useState(() => {
    const p = timerPrefs();
    return { ...p, sound: p.asked ? p.sound : Store.settings.notify.sound, pip: Pip.supported() && (p.asked ? p.pip : true) };
  });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const perm = notifyPermission();
  const canNotify = perm === 'granted' || perm === 'default';

  const save = () => {
    const notify = f.notify && canNotify;
    setTimerPrefs({ ...f, notify, asked: true });
    // a janela só abre no próprio clique, então vem antes do pedido de permissão
    if (start) onStart(start);
    if (notify && perm === 'default') {
      requestNotify().then((r) => {
        if (r !== 'granted') setTimerPrefs({ notify: false });
        else if (start) Timer.notifyStart();
      });
    }
  };

  return (
    <Modal
      top
      title={start ? 'Como quer ser avisado?' : 'Sons e avisos do cronômetro'}
      onClose={onClose}
      actions={[{ label: 'Cancelar' }, { label: start ? <><Icon name="play" />Salvar e começar</> : 'Salvar', cls: start ? 'mark' : 'primary', onClick: save }]}
    >
      {start && <p style={{ marginTop: 0 }}>Escolha uma vez só. Depois dá para mudar em &quot;Sons e avisos&quot;, na tela do cronômetro.</p>}
      <div className="opt-list">
        <div>
          <label className="check"><input type="checkbox" checked={f.sound} onChange={(e) => set({ sound: e.target.checked })} /> <strong>Tocar sons</strong></label>
          <p>Ao iniciar e quando o foco, o descanso ou o temporizador acabam.</p>
          {f.sound && (
            <div className="row">
              <label className="field"><span className="sr-only">Som</span>
                <select className="input" value={f.tone} onChange={(e) => { const tone = e.target.value as Tone; set({ tone }); chime('focusEnd', tone, f.volume); }}>
                  {TONES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
              <label className="row small" style={{ gap: 8, flexWrap: 'nowrap' }}>Volume
                <input type="range" min={5} max={100} step={5} value={f.volume} aria-valuetext={f.volume + '%'} onChange={(e) => set({ volume: Number(e.target.value) })} />
              </label>
              <button type="button" className="btn sm" onClick={() => chime('focusEnd', f.tone, f.volume)}><Icon name="play" />Ouvir</button>
            </div>
          )}
        </div>
        <div>
          <label className="check"><input type="checkbox" checked={f.notify && canNotify} disabled={!canNotify} onChange={(e) => set({ notify: e.target.checked })} /> <strong>Mostrar notificações</strong></label>
          <p>{perm === 'denied' ? 'Estão bloqueadas neste navegador. Libere nas permissões do site para usar.'
            : perm === 'unsupported' ? 'Este navegador não oferece notificações neste endereço.'
              : 'Do sistema, ao iniciar e ao terminar, mesmo com o app em segundo plano.' + (perm === 'default' ? ' O navegador vai pedir a sua permissão.' : '')}</p>
        </div>
        <div>
          <label className="check"><input type="checkbox" checked={f.pip} disabled={!Pip.supported()} onChange={(e) => set({ pip: e.target.checked })} /> <strong>Abrir janela flutuante</strong></label>
          <p>{Pip.supported()
            ? 'O tempo fica numa janelinha por cima dos outros programas (picture-in-picture), aberta ao iniciar.'
            : 'Disponível no Chrome e no Edge para computador.'}</p>
        </div>
      </div>
    </Modal>
  );
}
