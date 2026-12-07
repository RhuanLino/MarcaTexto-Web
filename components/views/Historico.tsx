'use client';

/* Histórico de sessões com filtros, edição e exportação CSV */

import { useEffect, useState } from 'react';
import { STUDY_TYPES, Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import * as U from '@/lib/utils';
import type { Session } from '@/lib/types';
import { SubjectSelect, useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { SubjectDot, subjectName, topicName } from '../ui';
import { NoPlan } from './NoPlan';

interface Filter { from: string; to: string; subjectId: string; type: string }
/* filtros lembrados ao trocar de tela, como no original */
const memo: { f: Filter | null } = { f: null };
const PAGE = 60;

const typeLabel = (id: string) => STUDY_TYPES.find((x) => x.id === id)?.label || id;
const accCls = (p: number) => (p >= 80 ? 'ok' : p >= 60 ? 'warn' : 'bad');
const hasPages = (s: Session) => s.pageFrom !== '' && s.pageTo !== '' && s.pageFrom != null && s.pageTo != null;

export function Historico() {
  useStore();
  const dialogs = useDialogs();
  // null = padrão (últimos 30 dias), calculado só no navegador: a data de hoje não pode entrar na pré-renderização
  const [fState, setF] = useState<Filter | null>(memo.f);
  const [limit, setLimit] = useState(PAGE);
  useEffect(() => { if (fState) memo.f = fState; }, [fState]);

  if (!Store.loaded || !Store.me) return null;
  const plan = Store.plan();
  if (!plan) return <NoPlan />;

  const f: Filter = fState || { from: U.addDays(U.today(), -29), to: U.today(), subjectId: '', type: '' };
  const set = (patch: Partial<Filter>) => { setF({ ...f, ...patch }); setLimit(PAGE); };
  const list = Store.sessions({ planId: plan.id, from: f.from, to: f.to, subjectId: f.subjectId, type: f.type })
    .sort((a, b) => (b.date + (b.startTime || '')).localeCompare(a.date + (a.startTime || '')) || (b.createdAt || 0) - (a.createdAt || 0));
  const t = Store.totals(list);
  const pages = U.sum(list, (s) => (hasPages(s) ? Math.max(0, Number(s.pageTo) - Number(s.pageFrom)) : 0));

  const exportCsv = () => {
    const head = ['data', 'inicio', 'disciplina', 'topico', 'tipo', 'minutos', 'certas', 'erradas', 'pagina_inicial', 'pagina_final', 'anotacoes'];
    const q = (v: unknown) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const rows = list.map((s) => [s.date, s.startTime, subjectName(s.subjectId), topicName(s.subjectId, s.topicId), typeLabel(s.type), s.minutes, s.right, s.wrong, s.pageFrom, s.pageTo, s.notes].map(q).join(';'));
    // BOM no início para o Excel reconhecer os acentos
    U.download('historico-estudos-' + f.from + '-a-' + f.to + '.csv', '﻿' + head.join(';') + '\n' + rows.join('\n'), 'text/csv;charset=utf-8');
  };
  const del = async (id: string) => {
    if (await dialogs.confirm('Excluir esta sessão de estudo? As revisões pendentes geradas por ela também serão apagadas.', { danger: true, ok: 'Excluir' })) Store.deleteSession(id);
  };

  return (
    <>
      <form className="toolbar" onSubmit={(e) => e.preventDefault()}>
        <label className="field"><span>De</span><input className="input" type="date" value={f.from} onChange={(e) => set({ from: e.target.value })} /></label>
        <label className="field"><span>Até</span><input className="input" type="date" value={f.to} onChange={(e) => set({ to: e.target.value })} /></label>
        <label className="field"><span>Disciplina</span><SubjectSelect value={f.subjectId} emptyLabel="Todas" onChange={(subjectId) => set({ subjectId })} /></label>
        <label className="field"><span>Tipo</span>
          <select className="input" value={f.type} onChange={(e) => set({ type: e.target.value })}>
            <option value="">Todos</option>
            {STUDY_TYPES.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          </select>
        </label>
        <span className="spacer" />
        <button className="btn" type="button" onClick={exportCsv}><Icon name="download" />Exportar CSV</button>
        <button className="btn primary" type="button" onClick={() => dialogs.openSession()}><Icon name="plus" />Registrar</button>
      </form>

      <section className="stat-strip" style={{ marginBottom: 16 }}>
        <div className="stat"><span className="label">Tempo</span><span className="value">{U.fmtMin(t.minutes)}</span><span className="sub">{U.plural(t.sessions, 'sessão', 'sessões')} em {U.plural(t.days, 'dia', 'dias')}</span></div>
        <div className="stat"><span className="label">Média por dia estudado</span><span className="value">{U.fmtMin(t.days ? t.minutes / t.days : 0)}</span></div>
        <div className="stat"><span className="label">Questões</span><span className="value">{U.fmtNum(t.questions)}</span><span className="sub">{t.accuracy === null ? 'Sem questões' : t.accuracy + '% de acertos'}</span></div>
        <div className="stat"><span className="label">Páginas lidas</span><span className="value">{U.fmtNum(pages)}</span></div>
      </section>

      {!list.length ? (
        <section className="panel empty"><h3>Nenhuma sessão no período</h3><p>Mude os filtros ou registre um estudo.</p></section>
      ) : <>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Data</th><th>Disciplina</th><th>Tópico</th><th>Tipo</th><th className="r">Tempo</th><th className="r">Questões</th><th className="r">Páginas</th><th>Anotações</th><th /></tr></thead>
            <tbody>
              {list.slice(0, limit).map((s) => {
                const q = s.right + s.wrong;
                const p = U.pct(s.right, q);
                return (
                  <tr key={s.id}>
                    <td className="nowrap">{U.fmtDate(s.date)}{s.startTime && <><br /><span className="muted small">{s.startTime}</span></>}</td>
                    <td><div className="row" style={{ gap: 7, flexWrap: 'nowrap' }}><SubjectDot s={Store.subject(s.subjectId)} />{subjectName(s.subjectId)}</div></td>
                    <td className="small" style={{ maxWidth: 240 }}>{topicName(s.subjectId, s.topicId)}</td>
                    <td className="nowrap">{typeLabel(s.type)}{s.source === 'timer' && <> <span className="chip">cronômetro</span></>}</td>
                    <td className="r num">{U.fmtMin(s.minutes)}</td>
                    <td className="r num nowrap">{q ? <>{s.right}/{q} <span className={'acc ' + accCls(p)}>{p}%</span></> : <span className="muted">–</span>}</td>
                    <td className="r num">{hasPages(s) ? s.pageFrom + '–' + s.pageTo : <span className="muted">–</span>}</td>
                    <td className="small" style={{ maxWidth: 220 }}>{s.notes}</td>
                    <td className="r nowrap">
                      <button className="btn sm ghost" aria-label="Editar" onClick={() => dialogs.openSession({ session: s })}><Icon name="edit" /></button>
                      <button className="btn sm ghost" aria-label="Excluir" onClick={() => del(s.id)}><Icon name="trash" /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {list.length > limit && (
          <div className="row" style={{ justifyContent: 'center', marginTop: 12 }}>
            <button className="btn" onClick={() => setLimit(limit + 100)}>Mostrar mais ({list.length - limit} restantes)</button>
          </div>
        )}
      </>}
    </>
  );
}
