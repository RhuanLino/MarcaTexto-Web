'use client';

/* Plano de estudos: dados do concurso, ciclo de estudos, disciplinas e metas */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import type { CycleItem, Plan } from '@/lib/types';
import { useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Donut } from '../charts';
import { Modal, SubjectDot } from '../ui';
import { NoPlan, NoSubjects } from './NoPlan';

type Tab = 'ciclo' | 'disciplinas' | 'metas';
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
        {([['ciclo', 'Ciclo de estudos'], ['disciplinas', 'Disciplinas'], ['metas', 'Metas']] as const).map(([id, l]) => (
          <button key={id} role="tab" className={tab === id ? 'on' : ''} aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>
        ))}
      </div>
      {tab === 'ciclo' ? <Ciclo plan={plan} /> : tab === 'disciplinas' ? <Disciplinas plan={plan} /> : <Metas key={Store.me.id} />}
    </>
  );
}

/* ---------- ciclo ---------- */
type CycleModal = { kind: 'item'; item: CycleItem | null } | { kind: 'generate' } | null;

function Ciclo({ plan }: { plan: Plan }) {
  const dialogs = useDialogs();
  const [modal, setModal] = useState<CycleModal>(null);
  const subs = Store.subjects();
  if (!subs.length) return <NoSubjects />;

  const st = Store.cycleState(plan.id)!;
  const move = (id: string, dir: number) => Store.moveCycleItem(plan.id, id, dir);
  const remove = (id: string) => Store.removeCycleItem(plan.id, id);
  const restart = async () => {
    if (await dialogs.confirm('Zerar o progresso da volta atual? As sessões continuam no histórico.')) Store.restartCycle(plan.id);
  };

  const bySub: Record<string, number> = {};
  st.items.forEach((it) => { bySub[it.subjectId] = (bySub[it.subjectId] || 0) + it.minutes; });

  return (
    <div className="grid dash">
      <section className="panel span-7">
        <div className="panel-head">
          <h2>Etapas do ciclo</h2><span className="spacer" />
          <button className="btn sm" onClick={() => setModal({ kind: 'generate' })}><Icon name="spark" />Gerar automaticamente</button>
          <button className="btn sm primary" onClick={() => setModal({ kind: 'item', item: null })}><Icon name="plus" />Adicionar etapa</button>
        </div>
        <p className="muted small" style={{ marginTop: -6 }}>
          No ciclo você estuda as disciplinas em sequência, sem dia fixo. Cada sessão registrada abate o tempo da etapa da disciplina. Ao completar todas, começa uma nova volta.
        </p>
        {st.items.length ? (
          <div className="cycle-list">
            {st.items.map((it, i) => {
              const s = Store.subject(it.subjectId);
              const current = i === st.currentIndex;
              return (
                <div key={it.id} className={'cycle-item' + (current ? ' current' : '') + (it.complete ? ' done' : '')}>
                  <span className="n">{i + 1}</span>
                  <div>
                    <div className="row" style={{ gap: 8 }}>
                      <SubjectDot s={s} /><strong>{s ? s.name : 'Disciplina removida'}</strong>
                      {current && <span className="chip mark">Agora</span>}
                      {it.complete && <span className="chip ok">Feito</span>}
                    </div>
                    <div className="row small muted" style={{ marginTop: 6, gap: 8 }}>
                      <div className="bar thin" style={{ flex: 1, minWidth: 80 }}><i style={{ width: U.pct(it.done, it.minutes) + '%' }} /></div>
                      <span className="num">{U.fmtMin(it.done)} / {U.fmtMin(it.minutes)}</span>
                    </div>
                  </div>
                  <div className="row" style={{ gap: 4 }}>
                    {current && (
                      <button className="btn sm mark" onClick={() => dialogs.openStart({ subjectId: it.subjectId, minutes: it.minutes - it.done })}>
                        <Icon name="play" /><span className="sr-only">Estudar</span>
                      </button>
                    )}
                    <button className="btn sm ghost" aria-label="Subir" onClick={() => move(it.id, -1)}>▲</button>
                    <button className="btn sm ghost" aria-label="Descer" onClick={() => move(it.id, 1)}>▼</button>
                    <button className="btn sm ghost" aria-label="Editar" onClick={() => setModal({ kind: 'item', item: { id: it.id, subjectId: it.subjectId, minutes: it.minutes } })}><Icon name="edit" /></button>
                    <button className="btn sm ghost" aria-label="Remover" onClick={() => remove(it.id)}><Icon name="trash" /></button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty"><h3>Ciclo vazio</h3><p>Gere o ciclo automaticamente pelos pesos das disciplinas ou adicione as etapas uma a uma.</p></div>
        )}
      </section>
      <section className="panel span-5">
        <div className="panel-head">
          <h2>Volta {st.loops + 1}</h2><span className="spacer" />
          {st.items.length > 0 && <button className="btn sm" onClick={restart}>Reiniciar volta</button>}
        </div>
        <div className="stat">
          <span className="value">{U.pct(st.done, st.total)}%</span>
          <span className="sub">{U.fmtMin(st.done)} de {U.fmtMin(st.total)} nesta volta. {U.plural(st.loops, 'volta completa', 'voltas completas')} até agora.</span>
        </div>
        <div className="bar" style={{ margin: '12px 0 18px' }}><i style={{ width: U.pct(st.done, st.total) + '%' }} /></div>
        <Donut
          segments={subs.filter((s) => bySub[s.id]).map((s) => ({ label: s.name, value: bySub[s.id], color: s.color }))}
          fmt={(v) => U.fmtMin(v)} centerSub="por volta" label="Tempo de cada disciplina no ciclo"
        />
      </section>

      {modal?.kind === 'item' && <ItemModal plan={plan} item={modal.item} onClose={() => setModal(null)} />}
      {modal?.kind === 'generate' && <GenerateModal plan={plan} onClose={() => setModal(null)} />}
    </div>
  );
}

function ItemModal({ plan, item, onClose }: { plan: Plan; item: CycleItem | null; onClose: () => void }) {
  const [subjectId, setSubjectId] = useState(item?.subjectId || Store.subjects()[0]?.id || '');
  const [minutes, setMinutes] = useState(item?.minutes ?? 60);
  return (
    <Modal
      title={item ? 'Editar etapa' : 'Nova etapa do ciclo'}
      onClose={onClose}
      actions={[{ label: 'Cancelar' }, {
        label: 'Salvar', cls: 'primary', onClick: () => {
          if (!minutes || minutes < 5) { toast('A etapa precisa ter pelo menos 5 minutos.', 'bad'); return false; }
          if (!subjectId) { toast('Escolha a disciplina.', 'bad'); return false; }
          Store.upsertCycleItem(plan.id, { id: item?.id, subjectId, minutes });
        },
      }]}
    >
      <div className="form-grid">
        <label className="field"><span>Disciplina</span>
          <select className="input" value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
            {Store.subjects().map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label className="field"><span>Tempo da etapa (min)</span>
          <input className="input num" type="number" min={5} step={5} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
        </label>
      </div>
    </Modal>
  );
}

/* Gera o ciclo: tempo proporcional a peso × dificuldade, blocos limitados e intercalados */
function GenerateModal({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const subs = Store.subjects();
  const [hours, setHours] = useState(Math.max(4, Math.round(subs.length * 1.5)));
  const [maxBlock, setMaxBlock] = useState(90);
  const [rows, setRows] = useState(() => Object.fromEntries(subs.map((s) => [s.id, { w: s.weight, k: 2, on: true }])));
  const setRow = (id: string, patch: Partial<{ w: number; k: number; on: boolean }>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));

  const generate = () => {
    const total = (Number(hours) || 6) * 60;
    const mb = Math.max(20, Number(maxBlock) || 90);
    const chosen = subs.filter((s) => rows[s.id].on).map((s) => ({ s, score: (Number(rows[s.id].w) || 0) * rows[s.id].k }));
    const sum = U.sum(chosen, (c) => c.score);
    if (!chosen.length || !sum) { toast('Inclua ao menos uma disciplina com peso maior que zero.', 'bad'); return false; }
    const queues = chosen.map((c) => {
      const mins = Math.max(30, Math.round((total * c.score) / sum / 15) * 15);
      const n = Math.ceil(mins / mb);
      const each = Math.round(mins / n / 5) * 5;
      return Array.from({ length: n }, () => ({ id: U.uid(), subjectId: c.s.id, minutes: each }));
    });
    const out: CycleItem[] = [];
    let added = true;
    while (added) { added = false; queues.forEach((q) => { const x = q.shift(); if (x) { out.push(x); added = true; } }); }
    // o peso informado aqui passa a ser o peso da disciplina
    chosen.forEach((c) => { const w = Number(rows[c.s.id].w); if (w && w !== c.s.weight) Store.updateSubject(c.s.id, { weight: w }); });
    Store.setCycleItems(plan.id, out);
    toast('Ciclo gerado com ' + out.length + ' etapas.', 'ok');
  };

  return (
    <Modal title="Gerar ciclo automaticamente" size="wide" onClose={onClose} actions={[{ label: 'Cancelar' }, { label: 'Gerar ciclo', cls: 'primary', onClick: generate }]}>
      <p className="muted" style={{ marginTop: 0 }}>O tempo de cada disciplina é proporcional ao peso na prova e à sua dificuldade nela. Quanto mais difícil, mais tempo.</p>
      <div className="form-grid" style={{ marginBottom: 14 }}>
        <label className="field"><span>Horas por volta do ciclo</span>
          <input className="input num" type="number" min={1} step={0.5} value={hours} onChange={(e) => setHours(Number(e.target.value))} />
          <small>Uma volta passa por todas as disciplinas.</small>
        </label>
        <label className="field"><span>Bloco máximo (min)</span>
          <input className="input num" type="number" min={20} step={5} value={maxBlock} onChange={(e) => setMaxBlock(Number(e.target.value))} />
          <small>Disciplinas com mais tempo viram vários blocos intercalados.</small>
        </label>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Disciplina</th><th className="c">Peso</th><th className="c">Sua dificuldade</th><th className="c">Incluir</th></tr></thead>
          <tbody>
            {subs.map((s) => (
              <tr key={s.id}>
                <td><SubjectDot s={s} /> {s.name}</td>
                <td className="c"><input className="input num" style={{ width: 80 }} type="number" min={0} step={0.5} value={rows[s.id].w} onChange={(e) => setRow(s.id, { w: Number(e.target.value) })} /></td>
                <td className="c">
                  <select className="input" style={{ width: 'auto' }} value={rows[s.id].k} onChange={(e) => setRow(s.id, { k: Number(e.target.value) })}>
                    <option value={1}>Fácil</option><option value={2}>Média</option><option value={3}>Difícil</option>
                  </select>
                </td>
                <td className="c"><input type="checkbox" checked={rows[s.id].on} style={{ width: 18, height: 18 }} onChange={(e) => setRow(s.id, { on: e.target.checked })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {plan.cycle.items.length > 0 && <p className="small" style={{ color: 'var(--warn)' }}>O ciclo atual será substituído.</p>}
    </Modal>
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
          <thead><tr><th>Disciplina</th><th className="c">Peso</th><th className="c">Tópicos</th><th>Edital</th><th className="r">Tempo</th><th className="r">Questões</th><th className="r">Acertos</th><th /></tr></thead>
          <tbody>
            {subs.map((s) => {
              const t = Store.totals(Store.sessions({ subjectId: s.id }));
              const p = Store.subjectProgress(s);
              return (
                <tr key={s.id}>
                  <td><div className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><SubjectDot s={s} /><strong>{s.name}</strong></div></td>
                  <td className="c num">{s.weight}</td>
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
