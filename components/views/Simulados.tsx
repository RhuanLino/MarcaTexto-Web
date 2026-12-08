'use client';

/* Simulados: registro, desempenho por disciplina e evolução */

import { useState } from 'react';
import { Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import type { Simulado } from '@/lib/types';
import { useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Modal, SubjectDot } from '../ui';
import { HBars, Line } from '../charts';
import { NoPlan } from './NoPlan';

function stats(sm: Simulado) {
  const ans = sm.right + sm.wrong;
  return { ans, pct: U.pct(sm.right, sm.total || ans), net: sm.right - sm.wrong, blank: Math.max(0, (sm.total || 0) - ans) };
}
const accCls = (p: number) => 'acc ' + (p >= 80 ? 'ok' : p >= 60 ? 'warn' : 'bad');

export function Simulados() {
  useStore();
  const dialogs = useDialogs();
  const [editing, setEditing] = useState<{ sm: Simulado | null } | null>(null);

  if (!Store.loaded || !Store.me) return null;
  const plan = Store.plan();
  if (!plan) return <NoPlan />;

  const list = Store.d.simulados.filter((s) => s.planId === plan.id).sort((a, b) => b.date.localeCompare(a.date));
  const best = list.reduce((m, s) => Math.max(m, stats(s).pct), 0);
  const avg = list.length ? Math.round(U.sum(list, (s) => stats(s).pct) / list.length) : 0;
  const last = list[0];

  const pts = list.slice().reverse().map((s) => ({
    label: U.fmtDateShort(s.date), tipTitle: s.name, value: stats(s).pct, tip: s.right + ' certas de ' + (s.total || stats(s).ans),
  }));
  const agg: Record<string, { r: number; q: number }> = {};
  list.forEach((s) => (s.perSubject || []).forEach((p) => {
    const a = (agg[p.subjectId] = agg[p.subjectId] || { r: 0, q: 0 });
    a.r += Number(p.right) || 0;
    a.q += (Number(p.right) || 0) + (Number(p.wrong) || 0);
  }));
  const subRows = Object.keys(agg).filter((k) => agg[k].q).map((k) => {
    const sb = Store.subject(k);
    const v = U.pct(agg[k].r, agg[k].q);
    return { label: sb ? sb.name : 'Outra', value: v, display: v + '%', tip: agg[k].r + ' de ' + agg[k].q, color: sb ? sb.color : 'var(--ink-2)' };
  }).sort((a, b) => a.value - b.value);

  const del = async (id: string) => {
    if (await dialogs.confirm('Excluir este simulado?', { danger: true, ok: 'Excluir' })) Store.remove('simulados', id);
  };

  return (
    <>
      <div className="toolbar">
        <span className="muted">{U.plural(list.length, 'simulado', 'simulados')} em {plan.name}</span>
        <span className="spacer" />
        <button className="btn primary" onClick={() => setEditing({ sm: null })}><Icon name="plus" />Registrar simulado</button>
      </div>

      {!list.length ? (
        <section className="panel empty">
          <h3>Nenhum simulado registrado</h3>
          <p>Registre os simulados que você faz para acompanhar a evolução e ver em quais disciplinas está perdendo pontos.</p>
          <button className="btn primary" onClick={() => setEditing({ sm: null })}>Registrar simulado</button>
        </section>
      ) : <>
        <section className="stat-strip" style={{ marginBottom: 16 }}>
          <div className="stat"><span className="label">Último</span><span className="value">{stats(last).pct}%</span><span className="sub">{last.name}</span></div>
          <div className="stat"><span className="label">Melhor</span><span className="value">{best}%</span></div>
          <div className="stat"><span className="label">Média</span><span className="value">{avg}%</span></div>
          <div className="stat"><span className="label">Questões feitas</span><span className="value">{U.fmtNum(U.sum(list, (s) => s.right + s.wrong))}</span></div>
        </section>

        <div className="grid dash">
          <section className="panel span-7">
            <div className="panel-head"><h2>Evolução</h2></div>
            <Line points={pts} max={100} fmt={(v) => Math.round(v) + '%'} color="var(--series-1)" label="Percentual de acertos por simulado" />
          </section>
          <section className="panel span-5">
            <div className="panel-head"><h2>Acertos por disciplina (todos)</h2></div>
            {subRows.length ? <>
              <HBars rows={subRows} />
              <p className="muted small" style={{ marginBottom: 0 }}>Ordenado do pior para o melhor desempenho.</p>
            </> : <p className="muted">Preencha o desempenho por disciplina ao registrar o simulado.</p>}
          </section>

          <section className="span-12">
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Data</th><th>Simulado</th><th className="r">Questões</th><th className="r">Certas</th><th className="r">Erradas</th>
                    <th className="r">Em branco</th><th className="r">Acertos</th><th className="r">Líquido</th><th className="r">Tempo</th><th />
                  </tr>
                </thead>
                <tbody>
                  {list.map((s) => {
                    const st = stats(s);
                    return (
                      <tr key={s.id}>
                        <td className="nowrap">{U.fmtDate(s.date)}</td>
                        <td><strong>{s.name}</strong>{s.banca && <><br /><span className="muted small">{s.banca}</span></>}</td>
                        <td className="r num">{s.total || st.ans}</td>
                        <td className="r num" style={{ color: 'var(--ok)' }}>{s.right}</td>
                        <td className="r num" style={{ color: 'var(--bad)' }}>{s.wrong}</td>
                        <td className="r num">{st.blank}</td>
                        <td className="r"><span className={accCls(st.pct)}>{st.pct}%</span></td>
                        <td className="r num" title="Certas menos erradas, como na correção do CEBRASPE">{st.net}</td>
                        <td className="r num">{s.minutes ? U.fmtMin(s.minutes) : '–'}</td>
                        <td className="r nowrap">
                          <button className="btn sm ghost" aria-label="Editar" onClick={() => setEditing({ sm: s })}><Icon name="edit" /></button>
                          <button className="btn sm ghost" aria-label="Excluir" onClick={() => del(s.id)}><Icon name="trash" /></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </>}

      {editing && <SimuladoModal sm={editing.sm} onClose={() => setEditing(null)} />}
    </>
  );
}

const numStr = (n: number | undefined) => (n ? String(n) : '');

function SimuladoModal({ sm, onClose }: { sm: Simulado | null; onClose: () => void }) {
  const plan = Store.plan()!;
  const subs = Store.subjects();
  const ps = (id: string) => sm?.perSubject?.find((p) => p.subjectId === id);
  const [f, setF] = useState(() => ({
    name: sm?.name || '', date: sm?.date || U.today(), banca: sm ? sm.banca : plan.banca || '',
    minutes: numStr(sm?.minutes), total: numStr(sm?.total), right: numStr(sm?.right), wrong: numStr(sm?.wrong),
    notes: sm?.notes || '', asSession: true,
  }));
  const [per, setPer] = useState<Record<string, { r: string; w: string }>>(() =>
    Object.fromEntries(subs.map((s) => [s.id, { r: numStr(ps(s.id)?.right), w: numStr(ps(s.id)?.wrong) }])));
  const set = (patch: Partial<typeof f>) => setF((o) => ({ ...o, ...patch }));

  /* mexer numa disciplina recalcula os totais de certas e erradas */
  const setSub = (id: string, k: 'r' | 'w', v: string) => {
    const next = { ...per, [id]: { ...per[id], [k]: v } };
    setPer(next);
    const tot = (key: 'r' | 'w') => U.sum(Object.values(next), (x) => Number(x[key]) || 0);
    set(k === 'r' ? { right: numStr(tot('r')) } : { wrong: numStr(tot('w')) });
  };

  const r = Number(f.right) || 0, w = Number(f.wrong) || 0, t = Number(f.total) || r + w;

  const save = () => {
    if (!f.name.trim()) { toast('Dê um nome ao simulado.', 'bad'); return false; }
    const perSubject = subs.map((s) => ({ subjectId: s.id, right: Number(per[s.id]?.r) || 0, wrong: Number(per[s.id]?.w) || 0 })).filter((p) => p.right + p.wrong);
    const data = {
      planId: plan.id, name: f.name.trim(), date: f.date || U.today(), banca: f.banca, minutes: Number(f.minutes) || 0,
      total: Number(f.total) || 0, right: r, wrong: w, notes: f.notes, perSubject,
    };
    if (data.total && data.right + data.wrong > data.total) { toast('Certas e erradas somam mais que o total de questões.', 'bad'); return false; }
    Store.upsert('simulados', sm ? { id: sm.id, ...data } : data);
    if (!sm && f.asSession && data.minutes) {
      const subId = perSubject[0]?.subjectId || subs[0]?.id;
      if (subId) Store.addSession({ date: data.date, subjectId: subId, type: 'simulado', minutes: data.minutes, right: 0, wrong: 0, notes: 'Simulado: ' + data.name, createReviews: false });
    }
    toast('Simulado salvo.', 'ok');
  };

  return (
    <Modal title={sm ? 'Editar simulado' : 'Registrar simulado'} size="wide" onClose={onClose}
      actions={[{ label: 'Cancelar' }, { label: 'Salvar', cls: 'primary', onClick: save }]}>
      <form className="stack" onSubmit={(e) => e.preventDefault()}>
        <div className="form-grid three">
          <label className="field" style={{ gridColumn: 'span 2' }}><span>Nome</span>
            <input className="input" value={f.name} placeholder="Ex.: Simulado 3 - Estratégia" onChange={(e) => set({ name: e.target.value })} />
          </label>
          <label className="field"><span>Data</span><input className="input" type="date" value={f.date} onChange={(e) => set({ date: e.target.value })} /></label>
          <label className="field"><span>Banca</span><input className="input" value={f.banca} onChange={(e) => set({ banca: e.target.value })} /></label>
          <label className="field"><span>Tempo de prova (min)</span><input className="input num" type="number" min="0" value={f.minutes} onChange={(e) => set({ minutes: e.target.value })} /></label>
          <label className="field"><span>Total de questões</span><input className="input num" type="number" min="0" value={f.total} onChange={(e) => set({ total: e.target.value })} /></label>
        </div>

        <div className="field"><span>Desempenho por disciplina</span><small>Preencha o que tiver. Os totais abaixo somam automaticamente.</small></div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Disciplina</th><th className="c">Certas</th><th className="c">Erradas</th></tr></thead>
            <tbody>
              {subs.map((s) => (
                <tr key={s.id}>
                  <td><SubjectDot s={s} /> {s.name}</td>
                  <td className="c"><input className="input num" style={{ width: 90 }} type="number" min="0" aria-label={'Certas em ' + s.name} value={per[s.id]?.r || ''} onChange={(e) => setSub(s.id, 'r', e.target.value)} /></td>
                  <td className="c"><input className="input num" style={{ width: 90 }} type="number" min="0" aria-label={'Erradas em ' + s.name} value={per[s.id]?.w || ''} onChange={(e) => setSub(s.id, 'w', e.target.value)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="form-grid three">
          <label className="field"><span>Certas (total)</span><input className="input num" type="number" min="0" value={f.right} onChange={(e) => set({ right: e.target.value })} /></label>
          <label className="field"><span>Erradas (total)</span><input className="input num" type="number" min="0" value={f.wrong} onChange={(e) => set({ wrong: e.target.value })} /></label>
          <div className="field"><span>Resultado</span>
            <div className="stat">
              <span className="value" style={{ fontSize: 22 }}>{t ? U.pct(r, t) + '%' : '–'}</span>
              {t > 0 && <span className="sub">Líquido (certas − erradas): {r - w}</span>}
            </div>
          </div>
        </div>

        <label className="field"><span>Anotações</span>
          <textarea className="input" rows={2} value={f.notes} placeholder="Onde perdeu tempo, assuntos para revisar" onChange={(e) => set({ notes: e.target.value })} />
        </label>
        {!sm && (
          <label className="check"><input type="checkbox" checked={f.asSession} onChange={(e) => set({ asSession: e.target.checked })} /> Contar o tempo de prova como estudo do tipo Simulado</label>
        )}
      </form>
    </Modal>
  );
}
