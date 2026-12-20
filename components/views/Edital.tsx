'use client';

/* Edital verticalizado: disciplinas, tópicos e checklist de teoria, revisão e questões */

import { useDeferredValue, useEffect, useState } from 'react';
import { Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import type { Subject, Topic } from '@/lib/types';
import { useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Modal, SubjectDot } from '../ui';
import { GripIcon, useReorder } from '../Reorder';
import { RoteiroModal } from '../Roteiro';
import { pendingSteps } from '@/lib/roteiro';
import { NoPlan } from './NoPlan';

type Status = 'todos' | 'pendentes' | 'estudados';
type Check = 'teoria' | 'revisao' | 'questoes';

/* guardado fora do componente para sobreviver à troca de tela, como no original */
const memo = { open: new Set<string>(), q: '', status: 'todos' as Status };

type ModalState =
  | { kind: 'topic'; sub: Subject; topic: Topic }
  | { kind: 'addTopics'; sub: Subject }
  | { kind: 'roteiro'; sub: Subject; topic: Topic }
  | { kind: 'import' }
  | null;

const accCls = (a: number | null) => (a === null ? '' : a >= 80 ? 'ok' : a >= 60 ? 'warn' : 'bad');

export function Edital() {
  useStore();
  const dialogs = useDialogs();
  const [open, setOpen] = useState(() => new Set(memo.open));
  const [q, setQ] = useState(memo.q);
  const [status, setStatus] = useState<Status>(memo.status);
  const [modal, setModal] = useState<ModalState>(null);
  const dq = useDeferredValue(q).trim().toLowerCase();
  useEffect(() => { memo.open = open; memo.q = q; memo.status = status; }, [open, q, status]);
  const reorder = useReorder((subjectId, from, to) => Store.reorderTopics(subjectId, from, to));

  if (!Store.loaded || !Store.me) return null;
  const plan = Store.plan();
  if (!plan) return <NoPlan />;

  const subs = Store.subjects();
  const ed = Store.editalProgress(plan.id);
  const openSet = open.size || !subs[0] ? open : new Set([subs[0].id]);

  const toggle = (id: string) => { const s = new Set(openSet); if (s.has(id)) s.delete(id); else s.add(id); setOpen(s); };
  const allOpen = openSet.size >= subs.length;

  const setCheck = (t: Topic, k: Check, v: boolean) => { t[k] = v; Store.commit(); };
  const markAll = (s: Subject) => { const all = s.topics.every((t) => t.teoria); s.topics.forEach((t) => { t.teoria = !all; }); Store.commit(); };
  const delTopic = async (s: Subject, t: Topic) => {
    if (!(await dialogs.confirm('Excluir este tópico? As sessões ligadas a ele continuam na disciplina.', { danger: true, ok: 'Excluir' }))) return;
    s.topics = s.topics.filter((x) => x.id !== t.id);
    Store.d.sessions.forEach((x) => { if (x.topicId === t.id) x.topicId = ''; });
    Store.commit();
  };
  const print = () => { setOpen(new Set(subs.map((s) => s.id))); setTimeout(() => window.print(), 100); };
  const addSubject = () => dialogs.openSubject(null, (ns) => setOpen(new Set([...openSet, ns.id])));

  const blocks = subs.map((s) => {
    let topics = s.topics;
    if (dq) topics = topics.filter((t) => (t.num + ' ' + t.name).toLowerCase().includes(dq));
    if (status === 'pendentes') topics = topics.filter((t) => !t.teoria);
    if (status === 'estudados') topics = topics.filter((t) => t.teoria);
    if ((dq || status !== 'todos') && !topics.length) return null;
    return { s, topics };
  }).filter((b): b is { s: Subject; topics: Topic[] } => !!b);
  const filtered = !!dq || status !== 'todos'; // com filtro, subir/descer trocaria tópicos escondidos

  return (
    <>
      <div className="toolbar">
        <input className="input" type="search" placeholder="Buscar tópico" value={q} style={{ maxWidth: 260 }} aria-label="Buscar tópico" onChange={(e) => setQ(e.target.value)} />
        <div className="seg">
          {([['todos', 'Todos'], ['pendentes', 'Pendentes'], ['estudados', 'Estudados']] as const).map(([v, l]) => (
            <button key={v} className={status === v ? 'on' : ''} onClick={() => setStatus(v)}>{l}</button>
          ))}
        </div>
        <span className="spacer" />
        <button className="btn" onClick={() => setOpen(allOpen ? new Set() : new Set(subs.map((s) => s.id)))}>{allOpen ? 'Recolher tudo' : 'Abrir tudo'}</button>
        <button className="btn no-print" onClick={print}><Icon name="print" /><span className="sr-only">Imprimir</span></button>
        <button className="btn" onClick={() => setModal({ kind: 'import' })}><Icon name="upload" />Colar edital</button>
        <button className="btn primary" onClick={addSubject}><Icon name="plus" />Disciplina</button>
      </div>

      {subs.length > 0 && (
        <section className="panel" style={{ marginBottom: 16 }}>
          <div className="row between">
            <div>
              <strong>{ed.done} de {ed.total} tópicos estudados</strong>
              <div className="muted small">Teoria marcada como concluída. Revisões e questões aparecem nas colunas ao lado.</div>
            </div>
            <span className="stat"><span className="value">{ed.pct}%</span></span>
          </div>
          <div className="bar" style={{ marginTop: 10 }}><i style={{ width: ed.pct + '%' }} /></div>
        </section>
      )}

      {!subs.length ? (
        <div className="panel empty">
          <h3>Monte seu edital verticalizado</h3>
          <p>Cole o conteúdo programático do edital e o app separa disciplinas e tópicos para você marcar conforme estuda.</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <button className="btn primary" onClick={() => setModal({ kind: 'import' })}>Colar edital</button>
            <button className="btn" onClick={addSubject}>Adicionar disciplina</button>
          </div>
        </div>
      ) : !blocks.length ? (
        <div className="panel empty"><h3>Nada encontrado</h3><p>Nenhum tópico corresponde à busca ou ao filtro.</p></div>
      ) : blocks.map(({ s, topics }) => {
        const p = Store.subjectProgress(s);
        const isOpen = openSet.has(s.id) || !!dq;
        const st = Store.totals(Store.sessions({ subjectId: s.id }));
        return (
          <section key={s.id} className={'subject-block' + (isOpen ? ' open' : '')}>
            <div className="subject-head" role="button" tabIndex={0} aria-expanded={isOpen}
              onClick={() => toggle(s.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(s.id); } }}>
              <svg className="caret" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" /></svg>
              <SubjectDot s={s} />
              <h3>{s.name}</h3>
              <span className="muted small num nowrap">{p.done}/{p.total}</span>
              <div className="bar thin"><i style={{ width: p.pct + '%' }} /></div>
              <span className="num nowrap" style={{ fontWeight: 700, width: 42, textAlign: 'right' }}>{p.pct}%</span>
              <span className="muted small nowrap">{U.fmtMin(st.minutes)}</span>
            </div>
            <div className="subject-body">
              {topics.length ? (
                <div style={{ overflowX: 'auto' }}>
                  <table className="table edital-table">
                    <thead><tr>{!filtered && <th className="grip-cell" aria-label="Mover" />}<th>Tópico</th><th className="c">Teoria</th><th className="c">Revisão</th><th className="c">Questões</th><th className="r">Desempenho</th><th className="r">Tempo</th><th>Último estudo</th><th /></tr></thead>
                    <tbody>
                      {topics.map((t, i) => {
                        const ts = Store.topicStats(s.id, t.id);
                        const last = Store.topicLastDate(s.id, t.id);
                        const { cls, ...drop } = reorder.item(s.id, i);
                        return (
                          <tr key={t.id} className={'lvl-' + t.level + (t.teoria ? ' is-done' : '') + cls} {...drop}>
                            {/* com busca ou filtro a ordem fica escondida, então não dá para arrastar */}
                            {!filtered && <td className="grip-cell"><button {...reorder.handle(s.id, i, topics.length)}><GripIcon /></button></td>}
                            <td className="topic">
                              <span className="t">{t.num && <><span className="muted num">{t.num}</span> </>}{t.name}</span>
                              {t.notes && <span className="muted small">{t.notes}</span>}
                              {!!t.steps?.length && (
                                <button type="button" className="chip primary no-print" style={{ border: 0, cursor: 'pointer' }} onClick={() => setModal({ kind: 'roteiro', sub: s, topic: t })}>
                                  {t.steps.length - pendingSteps(t).length}/{t.steps.length} partes
                                </button>
                              )}
                            </td>
                            {(['teoria', 'revisao', 'questoes'] as const).map((k) => (
                              <td key={k} className="c"><input type="checkbox" checked={t[k]} aria-label={k + ' de ' + t.name} onChange={(e) => setCheck(t, k, e.target.checked)} /></td>
                            ))}
                            <td className="r nowrap">
                              {ts.questions
                                ? <><span className={'acc ' + accCls(ts.accuracy)}>{ts.accuracy}%</span> <span className="muted small num">{ts.right}/{ts.questions}</span></>
                                : <span className="muted">–</span>}
                            </td>
                            <td className="r num nowrap">{ts.minutes ? U.fmtMin(ts.minutes) : <span className="muted">–</span>}</td>
                            <td className="nowrap small">{last ? U.relDay(last) : <span className="muted">nunca</span>}</td>
                            <td className="r nowrap">
                              <button className="btn sm ghost" title="Estudar com cronômetro" aria-label="Estudar" onClick={() => dialogs.openStart({ subjectId: s.id, topicId: t.id })}><Icon name="play" /></button>
                              <button className="btn sm ghost" title="Registrar estudo" aria-label="Registrar estudo" onClick={() => dialogs.openSession({ subjectId: s.id, topicId: t.id })}><Icon name="plus" /></button>
                              <button className="btn sm ghost" title="Roteiro de estudo (dividir em partes)" aria-label="Roteiro de estudo" onClick={() => setModal({ kind: 'roteiro', sub: s, topic: t })}><Icon name="spark" /></button>
                              <button className="btn sm ghost" title="Editar tópico" aria-label="Editar tópico" onClick={() => setModal({ kind: 'topic', sub: s, topic: t })}><Icon name="edit" /></button>
                              <button className="btn sm ghost" title="Excluir tópico" aria-label="Excluir tópico" onClick={() => delTopic(s, t)}><Icon name="trash" /></button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : <p className="muted" style={{ padding: '14px 16px', margin: 0 }}>Nenhum tópico ainda.</p>}
              <div className="row" style={{ padding: '12px 16px', borderTop: '1px solid var(--line)' }}>
                <button className="btn sm" onClick={() => setModal({ kind: 'addTopics', sub: s })}><Icon name="plus" />Adicionar tópicos</button>
                <button className="btn sm ghost" onClick={() => markAll(s)}>Marcar toda a teoria</button>
                <span className="spacer" style={{ flex: 1 }} />
                <button className="btn sm ghost" onClick={() => dialogs.openSubject(s)}>Editar disciplina</button>
              </div>
            </div>
          </section>
        );
      })}

      {modal?.kind === 'topic' && <TopicModal topic={modal.topic} onClose={() => setModal(null)} />}
      {modal?.kind === 'roteiro' && <RoteiroModal subjectId={modal.sub.id} topicId={modal.topic.id} onClose={() => setModal(null)} />}
      {modal?.kind === 'addTopics' && (
        <AddTopicsModal sub={modal.sub} onClose={() => setModal(null)} onAdded={() => setOpen(new Set([...openSet, modal.sub.id]))} />
      )}
      {modal?.kind === 'import' && <ImportModal onClose={() => setModal(null)} onImported={(ids) => setOpen(new Set([...openSet, ...ids]))} />}
    </>
  );
}

/* ---------- editar tópico ---------- */
function TopicModal({ topic: t, onClose }: { topic: Topic; onClose: () => void }) {
  const [f, setF] = useState({ num: t.num, level: t.level, name: t.name, notes: t.notes, teoria: t.teoria, revisao: t.revisao, questoes: t.questoes });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  return (
    <Modal
      title="Editar tópico"
      onClose={onClose}
      actions={[{ label: 'Cancelar' }, {
        label: 'Salvar', cls: 'primary', onClick: () => {
          if (!f.name.trim()) { toast('O tópico precisa de um nome.', 'bad'); return false; }
          Object.assign(t, { ...f, num: f.num.trim(), name: f.name.trim(), notes: f.notes.trim() });
          Store.commit();
        },
      }]}
    >
      <div className="form-grid">
        <label className="field"><span>Numeração</span><input className="input" value={f.num} placeholder="Ex.: 2.1" onChange={(e) => set({ num: e.target.value })} /></label>
        <label className="field"><span>Nível</span>
          <select className="input" value={f.level} onChange={(e) => set({ level: Number(e.target.value) })}>
            {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <label className="field full"><span>Tópico</span><textarea className="input" rows={2} value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="field full"><span>Anotações</span><textarea className="input" rows={3} value={f.notes} placeholder="Material, artigos de lei, pontos fracos" onChange={(e) => set({ notes: e.target.value })} /></label>
        <div className="full row">
          <label className="check"><input type="checkbox" checked={f.teoria} onChange={(e) => set({ teoria: e.target.checked })} /> Teoria</label>
          <label className="check"><input type="checkbox" checked={f.revisao} onChange={(e) => set({ revisao: e.target.checked })} /> Revisão</label>
          <label className="check"><input type="checkbox" checked={f.questoes} onChange={(e) => set({ questoes: e.target.checked })} /> Questões</label>
        </div>
      </div>
    </Modal>
  );
}

/* ---------- adicionar tópicos em uma disciplina ---------- */
function AddTopicsModal({ sub, onClose, onAdded }: { sub: Subject; onClose: () => void; onAdded: () => void }) {
  const [text, setText] = useState('');
  const count = Store.parseTopics(text).length;
  return (
    <Modal
      title={'Adicionar tópicos em ' + sub.name}
      size="wide"
      onClose={onClose}
      actions={[{ label: 'Cancelar' }, {
        label: 'Adicionar', cls: 'primary', onClick: () => {
          const list = Store.parseTopics(text);
          if (!list.length) { toast('Cole pelo menos um tópico.', 'bad'); return false; }
          sub.topics.push(...list);
          Store.commit();
          onAdded();
          toast(U.plural(list.length, 'tópico adicionado', 'tópicos adicionados') + '.', 'ok');
        },
      }]}
    >
      <p className="muted" style={{ marginTop: 0 }}>Cole os tópicos como estão no edital: um por linha ou todos no mesmo parágrafo. A numeração (1, 1.1, 1.1.1) define o nível de cada um.</p>
      <textarea className="input" rows={12} value={text} onChange={(e) => setText(e.target.value)}
        placeholder={'1 Princípios fundamentais\n2 Direitos e garantias fundamentais\n2.1 Direitos individuais e coletivos'} />
      <p className="small muted">{U.plural(count, 'tópico encontrado', 'tópicos encontrados')}</p>
    </Modal>
  );
}

/* ---------- colar o conteúdo programático inteiro ---------- */
const EXAMPLE = `CONHECIMENTOS BÁSICOS
LÍNGUA PORTUGUESA: 1 Compreensão e interpretação de textos. 2 Tipologia textual. 3 Ortografia oficial. 4 Coesão textual. 4.1 Emprego de elementos de referenciação. 4.2 Emprego de tempos e modos verbais.
RACIOCÍNIO LÓGICO: 1 Estruturas lógicas. 2 Lógica de argumentação. 3 Lógica sentencial.
Direito Administrativo
1. Princípios da administração pública.
2. Atos administrativos.
2.1. Conceito e requisitos.
2.2. Atributos.`;

function ImportModal({ onClose, onImported }: { onClose: () => void; onImported: (ids: string[]) => void }) {
  const [text, setText] = useState('');
  const [merge, setMerge] = useState(true);
  // ajustes na prévia, por posição: nome trocado ou disciplina deixada de fora
  const [names, setNames] = useState<Record<number, string>>({});
  const [skip, setSkip] = useState<Set<number>>(new Set());
  const parsed = Store.parseFullEdital(text);
  const blocks = parsed.map((b, i) => ({ ...b, name: (names[i] ?? b.name).trim() || b.name, on: !skip.has(i) }));
  const chosen = blocks.filter((b) => b.on);
  const existing = (name: string) => (merge ? Store.subjects().find((s) => U.slug(s.name) === U.slug(name)) : undefined);
  const changeText = (t: string) => { setText(t); setNames({}); setSkip(new Set()); };

  const doImport = () => {
    if (!chosen.length) { toast('Cole o texto do edital primeiro.', 'bad'); return false; }
    let nt = 0;
    const ids: string[] = [];
    chosen.forEach((b) => {
      let sub = existing(b.name);
      if (!sub) sub = Store.addSubject(Store.d.activePlanId!, { name: b.name }, true);
      sub.topics.push(...b.topics);
      nt += b.topics.length;
      ids.push(sub.id);
    });
    Store.commit();
    onImported(ids);
    toast('Importado: ' + U.plural(chosen.length, 'disciplina', 'disciplinas') + ' e ' + U.plural(nt, 'tópico', 'tópicos') + '.', 'ok');
  };

  return (
    <Modal
      title="Colar conteúdo programático"
      size="xl"
      onClose={onClose}
      actions={[
        { label: 'Usar exemplo', left: true, onClick: () => { changeText(EXAMPLE); return false; } },
        { label: 'Cancelar' },
        { label: chosen.length ? 'Importar ' + U.plural(chosen.length, 'disciplina', 'disciplinas') : 'Importar', cls: 'primary', onClick: doImport },
      ]}
    >
      <p style={{ marginTop: 0 }}>
        Copie o conteúdo programático do PDF e cole como está. As disciplinas são reconhecidas pelo título
        (<strong>EM MAIÚSCULAS</strong>, <strong>NOME:</strong> no meio do texto ou uma linha seguida de &quot;1 ...&quot;) e os tópicos pela numeração (1, 2, 2.1...).
        Se alguma disciplina não for reconhecida, escreva <strong>#</strong> antes do nome dela.
      </p>
      <div className="grid cols-2">
        <div className="field">
          <span>Texto do edital</span>
          <textarea className="input" rows={18} value={text} placeholder={EXAMPLE} onChange={(e) => changeText(e.target.value)} />
          <label className="check" style={{ marginTop: 8 }}><input type="checkbox" checked={merge} onChange={(e) => setMerge(e.target.checked)} /> Juntar com disciplinas que já existem (pelo nome)</label>
        </div>
        <div className="field">
          <span>Prévia {parsed.length > 0 && <span className="muted small">({U.plural(chosen.length, 'disciplina', 'disciplinas')}, {U.plural(U.sum(chosen, (b) => b.topics.length), 'tópico', 'tópicos')}). Corrija os nomes aqui.</span>}</span>
          <div className="theme-box" style={{ maxHeight: 420, minHeight: 300, whiteSpace: 'normal' }}>
            {blocks.length ? blocks.map((b, i) => (
              <div key={i} style={{ marginBottom: 12, opacity: b.on ? 1 : 0.45 }}>
                <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                  <input type="checkbox" checked={b.on} aria-label={'Importar ' + b.name} onChange={(e) => { const n = new Set(skip); if (e.target.checked) n.delete(i); else n.add(i); setSkip(n); }} />
                  <input className="input" style={{ fontWeight: 700, padding: '4px 8px' }} value={names[i] ?? parsed[i].name} aria-label="Nome da disciplina" onChange={(e) => setNames({ ...names, [i]: e.target.value })} />
                  <span className="muted small nowrap">{U.plural(b.topics.length, 'tópico', 'tópicos')}{b.on && existing(b.name) ? ', junta com a existente' : ''}</span>
                </div>
                <ul style={{ margin: '4px 0 0', paddingLeft: 30 }}>
                  {b.topics.slice(0, 40).map((t) => <li key={t.id} style={{ marginLeft: (t.level - 1) * 14 }}>{(t.num ? t.num + ' ' : '') + t.name}</li>)}
                  {b.topics.length > 40 && <li className="muted">…</li>}
                </ul>
              </div>
            )) : <span className="muted">A prévia aparece aqui.</span>}
          </div>
        </div>
      </div>
    </Modal>
  );
}
