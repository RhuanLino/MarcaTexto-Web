'use client';

/* Plano de estudos: dados do concurso, ciclo de estudos, disciplinas e metas */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import type { Plan } from '@/lib/types';
import { useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Donut } from '../charts';
import { SubjectDot } from '../ui';
import { CycleCountsModal, CycleSummary, GenerateCycleModal, blockTitle } from '../CycleDialogs';
import { NoPlan, NoSubjects } from './NoPlan';
import { PreEdital } from './PreEdital';

type Tab = 'preedital' | 'ciclo' | 'disciplinas' | 'metas';
const memo = { tab: 'ciclo' as Tab }; // aba lembrada ao trocar de tela, como no original

export function Plano() {
  useStore();
  const dialogs = useDialogs();
  const [tab, setTab] = useState<Tab>(memo.tab);
  useEffect(() => { memo.tab = tab; }, [tab]);

  if (!Store.loaded || !Store.me) return null;
  const plan = Store.plan();
  if (!plan) return <NoPlan />;
  const plans = Store.plans();
  const days = plan.examDate ? U.diffDays(U.today(), plan.examDate) : null;

  const delPlan = async () => {
    if (await dialogs.confirm('Excluir o plano "' + plan.name + '"? As disciplinas, sessões, revisões e simulados deste plano serão apagados.', { danger: true, ok: 'Excluir plano' })) {
      Store.deletePlan(plan.id);
      toast('Plano excluído.');
    }
  };

  return (
    <>
      <div className="toolbar">
        <div>
          <h2 className="section-title" style={{ margin: 0 }}>{plan.name}</h2>
          <div className="muted small">
            {[plan.cargo, plan.banca].filter(Boolean).join(', ') || 'Cargo e banca não informados'}
            {plan.examDate ? ', prova em ' + U.fmtDate(plan.examDate) + (days !== null && days >= 0 ? ' (' + U.plural(days, 'dia', 'dias') + ')' : '') : ''}
          </div>
        </div>
        <span className="spacer" />
        {plans.length > 1 && (
          <select className="input" style={{ width: 'auto' }} aria-label="Plano ativo" value={plan.id} onChange={(e) => Store.setActivePlan(e.target.value)}>
            {plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        )}
        <button className="btn" onClick={() => dialogs.openPlan(plan)}><Icon name="edit" />Editar plano</button>
        <button className="btn" onClick={() => dialogs.openPlan()}><Icon name="plus" />Novo plano</button>
        <button className="btn danger" onClick={delPlan}><Icon name="trash" /><span className="sr-only">Excluir plano</span></button>
      </div>
      <div className="tabs" role="tablist">
        {([['preedital', 'Pré-edital'], ['ciclo', 'Ciclo de estudos'], ['disciplinas', 'Disciplinas'], ['metas', 'Metas']] as const).map(([id, l]) => (
          <button key={id} role="tab" className={tab === id ? 'on' : ''} aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>
        ))}
      </div>
      {tab === 'preedital' ? <PreEdital key={plan.id} /> : tab === 'ciclo' ? <Ciclo plan={plan} /> : tab === 'disciplinas' ? <Disciplinas plan={plan} /> : <Metas key={Store.me.id} />}
    </>
  );
}

/* ---------- ciclo ---------- */
type CycleModal = { kind: 'generate'; reassess?: boolean } | { kind: 'counts' } | null;

function Ciclo({ plan }: { plan: Plan }) {
  const dialogs = useDialogs();
  const [modal, setModal] = useState<CycleModal>(null);
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const subs = Store.subjects();
  if (!subs.length) return <NoSubjects />;

  const st = Store.cycleState(plan.id)!;
  const cfg = Store.cycleConfig(plan.id);
  const restart = async () => {
    if (await dialogs.confirm('Zerar os blocos feitos nesta volta? Ela não conta como ciclo completo. O histórico e os tópicos estudados continuam.')) Store.restartCycle(plan.id);
  };
  const remove = async (id: string) => {
    if (await dialogs.confirm('Remover este bloco da sequência?')) Store.removeCycleItem(plan.id, id);
  };
  const drop = () => { if (drag) Store.reorderCycle(plan.id, drag.from, drag.over); setDrag(null); };

  const bySub: Record<string, number> = {};
  st.items.forEach((it) => { const k = it.kind === 'review' ? 'review' : it.subjectId; bySub[k] = (bySub[k] || 0) + 1; });
  const last = st.loops > 0 ? Store.cycleSummary(plan.id, st.loops - 1) : null;

  return (
    <div className="grid dash">
      <section className="panel span-7">
        <div className="panel-head">
          <h2>Sequência do ciclo</h2><span className="spacer" />
          <button className="btn sm" onClick={() => setModal({ kind: 'generate' })}><Icon name="spark" />{st.items.length ? 'Regenerar' : 'Gerar ciclo'}</button>
          {st.items.length > 0 && <button className="btn sm" onClick={() => setModal({ kind: 'counts' })}>Ajustar blocos</button>}
        </div>
        <p className="muted small" style={{ marginTop: -6 }}>
          Uma fila fixa e circular. Sempre que for estudar, faça o próximo bloco pendente. Faltou um dia? Nada atrasa: você retoma de onde parou.
          Arraste os blocos para mudar a ordem.
        </p>
        {st.items.length ? (
          <div className="cycle-list">
            {st.items.map((it, i) => {
              const s = Store.subject(it.subjectId);
              const current = i === st.currentIndex;
              const over = drag && drag.over === i && drag.from !== i;
              return (
                <div
                  key={it.id}
                  className={'cycle-item' + (current ? ' current' : '') + (it.complete ? ' done' : '') + (over ? ' drop-target' : '') + (drag?.from === i ? ' dragging' : '')}
                  draggable
                  onDragStart={(e) => { e.dataTransfer.effectAllowed = 'move'; setDrag({ from: i, over: i }); }}
                  onDragOver={(e) => { e.preventDefault(); if (drag && drag.over !== i) setDrag({ ...drag, over: i }); }}
                  onDrop={(e) => { e.preventDefault(); drop(); }}
                  onDragEnd={() => setDrag(null)}
                >
                  <span className="n">{i + 1}</span>
                  <div className="row" style={{ gap: 8 }}>
                    {it.kind === 'review' ? <i className="dot" style={{ background: 'var(--muted)' }} /> : <SubjectDot s={s} />}
                    <strong>{blockTitle(it)}</strong>
                    {current && <span className="chip mark">Próximo</span>}
                    {it.done > 0 && !it.skipped && <span className="chip ok">Feito</span>}
                    {it.skipped && <span className="chip warn">Pulado</span>}
                    {it.doneAt && <span className="muted small">{U.fmtDateTime(it.doneAt)}</span>}
                  </div>
                  <div className="row" style={{ gap: 4 }}>
                    {current && <Link className="btn sm mark" href="/estudar"><Icon name="play" /><span className="sr-only">Estudar</span></Link>}
                    <button className="btn sm ghost" aria-label="Subir" onClick={() => Store.moveCycleItem(plan.id, it.id, -1)}>▲</button>
                    <button className="btn sm ghost" aria-label="Descer" onClick={() => Store.moveCycleItem(plan.id, it.id, 1)}>▼</button>
                    <button className="btn sm ghost" aria-label="Remover" onClick={() => remove(it.id)}><Icon name="trash" /></button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty">
            <h3>Ciclo vazio</h3>
            <p>Gere o ciclo pelo peso e pela dificuldade de cada disciplina.</p>
            <button className="btn primary" onClick={() => setModal({ kind: 'generate' })}><Icon name="spark" />Gerar ciclo</button>
          </div>
        )}
      </section>
      <section className="panel span-5">
        <div className="panel-head">
          <h2>Ciclo {st.loops + 1}</h2><span className="spacer" />
          {st.items.length > 0 && <button className="btn sm" onClick={restart}>Zerar volta</button>}
        </div>
        <div className="stat">
          <span className="value">{st.blocksDone} / {st.blocks}</span>
          <span className="sub">blocos nesta volta. {U.plural(st.loops, 'ciclo completo', 'ciclos completos')} até agora.</span>
        </div>
        <div className="bar" style={{ margin: '12px 0 18px' }}><i style={{ width: U.pct(st.blocksDone, st.blocks) + '%' }} /></div>
        <div className="row small" style={{ marginBottom: 12 }}>
          <label className="row" style={{ gap: 6 }}>Bloco de
            <input className="input num" style={{ width: 76 }} type="number" min={5} step={5} defaultValue={cfg.blockMinutes} key={cfg.blockMinutes}
              onBlur={(e) => { const m = Number(e.target.value); if (m && m !== cfg.blockMinutes) Store.setBlockMinutes(plan.id, m); }} /> min
          </label>
          <span className="muted">{U.fmtMin(st.total)} por volta{cfg.finalStretch ? ', modo reta final' : ''}</span>
        </div>
        <Donut
          segments={[
            ...subs.filter((s) => bySub[s.id]).map((s) => ({ label: s.name, value: bySub[s.id], color: s.color })),
            ...(bySub.review ? [{ label: 'Revisão/Questões', value: bySub.review, color: 'var(--muted)' }] : []),
          ]}
          fmt={(v) => U.plural(v, 'bloco', 'blocos')} centerSub="blocos" label="Blocos de cada disciplina no ciclo"
        />
      </section>

      {last && (
        <section className="panel span-12">
          <div className="panel-head">
            <h2>Resumo do ciclo {last.loop + 1}</h2><span className="spacer" />
            <button className="btn sm primary" onClick={() => setModal({ kind: 'generate', reassess: true })}>Reavaliar dificuldades</button>
          </div>
          <CycleSummary plan={plan} loop={last.loop} />
        </section>
      )}

      {modal?.kind === 'generate' && <GenerateCycleModal plan={plan} reassess={modal.reassess} onClose={() => setModal(null)} />}
      {modal?.kind === 'counts' && <CycleCountsModal plan={plan} onClose={() => setModal(null)} />}
    </div>
  );
}

/* ---------- disciplinas ---------- */
function Disciplinas({ plan }: { plan: Plan }) {
  const dialogs = useDialogs();
  const subs = Store.subjects();
  const addSub = <button className="btn primary" onClick={() => dialogs.openSubject()}><Icon name="plus" />Nova disciplina</button>;

  if (!subs.length) {
    return (
      <div className="panel empty">
        <h3>Nenhuma disciplina</h3>
        <p>Adicione as disciplinas do edital. Você também pode colar o conteúdo programático inteiro na tela do edital.</p>
        <div className="row" style={{ justifyContent: 'center' }}>{addSub}<Link className="btn" href="/edital">Importar edital</Link></div>
      </div>
    );
  }

  const del = async (id: string, name: string) => {
    if (await dialogs.confirm('Excluir "' + name + '"? Os tópicos, as sessões e as revisões dessa disciplina serão apagados.', { danger: true, ok: 'Excluir disciplina' })) Store.deleteSubject(id);
  };

  return (
    <>
      <div className="toolbar">
        <span className="muted">{U.plural(subs.length, 'disciplina', 'disciplinas')} em {plan.name}</span>
        <span className="spacer" />
        <Link className="btn" href="/edital"><Icon name="edital" />Editar tópicos</Link>
        {addSub}
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Disciplina</th><th className="c">Peso</th><th className="c">Dificuldade</th><th className="c">Tópicos</th><th>Edital</th><th className="r">Tempo</th><th className="r">Questões</th><th className="r">Acertos</th><th /></tr></thead>
          <tbody>
            {subs.map((s) => {
              const t = Store.totals(Store.sessions({ subjectId: s.id }));
              const p = Store.subjectProgress(s);
              return (
                <tr key={s.id}>
                  <td><div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><SubjectDot s={s} /><strong>{s.name}</strong></div></td>
                  <td className="c num">{s.weight}</td>
                  <td className="c num">{s.difficulty ?? 2}</td>
                  <td className="c num">{s.topics.length}</td>
                  <td style={{ minWidth: 140 }}>
                    <div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><div className="bar thin" style={{ flex: 1 }}><i style={{ width: p.pct + '%' }} /></div><span className="num small">{p.pct}%</span></div>
                  </td>
                  <td className="r num">{U.fmtMin(t.minutes)}</td>
                  <td className="r num">{t.questions}</td>
                  <td className="r">
                    {t.accuracy === null ? <span className="muted">–</span> : <span className={'acc ' + (t.accuracy >= 80 ? 'ok' : t.accuracy >= 60 ? 'warn' : 'bad')}>{t.accuracy}%</span>}
                  </td>
                  <td className="r nowrap">
                    <button className="btn sm ghost" aria-label="Subir" onClick={() => Store.moveSubject(s.id, -1)}>▲</button>
                    <button className="btn sm ghost" aria-label="Descer" onClick={() => Store.moveSubject(s.id, 1)}>▼</button>
                    <button className="btn sm ghost" aria-label="Editar" onClick={() => dialogs.openSubject(s)}><Icon name="edit" /></button>
                    <button className="btn sm ghost" aria-label="Excluir" onClick={() => del(s.id, s.name)}><Icon name="trash" /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

/* ---------- metas ---------- */
function Metas() {
  const s = Store.settings;
  const [daily, setDaily] = useState(s.dailyGoalMin / 60);
  const [weekly, setWeekly] = useState(s.weeklyGoalMin / 60);
  const [daysOn, setDaysOn] = useState<number[]>(s.weekStudyDays);
  const n = daysOn.length;

  return (
    <section className="panel" style={{ maxWidth: 720 }}>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        s.dailyGoalMin = Math.round((Number(daily) || 0) * 60);
        s.weeklyGoalMin = Math.round((Number(weekly) || 0) * 60);
        s.weekStudyDays = [...daysOn].sort((a, b) => a - b);
        Store.commit();
        toast('Metas salvas.', 'ok');
      }}>
        <div className="form-grid">
          <label className="field"><span>Meta diária (horas)</span><input className="input num" type="number" min={0} step={0.25} value={daily} onChange={(e) => setDaily(Number(e.target.value))} /></label>
          <label className="field"><span>Meta semanal (horas)</span><input className="input num" type="number" min={0} step={0.5} value={weekly} onChange={(e) => setWeekly(Number(e.target.value))} /></label>
        </div>
        <div className="field">
          <span>Dias de estudo na semana</span>
          <div className="row">
            {U.WEEKDAYS_SHORT.map((w, i) => (
              <label key={i} className="check">
                <input type="checkbox" checked={daysOn.includes(i)} onChange={(e) => setDaysOn(e.target.checked ? [...daysOn, i] : daysOn.filter((x) => x !== i))} /> {w}
              </label>
            ))}
          </div>
          <small>Usado no lembrete de meta diária e no cálculo de horas por dia.</small>
        </div>
        <div className="row end">
          <span className="muted small">{n ? 'Para a meta semanal: cerca de ' + U.fmtMin((Number(weekly) * 60) / n) + ' por dia de estudo.' : ''}</span>
          <button className="btn primary" type="submit">Salvar metas</button>
        </div>
      </form>
    </section>
  );
}
