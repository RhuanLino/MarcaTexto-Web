'use client';

/* Flashcards (aba de Revisões): baralhos, lista de cartões e estatísticas. O estudo fica em FlashStudy. */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Decks, deckRows, deckSubtree, flash, useDecks, type Deck, type DeckOptions, type FlashStats, type Note } from '@/lib/flashcards';
import { parseImport, plainText } from '@/lib/flashText';
import { Store } from '@/lib/store';
import { toast } from '@/lib/toast';
import { useStore } from '@/lib/useStore';
import * as U from '@/lib/utils';
import { SubjectSelect, useDialogs } from '../Dialogs';
import { Bars, Donut } from '../charts';
import { DeckSelect, NoteEditor } from '../flash/Editor';
import { Icon } from '../Icon';
import { Modal, Popover, SubjectDot } from '../ui';

type Tab = 'baralhos' | 'cartoes' | 'numeros';
type Open =
  | { kind: 'deck'; deck?: Deck; parentId?: string }
  | { kind: 'options'; deck: Deck }
  | { kind: 'note'; deckId: string; noteId?: string }
  | { kind: 'import'; deckId: string };

const memo = { tab: 'baralhos' as Tab, collapsed: new Set<string>() }; // lembrados ao voltar do estudo
const fail = (e: unknown) => toast((e as Error).message, 'bad');
const total = (d: Deck) => d.counts.newCards + d.counts.learning + d.counts.review;

export function Flashcards() {
  useStore();
  if (!Store.loaded || !Store.me) return null;
  return <Home />;
}

function Home() {
  const decks = useDecks();
  const [tab, setTab] = useState<Tab>(memo.tab);
  const [browseDeck, setBrowseDeck] = useState('');
  const [open, setOpen] = useState<Open | null>(null);
  const [changes, setChanges] = useState(0); // avisa a lista de cartões que algo mudou
  const close = useCallback(() => setOpen(null), []);
  const changed = useCallback(() => { setChanges((n) => n + 1); Decks.load(); }, []);
  useEffect(() => { memo.tab = tab; }, [tab]);

  const list = decks.list;
  if (!list) {
    return decks.error
      ? <div className="panel empty"><h3>Não deu para carregar os flashcards</h3><p>{decks.error}</p><button className="btn" onClick={() => Decks.load()}>Tentar de novo</button></div>
      : <p className="muted">Carregando seus baralhos...</p>;
  }
  if (!list.length) {
    return <>
      <div className="panel empty">
        <h3>Crie seu primeiro baralho</h3>
        <p>Escreva perguntas curtas e o app traz cada uma de volta na hora certa: logo, se você errou; cada vez mais tarde, se você lembrou.</p>
        <button className="btn primary" onClick={() => setOpen({ kind: 'deck' })}><Icon name="plus" />Novo baralho</button>
      </div>
      {open?.kind === 'deck' && <DeckModal onClose={close} onSaved={changed} />}
    </>;
  }

  const first = deckRows(list)[0].deck.id;
  return (
    <>
      <div className="toolbar fc-toolbar">
        <div className="seg">
          {([['baralhos', 'Baralhos'], ['cartoes', 'Cartões'], ['numeros', 'Números']] as const).map(([v, l]) => (
            <button key={v} className={tab === v ? 'on' : ''} aria-pressed={tab === v} onClick={() => setTab(v)}>{l}</button>
          ))}
        </div>
        <span className="spacer" />
        {tab === 'baralhos' && <button className="btn" onClick={() => setOpen({ kind: 'deck' })}>Novo baralho</button>}
        <button className="btn primary" onClick={() => setOpen({ kind: 'note', deckId: (tab === 'cartoes' && browseDeck) || first })}><Icon name="plus" />Novo cartão</button>
      </div>

      {tab === 'baralhos' && <DeckList decks={list} onOpen={setOpen} onBrowse={(id) => { setBrowseDeck(id); setTab('cartoes'); }} />}
      {tab === 'cartoes' && <Browser deckId={browseDeck} onDeck={setBrowseDeck} decks={list} changes={changes} onChanged={changed} onEdit={(n) => setOpen({ kind: 'note', deckId: n.deckId, noteId: n.id })} />}
      {tab === 'numeros' && <Numbers />}

      {open?.kind === 'deck' && <DeckModal deck={open.deck} parentId={open.parentId} onClose={close} onSaved={changed} />}
      {open?.kind === 'options' && <OptionsModal deck={open.deck} onClose={close} onSaved={changed} />}
      {open?.kind === 'note' && <NoteEditor deckId={open.deckId} noteId={open.noteId} onClose={close} onSaved={changed} />}
      {open?.kind === 'import' && <ImportModal deckId={open.deckId} onClose={close} onSaved={changed} />}
    </>
  );
}

/* ---------- baralhos ---------- */
function DeckList({ decks, onOpen, onBrowse }: { decks: Deck[]; onOpen: (o: Open) => void; onBrowse: (id: string) => void }) {
  const dialogs = useDialogs();
  const [collapsed, setCollapsed] = useState(memo.collapsed);
  const [menu, setMenu] = useState<{ deck: Deck; anchor: HTMLElement } | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  useEffect(() => { memo.collapsed = collapsed; }, [collapsed]);
  const toggle = (id: string) => setCollapsed((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });

  const remove = async (d: Deck) => {
    const inside = deckSubtree(decks, d.id).size - 1;
    const ok = await dialogs.confirm('Excluir "' + d.name + '"' + (inside ? ', ' + U.plural(inside, 'sub-baralho', 'sub-baralhos') : '') + ' e ' + U.plural(d.totalCards, 'cartão', 'cartões') + '? Não dá para desfazer.', { danger: true, ok: 'Excluir' });
    if (!ok) return;
    try { await flash.deleteDeck(d.id); toast('Baralho excluído.', 'ok'); } catch (e) { fail(e); }
    Decks.load();
  };
  const item = (label: string, fn: (d: Deck) => void) => <button className="pop-item" onClick={() => { const d = menu!.deck; closeMenu(); fn(d); }}>{label}</button>;

  return (
    <>
      <ul className="fc-decks">
        {deckRows(decks, collapsed).map(({ deck, depth, children }) => {
          const n = total(deck);
          return (
            <li key={deck.id} className="fc-deck" style={{ '--depth': Math.min(depth, 4) } as React.CSSProperties}>
              {children > 0
                ? <button type="button" className={'fc-caret' + (collapsed.has(deck.id) ? '' : ' open')} aria-expanded={!collapsed.has(deck.id)} aria-label={'Sub-baralhos de ' + deck.name} onClick={() => toggle(deck.id)}><Icon name="right" /></button>
                : <span className="fc-caret" />}
              <Link className="fc-deck-main" href={'/revisoes/flashcards/' + encodeURIComponent(deck.id)}>
                <span className="fc-deck-name"><SubjectDot s={Store.subject(deck.subjectId || undefined)} /><span>{deck.name}</span></span>
                <span className="fc-deck-counts num">
                  {n ? <>
                    <span className="new"><b>{deck.counts.newCards}</b> {deck.counts.newCards === 1 ? 'novo' : 'novos'}</span>
                    <span className="learn"><b>{deck.counts.learning}</b> aprendendo</span>
                    <span className="rev"><b>{deck.counts.review}</b> para revisar</span>
                  </> : <span className="muted">{deck.totalCards ? 'Em dia, ' + U.plural(deck.totalCards, 'cartão', 'cartões') : 'Sem cartões'}</span>}
                </span>
              </Link>
              {n > 0 && <Link className="btn mark sm fc-go" href={'/revisoes/flashcards/' + encodeURIComponent(deck.id)} tabIndex={-1} aria-hidden="true"><Icon name="play" />Estudar</Link>}
              <button type="button" className="icon-btn" aria-haspopup="true" aria-label={'Ações de ' + deck.name} onClick={(e) => setMenu({ deck, anchor: e.currentTarget })}><Icon name="more" /></button>
            </li>
          );
        })}
      </ul>
      {menu && (
        <Popover anchor={menu.anchor} onClose={closeMenu}>
          {item('Adicionar cartão', (d) => onOpen({ kind: 'note', deckId: d.id }))}
          {item('Importar lista', (d) => onOpen({ kind: 'import', deckId: d.id }))}
          {item('Ver cartões', (d) => onBrowse(d.id))}
          <hr />
          {item('Editar baralho', (deck) => onOpen({ kind: 'deck', deck }))}
          {item('Criar sub-baralho', (d) => onOpen({ kind: 'deck', parentId: d.id }))}
          {item('Opções de estudo', (deck) => onOpen({ kind: 'options', deck }))}
          <hr />
          {item('Excluir', remove)}
        </Popover>
      )}
    </>
  );
}

function DeckModal({ deck, parentId = '', onClose, onSaved }: { deck?: Deck; parentId?: string; onClose: () => void; onSaved: () => void }) {
  const decks = useDecks();
  const [f, setF] = useState({ name: deck?.name || '', description: deck?.description || '', parentId: deck?.parentId || parentId, subjectId: deck?.subjectId || '' });
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  // disciplina de outro plano não está na lista: mostra o nome dela para não parecer vazia
  const other = deck?.subjectId && !Store.subjects().some((s) => s.id === deck.subjectId) ? Store.subject(deck.subjectId) : null;
  const save = async () => {
    if (!f.name.trim()) { toast('Dê um nome ao baralho.', 'bad'); return false; }
    const body = { ...f, planId: deck ? deck.planId || '' : Store.plan()?.id || '' };
    try { if (deck) await flash.updateDeck(deck.id, body); else await flash.createDeck(body); } catch (e) { fail(e); return false; }
    toast(deck ? 'Baralho salvo.' : 'Baralho criado.', 'ok');
    onSaved();
  };
  return (
    <Modal title={deck ? 'Editar baralho' : 'Novo baralho'} onClose={onClose} actions={[{ label: 'Cancelar' }, { label: deck ? 'Salvar' : 'Criar baralho', cls: 'primary', onClick: save }]}>
      <div className="form-grid">
        <label className="field full"><span>Nome</span><input className="input" value={f.name} maxLength={200} placeholder="Direito Constitucional" onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="field"><span>Dentro de</span><DeckSelect value={f.parentId} empty="Nenhum (baralho principal)" exclude={deck ? deckSubtree(decks.list || [], deck.id) : undefined} onChange={(v) => set({ parentId: v })} /></label>
        <label className="field"><span>Disciplina</span><SubjectSelect value={f.subjectId} emptyLabel="Sem disciplina" onChange={(subjectId) => set({ subjectId })} />{other && f.subjectId === other.id && <small>Hoje: {other.name}, de outro plano.</small>}</label>
        <label className="field full"><span>Descrição</span><textarea className="input" value={f.description} placeholder="Opcional" onChange={(e) => set({ description: e.target.value })} /></label>
      </div>
    </Modal>
  );
}

/* ---------- opções de estudo ---------- */
const parseSteps = (s: string) => {
  const parts = s.split(/[\s,;]+/).filter(Boolean).map(Number);
  return parts.length <= 10 && parts.every((n) => Number.isInteger(n) && n >= 1 && n <= 43200) ? parts : null;
};

function OptionsModal({ deck, onClose, onSaved }: { deck: Deck; onClose: () => void; onSaved: () => void }) {
  const [got, setGot] = useState<Awaited<ReturnType<typeof flash.options>> | null>(null);
  useEffect(() => {
    let on = true;
    flash.options(deck.id).then((o) => { if (on) setGot(o); }, (e) => { if (on) { fail(e); onClose(); } });
    return () => { on = false; };
  }, [deck.id, onClose]);
  if (!got) return <Modal title="Opções de estudo" onClose={onClose}><p className="muted">Carregando...</p></Modal>;
  return <OptionsForm deck={deck} initial={got.options} own={got.own} from={got.inheritedFrom} onClose={onClose} onSaved={onSaved} />;
}

function OptionsForm({ deck, initial, own, from, onClose, onSaved }: { deck: Deck; initial: DeckOptions; own: boolean; from: string | null; onClose: () => void; onSaved: () => void }) {
  const [o, setO] = useState(initial);
  const [nums, setNums] = useState({
    newPerDay: String(initial.newPerDay), reviewsPerDay: String(initial.reviewsPerDay), retention: String(Math.round(initial.desiredRetention * 100)),
    learning: initial.learningSteps.join(' '), relearning: initial.relearningSteps.join(' '),
  });
  const num = (p: Partial<typeof nums>) => setNums((x) => ({ ...x, ...p }));
  const save = async () => {
    const learningSteps = parseSteps(nums.learning), relearningSteps = parseSteps(nums.relearning);
    if (!learningSteps || !relearningSteps) { toast('Escreva as etapas em minutos inteiros, separadas por espaço. Exemplo: 1 10', 'bad'); return false; }
    const int = (s: string, min: number, max: number, old: number) => (s.trim() === '' || Number.isNaN(Number(s)) ? old : U.clamp(Math.round(Number(s)), min, max));
    try {
      await flash.saveOptions(deck.id, {
        ...o, learningSteps, relearningSteps, newPerDay: int(nums.newPerDay, 0, 9999, o.newPerDay), reviewsPerDay: int(nums.reviewsPerDay, 0, 9999, o.reviewsPerDay),
        desiredRetention: int(nums.retention, 70, 99, Math.round(o.desiredRetention * 100)) / 100,
      });
    } catch (e) { fail(e); return false; }
    toast('Opções salvas.', 'ok');
    onSaved();
  };
  const reset = async () => {
    try { await flash.clearOptions(deck.id); } catch (e) { fail(e); return false; }
    toast('O baralho voltou às opções ' + (deck.parentId ? 'do baralho de cima.' : 'padrão.'), 'ok');
    onSaved();
  };
  const source = Decks.list?.find((d) => d.id === from)?.name;
  return (
    <Modal title={'Opções de ' + deck.name} onClose={onClose} actions={[...(own ? [{ label: 'Voltar ao padrão', left: true, cls: 'ghost', onClick: reset }] : []), { label: 'Cancelar' }, { label: 'Salvar', cls: 'primary', onClick: save }]}>
      {!own && <p className="muted small" style={{ marginTop: 0 }}>Hoje este baralho usa as opções {source ? 'de "' + source + '"' : 'padrão'}. Ao salvar, passa a ter as próprias.</p>}
      <div className="form-grid">
        <label className="field"><span>Novos por dia</span><input className="input" type="number" inputMode="numeric" min={0} max={9999} value={nums.newPerDay} onChange={(e) => num({ newPerDay: e.target.value })} /></label>
        <label className="field"><span>Revisões por dia</span><input className="input" type="number" inputMode="numeric" min={0} max={9999} value={nums.reviewsPerDay} onChange={(e) => num({ reviewsPerDay: e.target.value })} /></label>
        <label className="field"><span>Etapas ao aprender (min)</span><input className="input" value={nums.learning} onChange={(e) => num({ learning: e.target.value })} /><small>&quot;1 10&quot; mostra de novo em 1 e em 10 minutos.</small></label>
        <label className="field"><span>Etapas depois de errar (min)</span><input className="input" value={nums.relearning} onChange={(e) => num({ relearning: e.target.value })} /></label>
        {o.algorithm === 'fsrs' && <label className="field"><span>Retenção desejada (%)</span><input className="input" type="number" inputMode="numeric" min={70} max={99} value={nums.retention} onChange={(e) => num({ retention: e.target.value })} /><small>Mais alta lembra mais, mas aumenta as revisões. 90 é um bom ponto.</small></label>}
        <label className="field"><span>Ordem do dia</span>
          <select className="input" value={o.newReviewMix} onChange={(e) => setO({ ...o, newReviewMix: e.target.value as DeckOptions['newReviewMix'] })}>
            <option value="mix">Novos no meio das revisões</option><option value="reviews_first">Revisões primeiro</option><option value="new_first">Novos primeiro</option>
          </select>
        </label>
        <label className="field"><span>Ordem dos novos</span>
          <select className="input" value={o.newOrder} onChange={(e) => setO({ ...o, newOrder: e.target.value as DeckOptions['newOrder'] })}>
            <option value="added">Na ordem em que foram criados</option><option value="random">Aleatória</option>
          </select>
        </label>
        <label className="check full"><input type="checkbox" checked={o.buryNewSiblings && o.buryReviewSiblings} onChange={(e) => setO({ ...o, buryNewSiblings: e.target.checked, buryReviewSiblings: e.target.checked })} />Não mostrar no mesmo dia cartões da mesma nota</label>
      </div>
    </Modal>
  );
}

/* ---------- importar ---------- */
function ImportModal({ deckId, onClose, onSaved }: { deckId: string; onClose: () => void; onSaved: () => void }) {
  const [deck, setDeck] = useState(deckId);
  const [text, setText] = useState('');
  const { rows, skipped } = parseImport(text);
  const save = async () => {
    if (!rows.length) { toast('Cole pelo menos uma linha com frente e verso.', 'bad'); return false; }
    let sent = 0;
    try {
      // a API aceita até 1000 por vez
      for (; sent < rows.length; sent += 500) {
        await flash.createNotes(rows.slice(sent, sent + 500).map((r) => ({ deckId: deck, type: 'basic' as const, fields: r, tags: [] })));
      }
    } catch (e) {
      fail(e);
      // o que já entrou sai do texto, para tentar de novo sem repetir
      if (sent) { setText(rows.slice(sent).map((r) => [r.front, r.back].map((x) => '"' + x.replace(/"/g, '""') + '"').join('\t')).join('\n')); onSaved(); }
      return false;
    }
    toast(U.plural(rows.length, 'cartão importado.', 'cartões importados.'), 'ok');
    onSaved();
  };
  const file = async () => { const f = await U.pickFile('.txt,.csv,.tsv,text/plain,text/csv'); if (f) setText(f.text); };
  return (
    <Modal title="Importar lista" size="wide" sticky onClose={onClose} actions={[{ label: 'Abrir arquivo', left: true, onClick: () => { file(); return false; } }, { label: 'Cancelar' }, { label: rows.length ? 'Importar ' + rows.length : 'Importar', cls: 'primary', onClick: save }]}>
      <div className="stack">
        <label className="field"><span>Baralho</span><DeckSelect value={deck} onChange={setDeck} /></label>
        <label className="field">
          <span>Um cartão por linha: frente; verso</span>
          <textarea className="input" rows={8} value={text} placeholder={'Prazo do mandado de segurança; 120 dias\nRemédio para direito de locomoção; Habeas corpus'} onChange={(e) => setText(e.target.value)} />
          <small>Também dá para colar duas colunas de uma planilha ou o texto exportado do Anki (&quot;Notas em texto simples&quot;).</small>
        </label>
        {text.trim() && <p className="small" style={{ margin: 0 }}>{U.plural(rows.length, 'cartão reconhecido', 'cartões reconhecidos')}{skipped ? '. ' + U.plural(skipped, 'linha sem verso será ignorada', 'linhas sem verso serão ignoradas') : ''}.</p>}
        {rows.length > 0 && <ul className="list small">{rows.slice(0, 3).map((r, i) => <li key={i}><div className="grow"><strong>{plainText(r.front)}</strong><div className="meta">{plainText(r.back)}</div></div></li>)}</ul>}
      </div>
    </Modal>
  );
}

/* ---------- lista de cartões ---------- */
const SIZE = 50;
const noteTitle = (n: Note) => plainText(n.fields.front || n.fields.text || n.fields.header || '') || (n.type === 'image_occlusion' ? 'Oclusão de imagem' : 'Sem texto');

function Browser({ deckId, onDeck, decks, changes, onChanged, onEdit }: {
  deckId: string; onDeck: (id: string) => void; decks: Deck[]; changes: number; onChanged: () => void; onEdit: (n: Note) => void;
}) {
  const dialogs = useDialogs();
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [state, setState] = useState('');
  const [tag, setTag] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [pages, setPages] = useState(1);
  const [got, setGot] = useState<{ items: Note[]; total: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => { const t = setTimeout(() => { setSearch(q.trim()); setPages(1); }, 300); return () => clearTimeout(t); }, [q]);
  useEffect(() => { flash.tags().then(setTags, () => {}); }, [changes]);
  useEffect(() => {
    let on = true;
    // recarrega todas as páginas abertas, para editar e excluir não perderem o lugar
    Promise.all(Array.from({ length: pages }, (_, page) => flash.notes({ deckId, q: search, tag, state, page, size: SIZE })))
      .then((ps) => { if (on) { setGot({ items: [...new Map(ps.flatMap((p) => p.items).map((n) => [n.id, n])).values()], total: ps[0].total }); setError(''); } }, (e: Error) => { if (on) setError(e.message); });
    return () => { on = false; };
  }, [deckId, search, tag, state, pages, changes]);

  const names = new Map(deckRows(decks).map((r) => [r.deck.id, r.path]));
  const suspend = async (n: Note, suspended: boolean) => {
    try { await Promise.all(n.cards.filter((c) => c.suspended !== suspended).map((c) => flash.patchCard(c.id, { suspended }))); toast(suspended ? 'Suspenso: não aparece mais no estudo.' : 'Reativado.', 'ok'); } catch (e) { fail(e); }
    onChanged();
  };
  const remove = async (n: Note) => {
    if (!await dialogs.confirm('Excluir ' + (n.cards.length > 1 ? 'esta nota e os ' + n.cards.length + ' cartões dela' : 'este cartão') + '? Não dá para desfazer.', { danger: true, ok: 'Excluir' })) return;
    try { await flash.deleteNote(n.id); toast('Excluído.', 'ok'); } catch (e) { fail(e); }
    onChanged();
  };
  const filter = (fn: () => void) => { fn(); setPages(1); };

  return (
    <>
      <div className="fc-filters">
        <input className="input" type="search" value={q} placeholder="Buscar nos cartões" aria-label="Buscar nos cartões" onChange={(e) => setQ(e.target.value)} />
        <DeckSelect value={deckId} empty="Todos os baralhos" onChange={(v) => filter(() => onDeck(v))} />
        <select className="input" value={state} aria-label="Situação" onChange={(e) => filter(() => setState(e.target.value))}>
          <option value="">Qualquer situação</option><option value="new">Novos</option><option value="learning">Aprendendo</option><option value="review">Em revisão</option><option value="suspended">Suspensos</option>
        </select>
        {tags.length > 0 && <select className="input" value={tag} aria-label="Etiqueta" onChange={(e) => filter(() => setTag(e.target.value))}><option value="">Qualquer etiqueta</option>{tags.map((t) => <option key={t}>{t}</option>)}</select>}
      </div>
      <section className="panel">
        {error ? <p className="muted">{error}</p> : !got ? <p className="muted">Carregando...</p> : !got.items.length ? (
          <div className="empty"><h3>Nenhum cartão por aqui</h3><p>{search || state || tag ? 'Mude a busca ou os filtros.' : 'Use "Novo cartão" para criar o primeiro.'}</p></div>
        ) : <>
          <p className="muted small" style={{ marginTop: 0 }}>{U.plural(got.total, 'nota', 'notas')}</p>
          <ul className="list fc-notes">
            {got.items.map((n) => {
              const off = n.cards.length > 0 && n.cards.every((c) => c.suspended);
              const next = n.cards.filter((c) => !c.suspended && c.dueDate).map((c) => c.dueDate!).sort()[0];
              return (
                <li key={n.id}>
                  <button type="button" className="fc-note" onClick={() => onEdit(n)}>
                    <span className="title">{noteTitle(n)}</span>
                    {n.fields.back && <span className="fc-note-back">{plainText(n.fields.back)}</span>}
                    <span className="meta">{[names.get(n.deckId), n.cards.length > 1 ? n.cards.length + ' cartões' : '', next ? 'revisão ' + U.relDay(next) : '', ...n.tags.map((t) => '#' + t)].filter(Boolean).join(' · ')}</span>
                  </button>
                  {off && <span className="chip warn">Suspenso</span>}
                  <button className="btn sm ghost" onClick={() => suspend(n, !off)}>{off ? 'Reativar' : 'Suspender'}</button>
                  <button className="btn sm ghost" aria-label="Excluir" onClick={() => remove(n)}><Icon name="trash" /></button>
                </li>
              );
            })}
          </ul>
          {got.items.length < got.total && <button className="btn" onClick={() => setPages((p) => p + 1)}>Carregar mais</button>}
        </>}
      </section>
    </>
  );
}

/* ---------- números ---------- */
function Numbers() {
  const [deckId, setDeckId] = useState('');
  const [s, setS] = useState<FlashStats | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let on = true;
    flash.stats(deckId).then((r) => { if (on) { setS(r); setError(''); } }, (e: Error) => { if (on) setError(e.message); });
    return () => { on = false; };
  }, [deckId]);
  if (error) return <div className="panel"><p className="muted">{error}</p></div>;
  if (!s) return <p className="muted">Carregando...</p>;
  const day = (d: FlashStats['today']) => d.newCards + d.learning + d.review;
  return (
    <div className="stack">
      <div style={{ maxWidth: 360 }}><DeckSelect value={deckId} empty="Todos os baralhos" onChange={setDeckId} /></div>
      <section className="stat-strip">
        <div className="stat"><span className="label">Respostas hoje</span><span className="value">{day(s.today)}</span><span className="sub">{U.fmtMin(s.today.timeMs / 60000)} de estudo</span></div>
        <div className="stat"><span className="label">Retenção</span><span className="value">{s.retention === null ? '–' : Math.round(s.retention * 100) + '%'}</span><span className="sub">revisões certas em 30 dias</span></div>
        <div className="stat"><span className="label">Dias seguidos</span><span className="value">{s.streak}</span></div>
        <div className="stat"><span className="label">Cartões</span><span className="value">{U.fmtNum(s.cards.total)}</span></div>
      </section>
      <div className="grid cols-2">
        <section className="panel"><div className="panel-head"><h2>Respostas por dia</h2></div>
          <Bars label="Respostas por dia nos últimos 30 dias" maxLabels={8} data={s.history.map((d) => ({ label: U.fmtDateShort(d.date), value: day(d), tipTitle: U.fmtDate(d.date), tip: U.plural(day(d), 'resposta', 'respostas') + ', ' + U.plural(d.again, 'erro', 'erros') }))} />
        </section>
        <section className="panel"><div className="panel-head"><h2>Revisões previstas</h2></div>
          <Bars label="Revisões previstas para os próximos 30 dias" maxLabels={8} data={s.forecast.map((d) => ({ label: U.fmtDateShort(d.date), value: d.reviews, color: 'var(--series-3)', tipTitle: U.fmtDate(d.date), tip: U.plural(d.reviews, 'revisão', 'revisões') }))} />
        </section>
        <section className="panel"><div className="panel-head"><h2>Situação dos cartões</h2></div>
          <Donut label="Situação dos cartões" center={U.fmtNum(s.cards.total)} centerSub="cartões" segments={[
            { label: 'Novos', value: s.cards.newCards, color: 'var(--series-1)' }, { label: 'Aprendendo', value: s.cards.learning, color: 'var(--series-2)' },
            { label: 'Jovens (menos de 21 dias)', value: s.cards.young, color: 'var(--series-3)' }, { label: 'Maduros', value: s.cards.mature, color: 'var(--series-6)' },
            { label: 'Suspensos', value: s.cards.suspended, color: 'var(--muted)' },
          ]} />
        </section>
      </div>
    </div>
  );
}
