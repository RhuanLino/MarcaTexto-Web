'use client';

/* Cronograma: calendário mensal com agendamentos, estudos feitos, revisões e prova */

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { STUDY_TYPES, Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import type { CalendarEvent } from '@/lib/types';
import { SubjectSelect, TopicSelect, useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Modal, SubjectDot, subjectName, topicName } from '../ui';
import { NoPlan } from './NoPlan';

const EV_TYPES = [['estudo', 'Estudo'], ['revisao', 'Revisão'], ['simulado', 'Simulado'], ['redacao', 'Redação'], ['prova', 'Prova'], ['outro', 'Outro']] as const;
const evTypeLabel = (t?: string) => EV_TYPES.find((x) => x[0] === t)?.[1] || 'Outro';
const typeLabel = (id: string) => STUDY_TYPES.find((x) => x.id === id)?.label || id;
const subColor = (id?: string) => Store.subject(id)?.color || 'var(--line-strong)';
const byTime = (a: { time?: string }, b: { time?: string }) => (a.time || '').localeCompare(b.time || '');

type Show = { sessions: boolean; reviews: boolean; sched: boolean };
/* mês, dia e filtros lembrados ao trocar de tela */
const memo: { month: string | null; selected: string | null; show: Show } = { month: null, selected: null, show: { sessions: true, reviews: true, sched: true } };

export function Cronograma() {
  useStore();
  const router = useRouter();
  const [month, setMonth] = useState<string | null>(memo.month);
  const [selected, setSelected] = useState<string | null>(memo.selected);
  const [show, setShow] = useState<Show>(memo.show);
  const [editing, setEditing] = useState<{ ev: CalendarEvent | null; date: string } | null>(null);
  const [generating, setGenerating] = useState(false);
  useEffect(() => { memo.month = month; memo.selected = selected; memo.show = show; }, [month, selected, show]);

  if (!Store.loaded || !Store.me) return null;
  const plan = Store.plan();
  if (!plan) return <NoPlan />;

  const d = Store.d;
  const today = U.today();
  const curMonth = month || U.monthStart(today);
  const sel = selected || today;
  const gridStart = U.weekStart(curMonth);
  const gridEnd = U.addDays(U.weekStart(U.monthEnd(curMonth)), 6);
  const days = U.range(gridStart, gridEnd);
  const byDay = Store.minutesByDate(d.sessions.filter((s) => s.date >= gridStart && s.date <= gridEnd));
  const evByDay = U.groupBy(d.events.filter((e) => e.date >= gridStart && e.date <= gridEnd), (e) => e.date);
  const revByDay = U.groupBy(d.reviews.filter((r) => !r.done && r.dueDate >= gridStart && r.dueDate <= gridEnd), (r) => r.dueDate);

  const pick = (day: string) => {
    setSelected(day);
    if (day.slice(0, 7) !== curMonth.slice(0, 7)) setMonth(U.monthStart(day));
    if (window.innerWidth < 1100) document.getElementById('dayPanel')?.scrollIntoView({ behavior: 'smooth' });
  };

  const openGenerate = () => {
    const cyc = Store.cycleState();
    if (!d.schedule.length) { toast('Cadastre primeiro seus horários da semana.', 'bad'); router.push('/horarios'); return; }
    if (!cyc || !cyc.items.length) { toast('Monte primeiro o ciclo de estudos.', 'bad'); router.push('/plano'); return; }
    setGenerating(true);
  };

  return (
    <>
      <div className="toolbar">
        <button className="btn" aria-label="Mês anterior" onClick={() => setMonth(U.addMonths(curMonth, -1))}><Icon name="left" /></button>
        <h2 className="section-title" style={{ margin: 0, minWidth: 190, textAlign: 'center' }}>{U.fmtMonth(curMonth)}</h2>
        <button className="btn" aria-label="Próximo mês" onClick={() => setMonth(U.addMonths(curMonth, 1))}><Icon name="right" /></button>
        <button className="btn" onClick={() => { setMonth(U.monthStart(today)); setSelected(today); }}>Hoje</button>
        <span className="spacer" />
        {([['sessions', 'Estudado'], ['reviews', 'Revisões'], ['sched', 'Horários fixos']] as const).map(([k, l]) => (
          <label key={k} className="check small">
            <input type="checkbox" checked={show[k]} onChange={(e) => setShow({ ...show, [k]: e.target.checked })} /> {l}
          </label>
        ))}
        <button className="btn" onClick={openGenerate}><Icon name="spark" />Gerar pelo ciclo</button>
        <button className="btn primary" onClick={() => setEditing({ ev: null, date: sel })}><Icon name="plus" />Agendar</button>
      </div>

      <div className="cal-layout">
        <div>
          <div className="cal-head">{['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((w) => <span key={w}>{w}</span>)}</div>
          <div className="cal-grid">
            {days.map((day) => {
              const chips: React.ReactNode[] = [];
              if (plan.examDate === day) chips.push(<div key="exam" className="cal-ev exam">Prova: {plan.name}</div>);
              (evByDay[day] || []).slice().sort(byTime).forEach((e) => chips.push(
                <div key={e.id} className={'cal-ev' + (e.type === 'prova' ? ' exam' : '') + (e.done ? ' done' : '')} style={{ borderLeftColor: subColor(e.subjectId) }}>
                  {(e.time ? e.time + ' ' : '') + e.title}
                </div>,
              ));
              if (show.sched && day >= today) Store.blocksForDay(day).forEach((b) => chips.push(
                <div key={'b' + b.id} className="cal-ev sched" style={{ borderLeftColor: subColor(b.subjectId) }}>
                  {b.start + ' ' + (b.label || subjectName(b.subjectId, 'Estudo'))}
                </div>,
              ));
              if (show.reviews && revByDay[day]) chips.push(<div key="rev" className="cal-ev review">{U.plural(revByDay[day].length, 'revisão', 'revisões')}</div>);
              const cls = (day.slice(0, 7) !== curMonth.slice(0, 7) ? 'out ' : '') + (day === today ? 'today ' : '') + (day === sel ? 'sel' : '');
              return (
                <button key={day} className={'cal-day ' + cls} aria-label={U.fmtDateLong(day)} onClick={() => pick(day)}>
                  <span className="d">
                    <span>{Number(day.slice(8))}</span>
                    {show.sessions && byDay[day] ? <span className="studied">{U.fmtMin(byDay[day])}</span> : null}
                  </span>
                  {chips.slice(0, 3)}
                  {chips.length > 3 && <span className="cal-more">+{chips.length - 3}</span>}
                </button>
              );
            })}
          </div>
        </div>
        <DayPanel day={sel} onAdd={() => setEditing({ ev: null, date: sel })} onEdit={(ev) => setEditing({ ev, date: ev.date })} />
      </div>

      {editing && (
        <EventModal
          ev={editing.ev}
          date={editing.date}
          onClose={() => setEditing(null)}
          onSaved={(date) => { setSelected(date); setMonth(U.monthStart(date)); }}
        />
      )}
      {generating && <GenerateModal onClose={() => setGenerating(false)} />}
    </>
  );
}

function DayPanel({ day, onAdd, onEdit }: { day: string; onAdd: () => void; onEdit: (ev: CalendarEvent) => void }) {
  const dialogs = useDialogs();
  const d = Store.d, plan = Store.plan();
  const sess = d.sessions.filter((s) => s.date === day);
  const evs = d.events.filter((e) => e.date === day).sort(byTime);
  const revs = d.reviews.filter((r) => r.dueDate === day);
  const blocks = Store.blocksForDay(day);
  const t = Store.totals(sess);
  const h3 = (first?: boolean) => ({ margin: first ? '8px 0 4px' : '14px 0 4px' });

  return (
    <aside className="panel" id="dayPanel">
      <div className="panel-head">
        <h2>{U.fmtDateLong(day)}</h2>
        <span className="spacer" />
        <button className="btn sm primary" onClick={onAdd}><Icon name="plus" />Agendar</button>
      </div>
      {plan?.examDate === day && <p className="chip mark" style={{ margin: '0 0 10px' }}>Dia da prova</p>}

      <h3 className="small muted" style={h3(true)}>Agendado</h3>
      {evs.length ? (
        <ul className="list">
          {evs.map((e) => (
            <li key={e.id}>
              <input type="checkbox" checked={!!e.done} aria-label="Concluído" style={{ width: 18, height: 18, accentColor: 'var(--ok)' }} onChange={(x) => Store.setEventDone(e.id, x.target.checked)} />
              <div className="grow">
                <div className="title" style={e.done ? { textDecoration: 'line-through' } : undefined}>{e.title}</div>
                <div className="meta">
                  {(e.time ? e.time + (e.endTime ? '–' + e.endTime : '') + ', ' : '') + evTypeLabel(e.type) + (e.subjectId ? ', ' + subjectName(e.subjectId) : '') + (e.notify ? ', com lembrete' : '')}
                </div>
              </div>
              {e.subjectId && !e.done && (
                <button className="btn sm ghost" aria-label="Estudar" onClick={() => dialogs.openStart({ subjectId: e.subjectId, topicId: e.topicId || '' })}><Icon name="play" /></button>
              )}
              <button className="btn sm ghost" aria-label="Editar" onClick={() => onEdit(e)}><Icon name="edit" /></button>
            </li>
          ))}
        </ul>
      ) : <p className="muted small">Nada agendado.</p>}

      {blocks.length > 0 && <>
        <h3 className="small muted" style={h3()}>Horários fixos</h3>
        <ul className="list">
          {blocks.map((b) => (
            <li key={b.id}>
              <SubjectDot s={Store.subject(b.subjectId)} />
              <div className="grow"><div className="title">{b.label || subjectName(b.subjectId, 'Estudo')}</div><div className="meta">{b.start}–{b.end}</div></div>
            </li>
          ))}
        </ul>
      </>}

      {revs.length > 0 && <>
        <h3 className="small muted" style={h3()}>Revisões</h3>
        <ul className="list">
          {revs.map((r) => (
            <li key={r.id}>
              <SubjectDot s={Store.subject(r.subjectId)} />
              <div className="grow">
                <div className="title">{topicName(r.subjectId, r.topicId) || subjectName(r.subjectId)}</div>
                <div className="meta">{subjectName(r.subjectId) + (r.done ? ', feita' : '')}</div>
              </div>
            </li>
          ))}
        </ul>
      </>}

      <h3 className="small muted" style={h3()}>Estudado{t.minutes ? ': ' + U.fmtMin(t.minutes) : ''}</h3>
      {sess.length ? (
        <ul className="list">
          {sess.map((s) => (
            <li key={s.id}>
              <SubjectDot s={Store.subject(s.subjectId)} />
              <div className="grow">
                <div className="title">{subjectName(s.subjectId)}</div>
                <div className="meta">{typeLabel(s.type) + (s.right + s.wrong ? ', ' + s.right + '/' + (s.right + s.wrong) + ' questões' : '')}</div>
              </div>
              <strong className="num">{U.fmtMin(s.minutes)}</strong>
            </li>
          ))}
        </ul>
      ) : <p className="muted small">Nenhum estudo registrado.</p>}
      {day <= U.today() && (
        <button className="btn sm" style={{ marginTop: 10 }} onClick={() => dialogs.openSession({ date: day })}><Icon name="plus" />Registrar estudo neste dia</button>
      )}
    </aside>
  );
}

function EventModal({ ev, date, onClose, onSaved }: { ev: CalendarEvent | null; date: string; onClose: () => void; onSaved: (date: string) => void }) {
  const dialogs = useDialogs();
  const [f, setF] = useState({
    title: ev?.title || '', type: ev?.type || 'estudo', date: ev?.date || date, time: ev?.time || '', endTime: ev?.endTime || '',
    subjectId: ev?.subjectId || '', topicId: ev?.topicId || '', notes: ev?.notes || '', notify: ev ? !!ev.notify : true, repeatUntil: '',
  });
  const set = (patch: Partial<typeof f>) => setF((o) => ({ ...o, ...patch }));

  const save = () => {
    const title = f.title.trim() || (f.subjectId ? subjectName(f.subjectId) : '');
    if (!title) { toast('Dê um título ou escolha uma disciplina.', 'bad'); return false; }
    if (!f.date) { toast('Informe a data.', 'bad'); return false; }
    const base = { title, type: f.type, time: f.time, endTime: f.endTime, subjectId: f.subjectId, topicId: f.topicId, notes: f.notes, notify: f.notify };
    if (ev) Store.upsert('events', { id: ev.id, date: f.date, ...base });
    else {
      const until = f.repeatUntil && f.repeatUntil > f.date ? f.repeatUntil : f.date;
      const group = U.uid();
      const list: Omit<CalendarEvent, 'id' | 'createdAt'>[] = [];
      for (let dd = f.date; dd <= until && list.length < 104; dd = U.addDays(dd, 7)) list.push({ ...base, date: dd, done: false, group });
      Store.addEvents(list);
      if (list.length > 1) toast(list.length + ' agendamentos criados.', 'ok');
    }
    onSaved(f.date);
  };

  const remove = async () => {
    if (!ev || !(await dialogs.confirm('Excluir este agendamento?', { danger: true, ok: 'Excluir' }))) return false;
    Store.remove('events', ev.id);
  };

  return (
    <Modal
      title={ev ? 'Editar agendamento' : 'Novo agendamento'}
      size="wide"
      onClose={onClose}
      actions={[
        ...(ev ? [{ label: 'Excluir', cls: 'danger', left: true, onClick: remove }] : []),
        { label: 'Cancelar' },
        { label: 'Salvar', cls: 'primary', onClick: save },
      ]}
    >
      <form className="form-grid" onSubmit={(e) => e.preventDefault()}>
        <label className="field full"><span>Título</span>
          <input className="input" value={f.title} placeholder="Deixe em branco para usar o nome da disciplina" onChange={(e) => set({ title: e.target.value })} />
        </label>
        <label className="field"><span>Tipo</span>
          <select className="input" value={f.type} onChange={(e) => set({ type: e.target.value })}>
            {EV_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="field"><span>Data</span><input className="input" type="date" required value={f.date} onChange={(e) => set({ date: e.target.value })} /></label>
        <label className="field"><span>Início</span><input className="input" type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} /></label>
        <label className="field"><span>Fim</span><input className="input" type="time" value={f.endTime} onChange={(e) => set({ endTime: e.target.value })} /></label>
        <label className="field"><span>Disciplina</span><SubjectSelect value={f.subjectId} onChange={(id) => set({ subjectId: id, topicId: '' })} /></label>
        <label className="field"><span>Tópico</span><TopicSelect subjectId={f.subjectId} value={f.topicId} onChange={(id) => set({ topicId: id })} /></label>
        <label className="field full"><span>Anotações</span><textarea className="input" rows={2} value={f.notes} onChange={(e) => set({ notes: e.target.value })} /></label>
        <label className="check"><input type="checkbox" checked={f.notify} onChange={(e) => set({ notify: e.target.checked })} /> Lembrar {Store.settings.notify.eventLead} min antes</label>
        {!ev && (
          <label className="field"><span>Repetir toda semana até</span><input className="input" type="date" value={f.repeatUntil} onChange={(e) => set({ repeatUntil: e.target.value })} /></label>
        )}
      </form>
    </Modal>
  );
}

function GenerateModal({ onClose }: { onClose: () => void }) {
  const [from, setFrom] = useState(() => U.today());
  const [weeks, setWeeks] = useState(2);
  const [clear, setClear] = useState(true);
  return (
    <Modal
      title="Gerar cronograma pelo ciclo"
      onClose={onClose}
      actions={[
        { label: 'Cancelar' },
        {
          label: 'Gerar', cls: 'primary', onClick: () => {
            if (!from) { toast('Informe a data inicial.', 'bad'); return false; }
            const n = Store.generateEventsFromCycle(from, weeks, clear);
            toast(U.plural(n, 'agendamento criado', 'agendamentos criados') + '.', 'ok');
          },
        },
      ]}
    >
      <p style={{ marginTop: 0 }}>Os horários fixos que não têm disciplina definida recebem as disciplinas do ciclo, em ordem, a partir da etapa atual. Os horários com disciplina fixa são mantidos.</p>
      <form className="form-grid" onSubmit={(e) => e.preventDefault()}>
        <label className="field"><span>A partir de</span><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="field"><span>Semanas</span>
          <select className="input" value={weeks} onChange={(e) => setWeeks(Number(e.target.value))}>{[1, 2, 4, 8].map((w) => <option key={w} value={w}>{w}</option>)}</select>
        </label>
        <label className="check full"><input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} /> Apagar agendamentos gerados antes a partir dessa data</label>
      </form>
    </Modal>
  );
}
