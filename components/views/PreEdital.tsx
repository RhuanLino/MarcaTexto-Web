'use client';

/* Aba "Pré-edital" do plano: informa quantos itens cada disciplina vale na
   prova e mostra em que ordem estudar pelo custo-benefício. */

import Link from 'next/link';
import { Store } from '@/lib/store';
import { rankPriority, type Faixa } from '@/lib/prioridade';
import * as U from '@/lib/utils';
import { SubjectDot } from '../ui';
import { NoSubjects } from './NoPlan';

const FAIXA: Record<Faixa, { label: string; cls: string }> = {
  alta: { label: 'Prioridade alta', cls: 'ok' },
  media: { label: 'Prioridade média', cls: 'warn' },
  baixa: { label: 'Prioridade baixa', cls: 'bad' },
};

const decimal = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

export function PreEdital() {
  const subs = Store.subjects();
  if (!subs.length) return <NoSubjects />;

  const { ranked, missing } = rankPriority(subs.map((s) => ({ id: s.id, items: s.items, topics: s.topics.length })));
  const setItems = (id: string, value: string) => {
    const items = Math.max(0, Math.round(Number(value) || 0));
    if (items !== (Store.subject(id)!.items || 0)) Store.updateSubject(id, { items });
  };

  return (
    <div className="grid dash">
      <section className="panel span-7">
        <div className="panel-head"><h2>O que estudar primeiro</h2></div>
        <p className="muted small" style={{ marginTop: -6 }}>
          Quanto menos tópicos por item da prova, melhor o custo-benefício. A faixa compara cada disciplina com a média do plano.
        </p>
        {ranked.length ? (
          <ol className="stack" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {ranked.map((r, i) => {
              const s = Store.subject(r.id)!;
              const p = Store.subjectProgress(s);
              return (
                <li key={r.id} className="prio-item">
                  <span className="n">{i + 1}º</span>
                  <div className="stack" style={{ gap: 6, minWidth: 0 }}>
                    <div className="row" style={{ gap: 8 }}>
                      <SubjectDot s={s} /><strong>{s.name}</strong>
                      <span className={'chip ' + FAIXA[r.faixa].cls}>{FAIXA[r.faixa].label}</span>
                    </div>
                    <div className="small">
                      <strong>{decimal(r.topicsPerItem)}</strong> {r.topicsPerItem === 1 ? 'tópico' : 'tópicos'} por item
                      <span className="muted"> ({U.plural(r.topics, 'tópico', 'tópicos')}, {U.plural(r.items, 'item', 'itens')})</span>
                    </div>
                    <div className="row small" style={{ gap: 8, flexWrap: 'nowrap' }}>
                      <div className="bar thin" style={{ flex: 1 }}><i style={{ width: p.pct + '%' }} /></div>
                      <span className="num muted nowrap">{p.pct}% estudado</span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="empty">
            <h3>Informe os itens da prova</h3>
            <p>Preencha quantos itens cada disciplina vale. A ordem de estudo aparece aqui.</p>
          </div>
        )}
        {ranked.length > 0 && missing.length > 0 && (
          <p className="small muted" style={{ marginBottom: 0 }}>
            Fora da ordem por falta de itens ou de tópicos: {missing.map((id) => Store.subject(id)!.name).join(', ')}.
          </p>
        )}
      </section>

      <section className="panel span-5">
        <div className="panel-head"><h2>Itens na prova</h2></div>
        <p className="muted small" style={{ marginTop: -6 }}>
          Sem edital publicado, use a distribuição da última prova. Os tópicos vêm do <Link href="/edital">edital verticalizado</Link>.
        </p>
        <div className="stack">
          {subs.map((s) => (
            <label key={s.id} className="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
              <SubjectDot s={s} />
              <span style={{ flex: 1, minWidth: 0 }}>{s.name} <span className="muted small nowrap">({U.plural(s.topics.length, 'tópico', 'tópicos')})</span></span>
              <input className="input num" style={{ width: 80 }} type="number" inputMode="numeric" min={0} step={1}
                aria-label={'Itens na prova de ' + s.name} defaultValue={s.items || ''} key={s.items || 0}
                onBlur={(e) => setItems(s.id, e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
            </label>
          ))}
        </div>
      </section>
    </div>
  );
}
