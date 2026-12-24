'use client';

/* Estudar agora: o próximo bloco do ciclo, com o tópico do ponteiro,
   timer opcional e conclusão do bloco. Sem datas: a fila retoma de onde parou. */

import { useState } from 'react';
import Link from 'next/link';
import { Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import * as C from '@/lib/cycle';
import type { Plan, Review, Subject } from '@/lib/types';
import { useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Modal, ReviewParts, SubjectDot, nextReviewMsg, subjectName, topicName } from '../ui';
import { RoteiroModal } from '../Roteiro';
import { pendingSteps } from '@/lib/roteiro';
import { CycleSummaryModal, GenerateCycleModal, blockTitle } from '../CycleDialogs';
import { NoPlan, NoSubjects } from './NoPlan';

type Open = { kind: 'complete' } | { kind: 'summary'; loop: number } | { kind: 'generate'; reassess?: boolean } | null;

export function Estudar() {
  useStore();
  const [open, setOpen] = useState<Open>(null);
  if (!Store.loaded || !Store.me) return null;
  const plan = Store.plan();
  if (!plan) return <NoPlan />;
  if (!Store.subjects().length) return <NoSubjects />;
  const st = Store.cycleState(plan.id)!;

  const modals = <>
    {open?.kind === 'generate' && <GenerateCycleModal plan={plan} reassess={open.reassess} onClose={() => setOpen(null)} />}
    {open?.kind === 'summary' && <CycleSummaryModal plan={plan} loop={open.loop} onClose={() => setOpen(null)} onReassess={() => setOpen({ kind: 'generate', reassess: true })} />}
  </>;

  if (!st.items.length) {
    return (
      <div className="panel empty">
        <h3>Monte seu ciclo de estudos</h3>
        <p>Dê a cada disciplina um peso na prova e uma dificuldade. O app monta uma fila de blocos intercalados: sempre que for estudar, você faz o próximo da fila.</p>
        <button className="btn primary" onClick={() => setOpen({ kind: 'generate' })}><Icon name="spark" />Gerar ciclo</button>
        {modals}
      </div>
    );
  }

  const block = st.items[st.currentIndex];
  const cur = C.countsFromItems(plan.cycle.items);
  const rhythm = C.cycleRhythm(cur.counts, cur.review, Store.cycleConfig(plan.id).blockMinutes, Store.settings.weeklyGoalMin);
  const dte = Store.daysToExam(plan.id);
  const loopsLeft = rhythm && dte !== null && dte > 0 ? Math.floor(dte / rhythm.daysPerLoop) : null;
  const onClosed = (res: ReturnType<typeof Store.completeCycleBlock>) => {
    if (res?.loopFinished && res.completedLoop !== null) setOpen({ kind: 'summary', loop: res.completedLoop });
    else setOpen(null);
  };

  return (
    <div className="stack">
      <div className="toolbar">
        <div>
          <h2 className="section-title" style={{ margin: 0 }}>Estudar agora</h2>
          <div className="muted small">
            Ciclo {st.loops + 1}, bloco {st.currentIndex + 1} de {st.blocks}. {U.plural(st.loops, 'ciclo completo', 'ciclos completos')} até agora.
            {loopsLeft !== null && <> Cabem ≈ {U.plural(loopsLeft, 'volta', 'voltas')} até a prova no seu ritmo.</>}
          </div>
        </div>
        <span className="spacer" />
        <Link className="btn" href="/plano">Ver sequência</Link>
      </div>
      <div className="bar"><i style={{ width: U.pct(st.blocksDone, st.blocks) + '%' }} /></div>

      <div className="grid dash">
        <section className="panel span-8">
          {block.kind === 'review'
            ? <ReviewBlock plan={plan} minutes={block.minutes} onComplete={() => setOpen({ kind: 'complete' })} />
            : <SubjectBlock plan={plan} subjectId={block.subjectId} minutes={block.minutes} onComplete={() => setOpen({ kind: 'complete' })} />}
          <SkipButton plan={plan} onSkipped={onClosed} />
        </section>
        <section className="panel span-4">
          <div className="panel-head"><h2>Próximos blocos</h2></div>
          <ul className="list">
            {Array.from({ length: Math.min(6, st.blocks - 1) }, (_, k) => {
              const i = (st.currentIndex + 1 + k) % st.blocks;
              const it = st.items[i];
              const wraps = st.currentIndex + 1 + k >= st.blocks;
              return (
                <li key={it.id + k}>
                  <span className="num muted" style={{ width: 24 }}>{i + 1}</span>
                  <SubjectDot s={Store.subject(it.subjectId)} />
                  <div className="grow"><div className="title">{blockTitle(it)}</div>{wraps && <div className="meta">próximo ciclo</div>}</div>
                </li>
              );
            })}
          </ul>
        </section>
        <section className="panel span-12">
          <div className="panel-head"><h2>Progresso por disciplina</h2><span className="spacer" /><Link className="btn ghost sm" href="/edital">Edital</Link></div>
          <div className="grid cols-3">
            {Store.subjects(plan.id).map((s) => {
              const p = Store.subjectProgress(s);
              const ptr = C.topicPointer(s);
              return (
                <div key={s.id}>
                  <div className="row between small"><span><SubjectDot s={s} /> {s.name}</span><span className="num">{p.done}/{p.total}</span></div>
                  <div className="bar thin" style={{ margin: '6px 0' }}><i style={{ width: p.pct + '%' }} /></div>
                  <div className="muted small">{ptr ? 'Próximo: ' + topicName(s.id, ptr.id) : p.total ? 'Tópicos concluídos: revisão e questões' : 'Sem tópicos cadastrados'}</div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {open?.kind === 'complete' && <CompleteModal plan={plan} onClose={() => setOpen(null)} onDone={onClosed} />}
      {modals}
    </div>
  );
}

/* ---------- bloco de disciplina ---------- */
function SubjectBlock({ plan, subjectId, minutes, onComplete }: { plan: Plan; subjectId: string; minutes: number; onComplete: () => void }) {
  const dialogs = useDialogs();
  const s = Store.subject(subjectId);
  const ptr = C.topicPointer(s);
  const p = s ? Store.subjectProgress(s) : { done: 0, total: 0, pct: 0 };
  const [roteiro, setRoteiro] = useState('');
  const steps = ptr?.steps || [];
  const [step, ...later] = pendingSteps(ptr);
  return (
    <>
      <div className="panel-head"><span className="chip mark">Agora</span><span className="muted small">Bloco de {U.fmtMin(minutes)}</span></div>
      <h2 style={{ margin: '0 0 6px', fontFamily: 'var(--font-display)', fontSize: 28 }}><SubjectDot s={s} /> {s?.name || 'Disciplina removida'}</h2>
      {ptr ? (
        <div style={{ marginBottom: 10 }}>
          <p style={{ fontSize: 17, margin: '0 0 6px' }}>Tópico atual: <strong>{topicName(subjectId, ptr.id)}</strong></p>
          {step && (
            <>
              <p style={{ fontSize: 20, margin: '0 0 4px' }}>Agora: <span className="chip mark" style={{ fontSize: 'inherit' }}>{step.name}</span> <span className="muted small num">parte {steps.length - later.length} de {steps.length}</span></p>
              {later.length > 0 && <p className="muted small" style={{ margin: '0 0 4px' }}>Depois: {later.slice(0, 3).map((x) => x.name).join(' · ')}{later.length > 3 ? ' …' : ''}</p>}
            </>
          )}
          <button className="btn ghost sm" onClick={() => setRoteiro(ptr.id)}><Icon name="spark" />{steps.length ? 'Editar roteiro' : 'Detalhar este tópico em partes'}</button>
        </div>
      ) : (
        <p style={{ fontSize: 17, margin: '0 0 6px' }}>{p.total ? 'Todos os tópicos estudados. Use o bloco para revisão e questões desta disciplina.' : 'Nenhum tópico cadastrado. Cadastre os tópicos no edital.'}</p>
      )}
      <div className="row small muted" style={{ gap: 8, marginBottom: 14 }}>
        <div className="bar thin" style={{ flex: 1, maxWidth: 260 }}><i style={{ width: p.pct + '%' }} /></div>
        <span className="num">{p.done}/{p.total} tópicos estudados</span>
      </div>
      {!ptr && p.total > 0 && <ReviewQueue plan={plan} subjectId={subjectId} emptyText="Nenhuma revisão vencida desta disciplina. Resolva questões dela." />}
      <div className="row">
        <button className="btn mark lg" onClick={() => dialogs.openStart({ subjectId, topicId: ptr?.id || '', minutes, mode: 'countdown', type: ptr ? 'teoria' : 'questoes' })}>
          <Icon name="timer" />Iniciar timer de {U.fmtMin(minutes)}
        </button>
        <button className="btn primary lg" onClick={onComplete}><Icon name="check" />Concluir bloco</button>
      </div>
      {roteiro && <RoteiroModal subjectId={subjectId} topicId={roteiro} onClose={() => setRoteiro('')} />}
    </>
  );
}

/* ---------- bloco de Revisão/Questões ---------- */
function ReviewBlock({ plan, minutes, onComplete }: { plan: Plan; minutes: number; onComplete: () => void }) {
  const dialogs = useDialogs();
  return (
    <>
      <div className="panel-head"><span className="chip mark">Agora</span><span className="muted small">Bloco de {U.fmtMin(minutes)}</span></div>
      <h2 style={{ margin: '0 0 12px', fontFamily: 'var(--font-display)', fontSize: 28 }}>Revisão/Questões</h2>
      <ReviewQueue plan={plan} />
      <div className="row" style={{ marginTop: 14 }}>
        <button className="btn mark lg" onClick={() => dialogs.openStart({ minutes, mode: 'countdown', type: 'revisao' })}><Icon name="timer" />Iniciar timer de {U.fmtMin(minutes)}</button>
        <button className="btn primary lg" onClick={onComplete}><Icon name="check" />Concluir bloco</button>
      </div>
    </>
  );
}

function ReviewQueue({ plan, subjectId, emptyText }: { plan: Plan; subjectId?: string; emptyText?: string }) {
  const queue = Store.cycleReviewQueue(plan.id, subjectId);
  if (!queue.length) {
    if (subjectId) return <p className="muted">{emptyText}</p>;
    const weak = Store.weakestSubjects(plan.id);
    return (
      <>
        <p className="muted" style={{ marginTop: 0 }}>Nenhuma revisão pendente. Resolva questões das disciplinas com menor taxa de acerto:</p>
        <ul className="list">
          {weak.map(({ s, t }) => (
            <li key={s.id}>
              <SubjectDot s={s} />
              <div className="grow"><div className="title">{s.name}</div></div>
              <span className={'acc ' + (t.accuracy === null ? '' : t.accuracy >= 80 ? 'ok' : t.accuracy >= 60 ? 'warn' : 'bad')}>{t.accuracy === null ? 'sem questões' : t.accuracy + '%'}</span>
            </li>
          ))}
        </ul>
      </>
    );
  }
  return (
    <>
      <p className="muted" style={{ marginTop: 0 }}>{U.plural(queue.length, 'revisão pendente', 'revisões pendentes')}, as mais atrasadas primeiro, alternando as disciplinas.</p>
      <p className="small" style={{ marginTop: 0 }}><strong>Antes de abrir o material</strong>, tente lembrar o conteúdo ou resolva questões. Anote quantas fez e quantas acertou: a data da próxima revisão sai desses acertos.</p>
      <ul className="list">{queue.slice(0, 12).map((r) => <ReviewRow key={r.id} plan={plan} r={r} />)}</ul>
      {queue.length > 12 && <p className="muted small">E mais {queue.length - 12} em <Link href="/revisoes">Revisões</Link>.</p>}
    </>
  );
}

const stepLabel = (r: Review) => (r.source === 'cycle'
  ? (r.adaptive ? r.step + 'ª revisão' : r.interval === 0 ? '1ª revisão' : 'revisão de ' + r.interval + ' dias')
  : 'revisão de ' + r.interval + 'd');


function ReviewRow({ plan, r }: { plan: Plan; r: Review }) {
  const dialogs = useDialogs();
  const [qs, setQs] = useState('');
  const [ok, setOk] = useState('');
  const late = U.diffDays(r.dueDate, U.today());
  const done = () => {
    const total = Math.max(0, Number(qs) || 0), right = Math.min(total, Math.max(0, Number(ok) || 0));
    toast(nextReviewMsg(Store.completeCycleReview(plan.id, r.id, { right, wrong: total - right })), 'ok');
  };
  return (
    <li style={{ flexWrap: 'wrap' }}>
      <SubjectDot s={Store.subject(r.subjectId)} />
      <div className="grow" style={{ minWidth: 180 }}>
        <div className="title">{topicName(r.subjectId, r.topicId) || r.note || subjectName(r.subjectId)}</div>
        <div className="meta">{subjectName(r.subjectId)}, {stepLabel(r)}{late > 0 && <span style={{ color: 'var(--bad)' }}>, atrasada há {U.plural(late, 'dia', 'dias')}</span>}</div>
        <ReviewParts parts={r.parts} />
      </div>
      <input className="input num" style={{ width: 84 }} type="number" min={0} placeholder="Questões" aria-label="Questões feitas" value={qs} onChange={(e) => setQs(e.target.value)} />
      <input className="input num" style={{ width: 84 }} type="number" min={0} placeholder="Acertos" aria-label="Acertos" value={ok} onChange={(e) => setOk(e.target.value)} />
      <button className="btn sm ghost" onClick={() => dialogs.openFlashcard({ subjectId: r.subjectId, topicId: r.topicId })}><Icon name="cards" />Criar flashcard</button>
      <button className="btn sm" onClick={done}><Icon name="check" />Feita</button>
    </li>
  );
}

/* ---------- concluir e pular ---------- */
function CompleteModal({ plan, onClose, onDone }: { plan: Plan; onClose: () => void; onDone: (r: ReturnType<typeof Store.completeCycleBlock>) => void }) {
  const st = Store.cycleState(plan.id)!;
  const block = st.items[st.currentIndex];
  const s: Subject | null = block.kind === 'subject' ? Store.subject(block.subjectId) : null;
  const ptr = C.topicPointer(s);
  const pending = pendingSteps(ptr);
  const [picked, setPicked] = useState(() => new Set(pending.slice(0, 1).map((x) => x.id)));
  const finish = (topicFinished: boolean) => {
    const stepIds = [...picked];
    const res = Store.completeCycleBlock(plan.id, { topicId: ptr?.id, topicFinished, stepIds });
    if (res?.topicFinished) toast('Tópico estudado. Primeira revisão amanhã; as seguintes acompanham seus acertos.', 'ok');
    else if (pending.length && stepIds.length) toast(U.plural(stepIds.length, 'parte concluída', 'partes concluídas') + '. Revisão agendada.', 'ok');
    else if (!res?.loopFinished) toast('Bloco concluído. Próximo: ' + blockTitle(Store.cycleState(plan.id)!.items[Store.cycleState(plan.id)!.currentIndex]) + '.', 'ok');
    onDone(res);
    return false;
  };
  if (!ptr) {
    return (
      <Modal title="Concluir bloco" onClose={onClose} actions={[{ label: 'Cancelar' }, { label: 'Concluir e avançar', cls: 'primary', onClick: () => finish(false) }]}>
        <p style={{ margin: 0 }}>Marcar o bloco <strong>{blockTitle(block)}</strong> como feito e seguir para o próximo da fila?</p>
      </Modal>
    );
  }
  if (pending.length) {
    const pick = (id: string, v: boolean) => { const n = new Set(picked); if (v) n.add(id); else n.delete(id); setPicked(n); };
    return (
      <Modal title="Concluir bloco" onClose={onClose} actions={[{ label: 'Cancelar' }, { label: 'Concluir bloco', cls: 'primary', onClick: () => finish(false) }]}>
        <p style={{ marginTop: 0 }}>Quais partes de <strong>{topicName(block.subjectId, ptr.id)}</strong> você estudou neste bloco?</p>
        <div style={{ maxHeight: 320, overflowY: 'auto' }}>
          {pending.map((x) => (
            <div key={x.id}>
              <label className="check" style={{ padding: '4px 0' }}><input type="checkbox" checked={picked.has(x.id)} onChange={(e) => pick(x.id, e.target.checked)} /> {x.name}</label>
            </div>
          ))}
        </div>
        <p className="small muted" style={{ marginBottom: 0 }}>Se não terminou nenhuma, deixe desmarcado: a parte continua para o próximo bloco. Com todas feitas, o tópico fica estudado.</p>
      </Modal>
    );
  }
  return (
    <Modal title="Concluir bloco" onClose={onClose} actions={[
      { label: 'Cancelar', left: true },
      { label: 'Ainda não terminei', onClick: () => finish(false) },
      { label: 'Terminei o tópico', cls: 'primary', onClick: () => finish(true) },
    ]}>
      <p style={{ marginTop: 0 }}>Você terminou o tópico <strong>{topicName(block.subjectId, ptr.id)}</strong>?</p>
      <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
        <li><strong>Terminei</strong>: o tópico fica estudado, o ponteiro vai para o próximo e as revisões são agendadas.</li>
        <li><strong>Ainda não</strong>: o próximo bloco de {s?.name} continua neste tópico.</li>
      </ul>
    </Modal>
  );
}

function SkipButton({ plan, onSkipped }: { plan: Plan; onSkipped: (r: ReturnType<typeof Store.skipCycleBlock>) => void }) {
  const dialogs = useDialogs();
  const skip = async () => {
    if (!(await dialogs.confirm('Pular este bloco? Ele fica registrado como pulado no histórico do ciclo e a fila avança.', { ok: 'Pular bloco', danger: true }))) return;
    onSkipped(Store.skipCycleBlock(plan.id));
    toast('Bloco pulado.');
  };
  return <div className="row end" style={{ marginTop: 14 }}><button className="btn ghost sm" onClick={skip}><Icon name="skip" />Pular bloco</button></div>;
}
