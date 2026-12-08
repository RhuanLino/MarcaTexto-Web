'use client';

/* Horários da semana: grade fixa de estudo com lembretes */

import { useState } from 'react';
import { Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import type { ScheduleBlock } from '@/lib/types';
import { SubjectSelect, useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Modal } from '../ui';
import { Bars, HBars } from '../charts';

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // segunda a domingo
const HOUR_PX = 46;
const dur = (b: ScheduleBlock) => Math.max(0, U.hmToMin(b.end) - U.hmToMin(b.start));

type Editing = { block: ScheduleBlock | null; weekday: number; start: string };

export function Horarios() {
  useStore();
  const dialogs = useDialogs();
  const [editing, setEditing] = useState<Editing | null>(null);

  if (!Store.loaded || !Store.me) return null;

  const d = Store.d;
  const blocks = d.schedule;
  let h0 = 6, h1 = 23;
  blocks.forEach((b) => { h0 = Math.min(h0, Math.floor(U.hmToMin(b.start) / 60)); h1 = Math.max(h1, Math.ceil(U.hmToMin(b.end) / 60)); });
  h1 = Math.min(24, h1);
  const H = (h1 - h0) * HOUR_PX;
  const hours = Array.from({ length: h1 - h0 }, (_, i) => i);
  const todayWd = U.weekday(U.today());
  const totalMin = U.sum(blocks, dur);
  const goal = d.settings.weeklyGoalMin;
  const nowMin = U.hmToMin(U.timeNow());

  const bySub: Record<string, number> = {};
  blocks.forEach((b) => { const k = b.subjectId || '_'; bySub[k] = (bySub[k] || 0) + dur(b); });
  const subRows = Object.keys(bySub).map((k) => {
    const s = Store.subject(k);
    return { label: s ? s.name : 'Segue o ciclo', value: bySub[k], display: U.fmtMin(bySub[k]), color: s ? s.color : 'var(--ink-2)' };
  }).sort((a, b) => b.value - a.value);
  const dayBars = ORDER.map((wd) => ({
    label: U.WEEKDAYS_SHORT[wd], tipTitle: U.WEEKDAYS[wd],
    value: U.sum(blocks.filter((b) => Number(b.weekday) === wd), dur), color: 'var(--series-1)',
  }));

  /* clique num espaço vazio: cria um horário começando na meia hora clicada */
  const clickCol = (e: React.MouseEvent<HTMLDivElement>, wd: number) => {
    const y = e.clientY - e.currentTarget.getBoundingClientRect().top;
    const min = Math.min(h0 * 60 + Math.floor((y / HOUR_PX) * 2) * 30, 23 * 60 + 30);
    setEditing({ block: null, weekday: wd, start: U.minToHM(min) });
  };

  const clearAll = async () => {
    if (await dialogs.confirm('Apagar todos os horários da semana?', { danger: true, ok: 'Apagar' })) Store.clearSchedule();
  };

  return (
    <>
      <div className="toolbar">
        <div>
          <strong>{U.fmtMin(totalMin)} planejados por semana</strong>
          <div className="muted small">
            Meta semanal: {U.fmtMin(goal)}{goal ? (totalMin >= goal ? '. A grade cobre a meta.' : '. Faltam ' + U.fmtMin(goal - totalMin) + ' na grade.') : ''}
          </div>
        </div>
        <span className="spacer" />
        {blocks.length > 0 && <button className="btn danger" onClick={clearAll}>Limpar grade</button>}
        <button className="btn primary" onClick={() => setEditing({ block: null, weekday: todayWd, start: '19:00' })}><Icon name="plus" />Novo horário</button>
      </div>
      <p className="muted small" style={{ margin: '-6px 0 14px' }}>
        Clique num espaço vazio para criar um horário. Horários sem disciplina seguem o ciclo quando você gera o cronograma. Com as notificações ligadas, você recebe um aviso antes de cada bloco.
      </p>

      <div className="week-grid">
        <div className="wh" />
        {ORDER.map((wd) => <div key={wd} className={'wh' + (wd === todayWd ? ' today' : '')}>{U.WEEKDAYS_SHORT[wd]}</div>)}
        <div className="week-hours" style={{ height: H }}>
          {hours.map((i) => <span key={i} style={{ top: i * HOUR_PX }}>{i ? String(h0 + i).padStart(2, '0') + 'h' : ''}</span>)}
        </div>
        {ORDER.map((wd) => (
          <div key={wd} className="week-col" style={{ height: H }} onClick={(e) => clickCol(e, wd)}>
            {hours.map((i) => <div key={i} className="slot-line" style={{ top: i * HOUR_PX }} />)}
            {wd === todayWd && nowMin >= h0 * 60 && nowMin <= h1 * 60 && (
              <div className="now-line" style={{ top: ((nowMin - h0 * 60) / 60) * HOUR_PX }} />
            )}
            {blocks.filter((b) => Number(b.weekday) === wd).map((b) => {
              const s = Store.subject(b.subjectId);
              return (
                <button
                  key={b.id}
                  className="week-block"
                  style={{
                    top: ((U.hmToMin(b.start) - h0 * 60) / 60) * HOUR_PX,
                    height: Math.max(20, (dur(b) / 60) * HOUR_PX - 2),
                    background: s ? s.color : 'var(--ink-2)',
                  }}
                  onClick={(e) => { e.stopPropagation(); setEditing({ block: b, weekday: Number(b.weekday), start: b.start }); }}
                >
                  {b.label || (s ? s.name : 'Ciclo')}<small>{b.start}–{b.end}</small>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="grid cols-2" style={{ marginTop: 16 }}>
        <section className="panel">
          <div className="panel-head"><h2>Tempo planejado por disciplina</h2></div>
          <HBars rows={subRows} />
        </section>
        <section className="panel">
          <div className="panel-head"><h2>Por dia</h2></div>
          <Bars data={dayBars} fmt={(v) => U.fmtMin(v, { zero: '0' })} minutes height={180} label="Horas planejadas por dia da semana" />
        </section>
      </div>

      {editing && <BlockModal {...editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function BlockModal({ block, weekday, start, onClose }: Editing & { onClose: () => void }) {
  const [f, setF] = useState(() => ({
    weekday: block ? Number(block.weekday) : weekday,
    days: [weekday],
    start: block?.start || start,
    end: block?.end || U.minToHM(Math.min(U.hmToMin(start) + 120, 1439)),
    subjectId: block?.subjectId || '',
    label: block?.label || '',
    notify: block ? block.notify !== false : true,
  }));
  const set = (patch: Partial<typeof f>) => setF((o) => ({ ...o, ...patch }));
  const toggleDay = (wd: number, on: boolean) => set({ days: on ? [...f.days, wd] : f.days.filter((x) => x !== wd) });

  const save = () => {
    if (!f.start || !f.end || f.end <= f.start) { toast('O fim precisa ser depois do início.', 'bad'); return false; }
    const base = { start: f.start, end: f.end, subjectId: f.subjectId, label: f.label.trim(), notify: f.notify };
    if (block) Store.upsert('schedule', { id: block.id, weekday: f.weekday, ...base });
    else {
      const days = ORDER.filter((wd) => f.days.includes(wd));
      if (!days.length) { toast('Escolha pelo menos um dia.', 'bad'); return false; }
      Store.addScheduleBlocks(days.map((wd) => ({ weekday: wd, ...base })));
    }
  };

  return (
    <Modal
      title={block ? 'Editar horário' : 'Novo horário de estudo'}
      size="wide"
      onClose={onClose}
      actions={[
        ...(block ? [{ label: 'Excluir', cls: 'danger', left: true, onClick: () => { Store.remove('schedule', block.id); } }] : []),
        { label: 'Cancelar' },
        { label: 'Salvar', cls: 'primary', onClick: save },
      ]}
    >
      <form className="form-grid" onSubmit={(e) => e.preventDefault()}>
        {block ? (
          <label className="field full"><span>Dia</span>
            <select className="input" value={f.weekday} onChange={(e) => set({ weekday: Number(e.target.value) })}>
              {ORDER.map((wd) => <option key={wd} value={wd}>{U.WEEKDAYS[wd]}</option>)}
            </select>
          </label>
        ) : (
          <div className="field full"><span>Dias</span>
            <div className="row">
              {ORDER.map((wd) => (
                <label key={wd} className="check">
                  <input type="checkbox" checked={f.days.includes(wd)} onChange={(e) => toggleDay(wd, e.target.checked)} /> {U.WEEKDAYS_SHORT[wd]}
                </label>
              ))}
            </div>
          </div>
        )}
        <label className="field"><span>Início</span><input className="input" type="time" required value={f.start} onChange={(e) => set({ start: e.target.value })} /></label>
        <label className="field"><span>Fim</span><input className="input" type="time" required value={f.end} onChange={(e) => set({ end: e.target.value })} /></label>
        <label className="field"><span>Disciplina</span><SubjectSelect value={f.subjectId} emptyLabel="Seguir o ciclo" onChange={(id) => set({ subjectId: id })} /></label>
        <label className="field"><span>Nome do bloco (opcional)</span>
          <input className="input" value={f.label} placeholder="Ex.: Questões, Revisão do dia" onChange={(e) => set({ label: e.target.value })} />
        </label>
        <label className="check full">
          <input type="checkbox" checked={f.notify} onChange={(e) => set({ notify: e.target.checked })} /> Avisar {Store.settings.notify.scheduleLead} min antes e na hora de começar
        </label>
      </form>
    </Modal>
  );
}
