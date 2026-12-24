'use client';

/* Revisões programadas (espaçadas) */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import type { Review } from '@/lib/types';
import { SubjectSelect, TopicSelect, useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Modal, ReviewParts, SubjectDot, nextReviewMsg, subjectName, topicName } from '../ui';
import { NoPlan } from './NoPlan';

type Tab = 'pendentes' | 'proximas' | 'feitas';
const memo = { tab: 'pendentes' as Tab }; // aba lembrada ao trocar de tela

const cap = (s: string) => s.replace(/^./, (c) => c.toUpperCase());

export function Revisoes() {
  useStore();
  const dialogs = useDialogs();
  const [tab, setTab] = useState<Tab>(memo.tab);
  const [adding, setAdding] = useState(false);
  useEffect(() => { memo.tab = tab; }, [tab]);

  if (!Store.loaded || !Store.me) return null;
  if (!Store.plan()) return <NoPlan />;

  const today = U.today();
  const s = Store.settings;
  const all = Store.reviews();
  const late = all.filter((r) => !r.done && r.dueDate < today);
  const tod = all.filter((r) => !r.done && r.dueDate === today);
  const next = all.filter((r) => !r.done && r.dueDate > today).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const done = all.filter((r) => r.done).sort((a, b) => (b.doneAt || 0) - (a.doneAt || 0));
  const onTime = done.filter((r) => r.doneAt && U.toISO(new Date(r.doneAt)) <= r.dueDate).length;
  const lists: Record<Tab, Review[]> = { pendentes: [...late, ...tod], proximas: next, feitas: done.slice(0, 200) };
  const list = lists[tab];
  const groups = U.groupBy(list, (r) => (tab === 'feitas' ? U.toISO(new Date(r.doneAt!)) : r.dueDate));

  const action = (fn: () => void, msg?: string) => () => { fn(); if (msg) toast(msg, 'ok'); };

  return (
    <>
      <section className="stat-strip" style={{ marginBottom: 16 }}>
        <div className="stat"><span className="label">Atrasadas</span><span className="value" style={{ color: late.length ? 'var(--bad)' : 'inherit' }}>{late.length}</span></div>
        <div className="stat"><span className="label">Para hoje</span><span className="value">{tod.length}</span></div>
        <div className="stat"><span className="label">Próximos 7 dias</span><span className="value">{next.filter((r) => r.dueDate <= U.addDays(today, 7)).length}</span></div>
        <div className="stat"><span className="label">Concluídas</span><span className="value">{done.length}</span><span className="sub">{U.pct(onTime, done.length || 1)}% no prazo</span></div>
      </section>

      <div className="toolbar">
        <div className="seg">
          {([['pendentes', 'Atrasadas e de hoje'], ['proximas', 'Próximas'], ['feitas', 'Concluídas']] as const).map(([v, l]) => (
            <button key={v} className={tab === v ? 'on' : ''} onClick={() => setTab(v)}>{l} ({v === 'feitas' ? done.length : lists[v].length})</button>
          ))}
        </div>
        <span className="spacer" />
        <span className="muted small">
          Intervalos: {s.reviewIntervals.join(', ')} dias{s.autoReviews ? '' : ' (automáticas desligadas)'}. <Link href="/config/estudo">Alterar</Link>
        </span>
        <button className="btn primary" onClick={() => setAdding(true)}><Icon name="plus" />Revisão manual</button>
      </div>

      <section className="panel">
        {!list.length ? (
          <div className="empty">
            <h3>{tab === 'pendentes' ? 'Tudo revisado por hoje' : tab === 'proximas' ? 'Nenhuma revisão agendada' : 'Nenhuma revisão concluída ainda'}</h3>
            <p>Ao registrar uma sessão de teoria, videoaula, leitura, resumo ou lei seca, o app agenda revisões para {s.reviewIntervals.join(', ')} dias depois.</p>
          </div>
        ) : Object.keys(groups).map((k) => {
          const rel = U.relDay(k);
          return (
            <div key={k}>
              <h3 className="small" style={{ margin: '14px 0 2px', color: tab === 'pendentes' && k < today ? 'var(--bad)' : 'var(--ink-2)' }}>
                {(tab === 'feitas' ? 'Feitas ' : '') + (tab === 'feitas' ? rel : cap(rel)) + (rel.includes('/') ? '' : ', ' + U.fmtDate(k))}
              </h3>
              <ul className="list rev-list">
                {groups[k].map((r) => {
                  const sess = r.sessionId ? Store.d.sessions.find((x) => x.id === r.sessionId) : null;
                  return (
                    <li key={r.id}>
                      <SubjectDot s={Store.subject(r.subjectId)} />
                      <div className="grow">
                        <div className="title">{topicName(r.subjectId, r.topicId) || subjectName(r.subjectId)}</div>
                        <div className="meta">
                          {subjectName(r.subjectId)}
                          {r.step ? ', ' + r.step + 'ª revisão (' + r.interval + 'd)' : ', revisão manual'}
                          {sess ? ', estudado em ' + U.fmtDateShort(sess.date) : ''}
                          {r.note ? ', ' + r.note : ''}
                        </div>
                        <ReviewParts parts={r.parts} />
                      </div>
                      <button className="btn sm ghost" onClick={() => dialogs.openFlashcard({ subjectId: r.subjectId, topicId: r.topicId })}><Icon name="cards" />Criar flashcard</button>
                      {r.done ? (
                        <button className="btn sm ghost" onClick={action(() => Store.undoReview(r.id))}>Desfazer</button>
                      ) : <>
                        <button className="btn sm mark" onClick={() => dialogs.openStart({ subjectId: r.subjectId, topicId: r.topicId, type: 'revisao', reviewId: r.id })}><Icon name="play" />Revisar</button>
                        <button className="btn sm" onClick={() => dialogs.openSession({ subjectId: r.subjectId, topicId: r.topicId, type: 'revisao', minutes: 30, reviewId: r.id })}>Registrar</button>
                        <button className="btn sm ghost" title="Marcar como feita sem registrar tempo" onClick={() => toast(nextReviewMsg(Store.completeReview(r.id)), 'ok')}><Icon name="check" /><span className="sr-only">Feita</span></button>
                        <button className="btn sm ghost" title="Adiar 1 dia" onClick={action(() => Store.postponeReview(r.id, 1))}>+1d</button>
                      </>}
                      <button className="btn sm ghost" aria-label="Excluir" onClick={action(() => Store.deleteReview(r.id))}><Icon name="trash" /></button>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </section>

      {adding && <AddModal onClose={() => setAdding(false)} />}
    </>
  );
}

/* ---------- revisão manual ---------- */
function AddModal({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState({ subjectId: Store.subjects()[0]?.id || '', topicId: '', dueDate: U.addDays(U.today(), 1), note: '' });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  return (
    <Modal
      title="Agendar revisão"
      onClose={onClose}
      actions={[{ label: 'Cancelar' }, {
        label: 'Agendar', cls: 'primary', onClick: () => {
          if (!f.subjectId) { toast('Cadastre uma disciplina primeiro.', 'bad'); return false; }
          Store.addReview({ subjectId: f.subjectId, topicId: f.topicId, dueDate: f.dueDate || U.today(), note: f.note.trim() });
          toast('Revisão agendada.', 'ok');
        },
      }]}
    >
      <div className="form-grid">
        <label className="field"><span>Disciplina</span><SubjectSelect value={f.subjectId} emptyLabel="Escolha a disciplina" onChange={(subjectId) => set({ subjectId, topicId: '' })} /></label>
        <label className="field"><span>Tópico</span><TopicSelect subjectId={f.subjectId} value={f.topicId} onChange={(topicId) => set({ topicId })} /></label>
        <label className="field"><span>Data</span><input className="input" type="date" value={f.dueDate} onChange={(e) => set({ dueDate: e.target.value })} /></label>
        <label className="field"><span>Observação</span><input className="input" value={f.note} placeholder="Opcional" onChange={(e) => set({ note: e.target.value })} /></label>
      </div>
    </Modal>
  );
}
