'use client';

/* Estudo de um baralho. A API manda o cartão da vez e os intervalos de cada botão;
   aqui ficam só a virada do cartão e o envio da resposta.
   No celular ocupa a tela inteira, com os botões ao alcance do polegar. */

import { use, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ApiError } from '@/lib/api';
import { flash, useDecks, type Rating, type Study, type StudyCard } from '@/lib/flashcards';
import { compareTyped, type DiffPart } from '@/lib/flashText';
import { Store } from '@/lib/store';
import { toast } from '@/lib/toast';
import { useStore } from '@/lib/useStore';
import * as U from '@/lib/utils';
import { NoteEditor } from '../flash/Editor';
import { OcclusionView, Rich } from '../flash/Content';
import { Icon } from '../Icon';
import { Popover } from '../ui';

export const FLAGS = [
  { name: 'Sem marcador', color: 'var(--line-strong)' }, { name: 'Vermelho', color: 'var(--series-8)' }, { name: 'Laranja', color: 'var(--series-2)' },
  { name: 'Verde', color: 'var(--series-3)' }, { name: 'Azul', color: 'var(--series-1)' }, { name: 'Rosa', color: 'var(--series-5)' },
  { name: 'Amarelo', color: 'var(--series-4)' }, { name: 'Roxo', color: 'var(--series-7)' },
];
const RATING_CLS = ['', 'again', 'hard', 'good', 'easy'];
/* toque duplo em "Mostrar resposta" não pode cair num botão de resposta */
const REVEAL_GUARD_MS = 300;

export function FlashStudy({ params }: { params: Promise<{ id: string }> }) {
  useStore();
  const { id } = use(params);
  if (!Store.loaded || !Store.me) return null;
  return <Session key={id} deckId={id} />;
}

function Session({ deckId }: { deckId: string }) {
  const decks = useDecks();
  const deck = decks.list?.find((d) => d.id === deckId);
  const [study, setStudy] = useState<Study | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [done, setDone] = useState(0);
  const [turn, setTurn] = useState(0); // muda a cada cartão mostrado, para começar sempre pela frente
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const closeMenu = useCallback(() => setMenu(null), []);
  const closeEditor = useCallback(() => setEditing(null), []);

  const show = useCallback((s: Study) => { setStudy(s); setTurn((t) => t + 1); setError(''); }, []);
  const load = useCallback(() => flash.study(deckId).then(show, (e: Error) => setError(e.message)), [deckId, show]);
  useEffect(() => { load(); }, [load]);

  /* uma ação por vez; conflito (409) quer dizer que a fila mudou: busca de novo */
  const run = async (fn: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    try { await fn(); } catch (e) {
      toast((e as Error).message, 'bad');
      if (e instanceof ApiError && (e.status === 409 || e.status === 404)) await load();
    } finally { lock.current = false; setBusy(false); }
  };

  const card = study?.card || null;
  const answer = (rating: Rating, ms: number) => run(async () => {
    const r = await flash.answer(card!, rating, ms, deckId);
    if (r.leech) toast('Cartão difícil: você já errou várias vezes. Vale reescrevê-lo ou dividi-lo.', 'mark');
    setDone((n) => n + 1);
    show(r.next);
  });
  const undo = () => run(async () => { show(await flash.undo(deckId)); setDone((n) => Math.max(0, n - 1)); });
  const patch = (p: { suspended?: boolean; buried?: boolean }, msg: string) => run(async () => {
    await flash.patchCard(card!.id, p);
    toast(msg, 'ok');
    await load();
  });
  const setFlag = (flag: number) => run(async () => {
    await flash.patchCard(card!.id, { flag });
    setStudy((s) => (s?.card ? { ...s, card: { ...s.card, flag } } : s));
  });

  const undoRef = useRef(undo);
  useEffect(() => { undoRef.current = undo; });
  const canUndo = !!study?.canUndo;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== 'z' || e.altKey || e.shiftKey || typing(e) || !canUndo) return;
      e.preventDefault();
      undoRef.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [canUndo]);

  const left = study ? study.counts.newCards + study.counts.learning + study.counts.review : 0;

  return (
    <div className="fc-study">
      <header className="fc-study-head">
        <Link className="icon-btn" href="/revisoes/flashcards" aria-label="Voltar aos baralhos"><Icon name="left" /></Link>
        <div className="fc-study-title">
          <strong>{deck?.name || 'Flashcards'}</strong>
          {study && <CountsView study={study} />}
        </div>
        <button className="icon-btn" type="button" aria-label="Desfazer a última resposta" title="Desfazer (Z)" disabled={busy || !canUndo} onClick={undo}><Icon name="undo" /></button>
        <button className="icon-btn" type="button" aria-label="Ações do cartão" aria-haspopup="true" disabled={busy || !card} onClick={(e) => setMenu(e.currentTarget)}><Icon name="more" /></button>
      </header>
      <div className="fc-progress" role="progressbar" aria-label="Progresso desta sessão" aria-valuemin={0} aria-valuemax={100} aria-valuenow={U.pct(done, done + left)}>
        <i style={{ width: U.pct(done, done + left) + '%' }} />
      </div>

      {error && !study ? (
        <div className="fc-end"><h2>Não deu para abrir o baralho</h2><p>{error}</p><button className="btn primary lg" onClick={() => load()}>Tentar de novo</button></div>
      ) : !study ? (
        <div className="fc-end"><p className="muted">Buscando o próximo cartão...</p></div>
      ) : card ? (
        <CardStage key={turn} card={card} busy={busy} onAnswer={answer} />
      ) : (
        <Finished study={study} deckId={deckId} done={done} empty={deck?.totalCards === 0} run={run} reload={load} />
      )}

      {menu && card && (
        <Popover anchor={menu} onClose={closeMenu}>
          <div className="pop-title">Marcador</div>
          <div className="fc-flags">
            {FLAGS.map((f, i) => (
              <button key={i} type="button" className={card.flag === i ? 'on' : ''} aria-label={f.name} aria-pressed={card.flag === i} title={f.name} onClick={() => { closeMenu(); setFlag(i); }}>
                <i style={i ? { background: f.color } : { border: '2px solid ' + f.color }} />
              </button>
            ))}
          </div>
          <hr />
          <button className="pop-item" onClick={() => { closeMenu(); setEditing(card.noteId); }}>Editar cartão</button>
          <button className="pop-item" onClick={() => { closeMenu(); patch({ buried: true }, 'Cartão escondido até amanhã.'); }}>Esconder até amanhã</button>
          <button className="pop-item" onClick={() => { closeMenu(); patch({ suspended: true }, 'Cartão suspenso. Reative em Flashcards > Cartões.'); }}>Suspender cartão</button>
        </Popover>
      )}
      {editing && <NoteEditor noteId={editing} deckId={deckId} onClose={closeEditor} onSaved={load} />}
    </div>
  );
}

const typing = (e: KeyboardEvent) => {
  const t = e.target as HTMLElement;
  return !!t.closest?.('input, textarea, select, [contenteditable]') || !!document.querySelector('.modal-backdrop, .popover');
};

function CountsView({ study }: { study: Study }) {
  const c = study.counts, q = study.card?.queue;
  return (
    <span className="fc-counts num">
      <span className={'new' + (q === 'new' ? ' on' : '')} title="Novos"><span className="sr-only">Novos: </span>{c.newCards}</span>
      <span className={'learn' + (q === 'learning' ? ' on' : '')} title="Aprendendo"><span className="sr-only">Aprendendo: </span>{c.learning}</span>
      <span className={'rev' + (q === 'review' ? ' on' : '')} title="Para revisar"><span className="sr-only">Para revisar: </span>{c.review}</span>
    </span>
  );
}

/* ---------- o cartão ---------- */
function CardStage({ card, busy, onAnswer }: { card: StudyCard; busy: boolean; onAnswer: (r: Rating, ms: number) => void }) {
  const [revealed, setRevealed] = useState(false);
  const [typed, setTyped] = useState('');
  const started = useRef(0);
  const shownAt = useRef(0);
  const stage = useRef<HTMLDivElement>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  useEffect(() => { started.current = Date.now(); }, []);

  const reveal = () => {
    if (revealed) return;
    shownAt.current = Date.now();
    (document.activeElement as HTMLElement | null)?.blur(); // fecha o teclado do celular
    setRevealed(true);
  };
  const rate = (r: Rating) => {
    if (!revealed || busy || Date.now() - shownAt.current < REVEAL_GUARD_MS) return;
    onAnswer(r, shownAt.current - started.current);
  };

  // pergunta comprida: a resposta aparece abaixo da dobra, então rola até ela
  useEffect(() => {
    const box = stage.current, a = answerRef.current;
    if (!revealed || !box || !a) return;
    const b = box.getBoundingClientRect(), r = a.getBoundingClientRect();
    if (r.top > b.top + b.height * 0.6) box.scrollTo({ top: box.scrollTop + r.top - b.top - 24, behavior: 'smooth' });
  }, [revealed]);

  const keys = useRef({ reveal, rate });
  useEffect(() => { keys.current = { reveal, rate }; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      const go = e.key === ' ' || e.key === 'Enter';
      if (go && (e.target as HTMLElement).closest?.('button, a, audio')) return; // o próprio botão responde
      if (go) { e.preventDefault(); if (stage.current?.dataset.revealed) keys.current.rate(3); else keys.current.reveal(); }
      else if (/^[1-4]$/.test(e.key)) keys.current.rate(Number(e.key) as Rating);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const cloze = card.type === 'cloze';
  const diff = revealed && card.typeAnswer !== null && typed.trim() ? compareTyped(typed, card.typeAnswer) : null;

  return (
    <>
      <div ref={stage} className="fc-stage" data-revealed={revealed || undefined}>
        <article className="fc-card" onClick={revealed ? undefined : (e) => { if (!(e.target as HTMLElement).closest('input, a, audio, button')) reveal(); }}>
          <div className="fc-card-top">
            <span className={'fc-kind ' + card.queue}>{card.queue === 'new' ? 'Novo' : card.queue === 'learning' ? 'Aprendendo' : 'Revisão'}</span>
            {card.tags.slice(0, 4).map((t) => <span key={t} className="muted small">#{t}</span>)}
            {card.flag > 0 && <span className="fc-flag" style={{ color: FLAGS[card.flag].color }} title={'Marcador: ' + FLAGS[card.flag].name}><Icon name="flag" /></span>}
          </div>
          <div className="fc-faces" aria-live="polite">
            {!(cloze && revealed) && <Rich segments={card.question} />}
            {card.image && <OcclusionView image={card.image} revealed={revealed} />}
            {card.typeAnswer !== null && !revealed && (
              <form className="fc-type" onSubmit={(e) => { e.preventDefault(); reveal(); }}>
                <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Sua resposta" placeholder="Digite a resposta"
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} enterKeyHint="done" />
              </form>
            )}
            {/* oclusão sem nome na área: a resposta é a própria imagem */}
            {revealed && (card.answer.length > 0 || card.extra) && (
              <div ref={answerRef} className={'fc-answer' + (cloze ? ' cloze' : '')}>
                {diff && (
                  <div className={'fc-diff ' + (diff.ok ? 'ok' : 'bad')}>
                    <span className="small">{diff.ok ? 'Você acertou' : 'Você digitou'}</span>
                    <p><Diff parts={diff.typed} cls="extra" /></p>
                  </div>
                )}
                {diff && !diff.ok ? <p className="fc-expected"><Diff parts={diff.expected} cls="missing" /></p> : <Rich segments={card.answer} />}
                {card.extra && <div className="fc-extra"><Rich segments={[{ text: card.extra, cloze: false }]} /></div>}
              </div>
            )}
          </div>
        </article>
      </div>
      <footer className="fc-actions">
        {!revealed ? (
          <button className="btn mark fc-reveal" type="button" onClick={reveal}>Mostrar resposta</button>
        ) : (
          <div className="fc-ratings" role="group" aria-label="Como você se saiu?">
            {card.buttons.map((b) => (
              <button key={b.rating} type="button" className={'fc-rate ' + RATING_CLS[b.rating]} aria-disabled={busy} onClick={() => rate(b.rating)}>
                <strong>{b.name}</strong><span className="num">{b.label}</span>
              </button>
            ))}
          </div>
        )}
        <p className="fc-keys">{revealed ? 'Teclas 1 a 4 respondem; espaço responde Bom; Z desfaz' : 'Espaço mostra a resposta'}</p>
      </footer>
    </>
  );
}

function Diff({ parts, cls }: { parts: DiffPart[]; cls: string }) {
  return parts.map((p, i) => (p.ok ? <span key={i}>{p.text}</span> : <span key={i} className={cls}>{p.text}</span>));
}

/* ---------- sem cartão agora ---------- */
function Finished({ study, deckId, done, empty, run, reload }: {
  study: Study; deckId: string; done: number; empty: boolean; run: (fn: () => Promise<void>) => Promise<void>; reload: () => Promise<void>;
}) {
  const at = study.nextLearningAt;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!at) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    // a API adianta etapas que vencem em até 20 min; volta a perguntar perto da hora
    const wake = setTimeout(reload, Math.min(2 ** 31 - 1, Math.max(5000, at - Date.now() - 19 * 60000)));
    return () => { clearInterval(tick); clearTimeout(wake); };
  }, [at, reload]);

  if (empty) {
    return (
      <div className="fc-end">
        <h2>Este baralho está vazio</h2>
        <p>Crie o primeiro cartão para começar a estudar.</p>
        <Link className="btn primary lg" href="/revisoes/flashcards">Voltar e criar cartões</Link>
      </div>
    );
  }
  if (!study.finished && at) {
    return (
      <div className="fc-end">
        <h2>Uma pausa até o próximo cartão</h2>
        <p>Os cartões que você está aprendendo voltam em <strong className="num">{U.fmtClock((at - now) / 1000)}</strong>. Pode sair: eles ficam guardados.</p>
        <Link className="btn primary lg" href="/revisoes/flashcards">Voltar aos baralhos</Link>
      </div>
    );
  }
  const more = (fn: () => Promise<unknown>) => () => run(async () => { await fn(); await reload(); });
  return (
    <div className="fc-end">
      <h2><span className="hl">Baralho em dia</span></h2>
      <p>{done ? 'Você respondeu ' + U.plural(done, 'cartão', 'cartões') + ' nesta sessão. ' : ''}Por hoje é só: os próximos aparecem no dia certo.</p>
      <Link className="btn primary lg" href="/revisoes/flashcards">Voltar aos baralhos</Link>
      <div className="fc-more">
        <span className="muted small">Quer continuar?</span>
        <button className="btn sm" onClick={more(() => flash.extend(deckId, { newCards: 10 }))}>Mais 10 novos hoje</button>
        <button className="btn sm" onClick={more(() => flash.extend(deckId, { reviews: 50 }))}>Mais 50 revisões hoje</button>
        <button className="btn sm" onClick={more(() => flash.unbury(deckId))}>Mostrar os escondidos</button>
      </div>
    </div>
  );
}
