'use client';

/* Editor de redação: folha pautada com linhas numeradas, contagem, cronômetro,
   correção por critérios (manual) e correção com IA. Rota /redacoes/[id]. */

import { use, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ESSAY_MODELS, Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { isTmp } from '@/lib/sync';
import { toast } from '@/lib/toast';
import { show } from '@/lib/notify';
import { AI, PROVIDERS } from '@/lib/ai';
import * as U from '@/lib/utils';
import { STATUS, essayStats, fmtScore, scoreOf } from '@/lib/essay';
import type { Essay, EssayAIData, EssayCorrection } from '@/lib/types';
import { useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Modal } from '../ui';

const MODELS = ESSAY_MODELS as Record<string, { label: string; mode: string }>;
const LINE_H = 32; // igual a --line-h da folha no CSS

/* segundos já gastos na redação, contando o trecho em andamento */
function elapsedSec(id: string, l: { running: boolean; startTs: number }) {
  return (Store.essay(id)?.timeSpentSec || 0) + (l.running ? (Date.now() - l.startTs) / 1000 : 0);
}

const keys = new WeakMap<Essay, number>();
let keySeq = 0;
const editorKey = (e: Essay) => { let k = keys.get(e); if (!k) { k = ++keySeq; keys.set(e, k); } return k; };

export function RedacaoEditor({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  useStore();
  if (!Store.loaded || !Store.me) return null;
  const e = Store.essay(id);
  if (!e) {
    return (
      <section className="panel empty">
        <h3>Redação não encontrada</h3>
        <p>Ela pode ter sido excluída.</p>
        <Link className="btn" href="/redacoes">Voltar às redações</Link>
      </section>
    );
  }
  // chave pelo objeto: quando a API confirma a redação nova, o id muda e o editor não pode remontar no meio da digitação
  return <Editor key={editorKey(e)} essay={e} />;
}

function Editor({ essay: e }: { essay: Essay }) {
  const dialogs = useDialogs();
  const router = useRouter();
  const cpl = Store.settings.essayCharsPerLine;
  const [text, setText] = useState(e.text);
  const [title, setTitle] = useState(e.title);
  const [saved, setSaved] = useState('Salvo');
  const [running, setRunning] = useState(false);
  const [startTs, setStartTs] = useState(0);
  const [now, setNow] = useState(0);
  const [modal, setModal] = useState<null | 'theme' | 'correct' | { error: string }>(null);
  const [aiBusy, setAiBusy] = useState(false);
  /* valores mais recentes, lidos ao salvar com atraso e ao sair da tela */
  // redação nova: a URL passa do id provisório para o definitivo assim que a API responde
  useEffect(() => {
    const want = '/redacoes/' + e.id;
    if (!isTmp(e.id) && window.location.pathname !== want) window.history.replaceState(window.history.state, '', want);
  }, [e.id]);
  const live = useRef({ text: e.text, title: e.title, running: false, startTs: 0, warned: false, timer: 0 as unknown as ReturnType<typeof setTimeout> });
  const taRef = useRef<HTMLTextAreaElement>(null);
  const numsRef = useRef<HTMLDivElement>(null);
  const corrRef = useRef<HTMLElement>(null);

  const st = essayStats(text, cpl);
  const over = st.lines > e.maxLines;

  /* ---------- salvar ---------- */
  const flush = () => {
    clearTimeout(live.current.timer);
    Store.updateEssay(e.id, { text: live.current.text, title: live.current.title.trim() || 'Sem título' });
  };
  const scheduleSave = () => {
    setSaved('Salvando...');
    clearTimeout(live.current.timer);
    live.current.timer = setTimeout(() => { flush(); setSaved('Salvo às ' + U.timeNow()); }, 500);
  };

  /* ---------- cronômetro ---------- */
  const elapsedNow = () => elapsedSec(e.id, live.current);
  const stopClock = () => {
    if (!live.current.running) return;
    const sec = Math.round(elapsedNow());
    live.current.running = false;
    setRunning(false);
    Store.updateEssay(e.id, { timeSpentSec: sec }, false);
  };
  const startClock = () => {
    const t = Date.now();
    live.current.running = true; live.current.startTs = t;
    setStartTs(t); setNow(t); setRunning(true);
    taRef.current?.focus();
  };
  useEffect(() => {
    if (!running) return;
    const tick = setInterval(() => {
      setNow(Date.now());
      const ess = Store.essay(e.id);
      if (ess?.timeLimit && !live.current.warned && elapsedNow() >= ess.timeLimit * 60) {
        live.current.warned = true;
        show('Tempo da redação esgotado', 'O tempo de prova acabou. Finalize o texto.', { beep: 'end', silentLog: true });
      }
    }, 500);
    return () => clearInterval(tick);
    // elapsedNow só lê refs e o Store
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, e.id]);

  /* ao sair da tela: guarda o texto e o tempo */
  useEffect(() => {
    const l = live.current;
    return () => {
      clearTimeout(l.timer);
      const patch: Partial<Essay> = { text: l.text, title: l.title.trim() || 'Sem título' };
      if (l.running) patch.timeSpentSec = Math.round(elapsedSec(e.id, l));
      Store.updateEssay(e.id, patch, false);
    };
  }, [e.id]);

  const sec = e.timeSpentSec + (running ? (now - startTs) / 1000 : 0);
  const rem = e.timeLimit * 60 - sec;

  /* ---------- folha: altura e números das linhas ---------- */
  useLayoutEffect(() => {
    const layout = () => {
      const ta = taRef.current, nums = numsRef.current;
      if (!ta || !nums) return;
      ta.style.height = 'auto';
      ta.style.height = Math.max(ta.scrollHeight, LINE_H * e.maxLines) + 'px';
      const n = Math.max(e.maxLines, Math.round(ta.scrollHeight / LINE_H));
      nums.style.top = ta.offsetTop + 'px';
      nums.innerHTML = Array.from({ length: n }, (_, i) => '<div' + (i + 1 > e.maxLines ? ' style="color:var(--bad)"' : '') + '>' + (i + 1) + '</div>').join('');
    };
    layout();
    const late = setTimeout(layout, 300); // depois que a fonte carregar
    window.addEventListener('resize', layout);
    return () => { clearTimeout(late); window.removeEventListener('resize', layout); };
  }, [text, e.maxLines]);

  /* ---------- ações ---------- */
  const syncText = () => { flush(); };
  const toggleDone = () => {
    stopClock();
    Store.updateEssay(e.id, { text, status: e.status === 'rascunho' ? (e.corrections.length ? 'corrigida' : 'concluida') : 'rascunho' });
  };
  const del = async () => {
    if (!(await dialogs.confirm('Excluir esta redação?', { danger: true, ok: 'Excluir' }))) return;
    stopClock();
    clearTimeout(live.current.timer);
    Store.remove('essays', e.id);
    router.push('/redacoes');
  };
  const correctAI = async () => {
    stopClock(); syncText();
    if (!AI.configured()) {
      const go = await dialogs.confirm('Para corrigir com IA, cadastre uma chave de API (Claude, OpenAI ou Gemini) nas configurações. Abrir agora?', { ok: 'Abrir configurações' });
      if (go) router.push('/config/ia');
      return;
    }
    if (!text || text.trim().length < 80) { toast('Escreva um pouco mais antes de pedir a correção.', 'bad'); return; }
    setAiBusy(true);
    try {
      const r = (await AI.correctEssay({ ...e, text }, st.lines)) as EssayAIData;
      const scores = e.criteria.map((c, i) => {
        const found = r.criterios.find((x) => U.slug(x.nome || '') === U.slug(c.name)) || r.criterios[i];
        return { name: c.name, max: c.max, score: U.clamp(Number(found?.nota) || 0, 0, c.max), comment: found?.comentario || '' };
      });
      const prov = PROVIDERS[Store.settings.ai.provider];
      Store.addCorrection(e.id, {
        by: 'IA: ' + (prov ? prov.label : 'IA'), ai: true, mode: MODELS[e.model]?.mode || 'criterios', scores,
        errors: Number(r.erros_lingua) || 0, lines: st.lines || 1, comments: r.comentario_geral || '', aiData: r,
      });
      toast('Correção da IA pronta.', 'ok');
      setTimeout(() => corrRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    } catch (err) {
      console.error(err);
      setModal({ error: (err as Error).message });
    }
    setAiBusy(false);
  };

  const [stLabel, stCls] = STATUS[e.status] || STATUS.rascunho;
  const statCell = (label: string, value: React.ReactNode, sub?: string, color?: string) => (
    <div className="stat">
      <span className="label">{label}</span>
      <span className="value num" style={{ fontSize: 24, color }}>{value}</span>
      {sub && <span className="sub">{sub}</span>}
    </div>
  );

  return (
    <>
      <div className="toolbar no-print">
        <Link className="btn ghost" href="/redacoes"><Icon name="left" />Redações</Link>
        <span className="spacer" />
        <span className={'chip ' + stCls}>{stLabel}</span>
        <span className="muted small">{saved}</span>
      </div>

      <div className="essay-layout">
        <div>
          <div className={'sheet' + (over ? ' over' : '')}>
            <div className="sheet-lines" ref={numsRef} aria-hidden="true" />
            <input className="title-in" aria-label="Título da redação" value={title}
              onChange={(ev) => { setTitle(ev.target.value); live.current.title = ev.target.value; scheduleSave(); }} />
            <textarea ref={taRef} spellCheck aria-label="Texto da redação" placeholder="Comece a escrever aqui..." value={text}
              onChange={(ev) => { setText(ev.target.value); live.current.text = ev.target.value; scheduleSave(); }} />
          </div>
        </div>

        <aside className="stack no-print">
          <section className="panel">
            <div className="panel-head"><h3>Tempo</h3><span className="spacer" /><span className="muted small">{e.timeLimit ? 'Prova: ' + e.timeLimit + ' min' : 'Livre'}</span></div>
            <div className="row between">
              <span className="stat">
                {e.timeLimit ? <>
                  <span className="value num" style={{ color: rem < 0 ? 'var(--bad)' : rem < 300 ? 'var(--warn)' : undefined }}>{(rem < 0 ? '-' : '') + U.fmtClock(Math.abs(rem))}</span>
                  <span className="sub">Usado: {U.fmtClock(sec)}</span>
                </> : <>
                  <span className="value num">{U.fmtClock(sec)}</span>
                  <span className="sub">Tempo de escrita</span>
                </>}
              </span>
              {running
                ? <button className="btn" onClick={stopClock}><Icon name="pause" />Pausar</button>
                : <button className="btn mark" onClick={startClock}><Icon name="play" />{e.timeSpentSec ? 'Continuar' : 'Iniciar'}</button>}
            </div>
          </section>

          <section className="panel">
            <div className="panel-head"><h3>Contagem</h3></div>
            <div className="grid cols-2" style={{ gap: 10 }}>
              {statCell('Linhas', <>{st.lines}<span className="muted" style={{ fontSize: 15 }}>/{e.maxLines}</span></>, undefined, over ? 'var(--bad)' : undefined)}
              {statCell('Palavras', st.words)}
              {statCell('Parágrafos', st.paras)}
              {statCell('Caracteres', st.chars, st.charsNoSpace + ' sem espaços')}
            </div>
            <p className="muted small" style={{ marginBottom: 0 }}>
              Linhas estimadas com {cpl} caracteres por linha, como numa folha de prova manuscrita. Ajuste em <Link href="/config/estudo">Configurações</Link>.
            </p>
          </section>

          <section className="panel">
            <div className="panel-head"><h3>Tema</h3><span className="spacer" /><button className="btn sm ghost" onClick={() => setModal('theme')}>Editar</button></div>
            <div className="theme-box">{e.themeText || <span className="muted">Sem comando cadastrado.</span>}</div>
          </section>

          <section className="panel stack" style={{ gap: 8 }}>
            <button className="btn primary" onClick={toggleDone}><Icon name="check" />{e.status === 'rascunho' ? 'Concluir redação' : 'Voltar para rascunho'}</button>
            <button className="btn" onClick={() => { stopClock(); syncText(); setModal('correct'); }}>Corrigir por critérios</button>
            <button className="btn mark" disabled={aiBusy} onClick={correctAI}>{aiBusy ? 'Corrigindo, aguarde...' : <><Icon name="spark" />Corrigir com IA</>}</button>
            <div className="row">
              <button className="btn sm" onClick={() => U.download(U.slug(title || 'redacao') + '.txt', title + '\n\n' + text, 'text/plain;charset=utf-8')}><Icon name="download" />.txt</button>
              <button className="btn sm" onClick={() => window.print()}><Icon name="print" />Imprimir</button>
              <span style={{ flex: 1 }} />
              <button className="btn sm danger" onClick={del}><Icon name="trash" /><span className="sr-only">Excluir</span></button>
            </div>
          </section>
        </aside>
      </div>

      <section style={{ marginTop: 18 }} ref={corrRef}>
        <Corrections e={e} />
      </section>

      {modal === 'theme' && <ThemeSettingsModal e={e} onClose={() => setModal(null)} onSave={stopClock} />}
      {modal === 'correct' && <CorrectionModal e={e} text={text} onClose={() => setModal(null)} />}
      {modal && typeof modal === 'object' && (
        <Modal title="Não foi possível corrigir com IA" onClose={() => setModal(null)}
          actions={[{ label: 'Abrir configurações', onClick: () => { router.push('/config/ia'); } }, { label: 'Fechar', cls: 'primary' }]}>
          <p>{modal.error}</p>
          <p className="muted small">Confira a chave, o nome do modelo e se a conta do provedor tem créditos. Alguns provedores bloqueiam chamadas feitas direto do navegador.</p>
        </Modal>
      )}
    </>
  );
}

/* ---------- correções salvas ---------- */
function Corrections({ e }: { e: Essay }) {
  const dialogs = useDialogs();
  if (!e.corrections.length) return null;
  const del = async (cid: string) => {
    if (await dialogs.confirm('Excluir esta correção?', { danger: true, ok: 'Excluir' })) Store.removeCorrection(e.id, cid);
  };
  return (
    <>
      <h2 className="section-title">Correções</h2>
      {e.corrections.slice().reverse().map((c) => <CorrectionCard key={c.id} c={c} onDelete={() => del(c.id)} />)}
    </>
  );
}

function CorrectionCard({ c, onDelete }: { c: EssayCorrection; onDelete: () => void }) {
  const s = scoreOf(c);
  const ai = c.aiData;
  const list = (title: string, items?: string[]) => items?.length ? <>
    <h4 style={{ margin: '12px 0 4px' }}>{title}</h4>
    <ul className="small">{items.map((x, i) => <li key={i}>{x}</li>)}</ul>
  </> : null;
  return (
    <article className="correction panel">
      <div className="row between">
        <div>
          <strong>{c.by}</strong>{c.ai && <> <span className="chip primary">IA</span></>}
          <div className="muted small">{U.fmtDateTime(c.createdAt)}</div>
        </div>
        <div className="row">
          <span className="score num">{fmtScore(s.total)}<span className="muted" style={{ fontSize: 16 }}> / {s.max}</span></span>
          <button className="btn sm ghost" aria-label="Excluir correção" onClick={onDelete}><Icon name="trash" /></button>
        </div>
      </div>
      {c.mode === 'cebraspe' && (
        <p className="small muted" style={{ margin: '6px 0' }}>
          Nota de conteúdo {fmtScore(U.sum(c.scores, (x) => x.score))}, {c.errors || 0} erros em {c.lines} linhas. Nota final = NC − 2 × NE ÷ TL.
        </p>
      )}
      <div className="table-wrap" style={{ margin: '10px 0' }}>
        <table className="table">
          <thead><tr><th>Critério</th><th className="r">Nota</th><th>Comentário</th></tr></thead>
          <tbody>
            {c.scores.map((x, i) => (
              <tr key={i}><td>{x.name}</td><td className="r num nowrap">{fmtScore(Number(x.score))} / {x.max}</td><td className="small">{x.comment || ''}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {c.comments && <p className="ai-text">{c.comments}</p>}
      {ai && <>
        {list('Pontos fortes', ai.pontos_fortes)}
        {list('O que melhorar', ai.pontos_a_melhorar)}
        {ai.lista_erros?.length ? <>
          <h4 style={{ margin: '12px 0 4px' }}>Erros de língua</h4>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Trecho</th><th>Correção</th><th>Tipo</th></tr></thead>
              <tbody>{ai.lista_erros.map((x, i) => <tr key={i}><td className="small">{x.trecho}</td><td className="small">{x.correcao}</td><td className="small">{x.tipo}</td></tr>)}</tbody>
            </table>
          </div>
        </> : null}
        {ai.sugestao_reescrita && <>
          <h4 style={{ margin: '12px 0 4px' }}>Sugestão de reescrita</h4>
          <div className="theme-box">{ai.sugestao_reescrita}</div>
        </>}
      </>}
    </article>
  );
}

/* ---------- tema, limite de linhas e tempo ---------- */
function ThemeSettingsModal({ e, onClose, onSave }: { e: Essay; onClose: () => void; onSave: () => void }) {
  const [themeText, setThemeText] = useState(e.themeText);
  const [maxLines, setMaxLines] = useState(String(e.maxLines));
  const [timeLimit, setTimeLimit] = useState(String(e.timeLimit || 0));
  return (
    <Modal title="Tema e configurações" size="wide" onClose={onClose}
      actions={[{ label: 'Cancelar' }, {
        label: 'Salvar', cls: 'primary', onClick: () => {
          onSave();
          Store.updateEssay(e.id, { themeText, maxLines: Number(maxLines) || 30, timeLimit: Number(timeLimit) || 0 });
        },
      }]}>
      <form className="form-grid" onSubmit={(ev) => ev.preventDefault()}>
        <label className="field full"><span>Comando da questão</span><textarea className="input" rows={8} value={themeText} onChange={(ev) => setThemeText(ev.target.value)} /></label>
        <label className="field"><span>Limite de linhas</span><input className="input num" type="number" min="5" value={maxLines} onChange={(ev) => setMaxLines(ev.target.value)} /></label>
        <label className="field"><span>Tempo de prova (min)</span><input className="input num" type="number" min="0" value={timeLimit} onChange={(ev) => setTimeLimit(ev.target.value)} /></label>
      </form>
    </Modal>
  );
}

/* ---------- correção manual por critérios ---------- */
function CorrectionModal({ e, text, onClose }: { e: Essay; text: string; onClose: () => void }) {
  const lines = essayStats(text, Store.settings.essayCharsPerLine).lines;
  const mode = MODELS[e.model]?.mode || 'criterios';
  const [by, setBy] = useState(Store.me!.name);
  const [crit, setCrit] = useState(() => e.criteria.map((c) => ({ name: c.name, max: String(c.max), score: '' })));
  const [errors, setErrors] = useState('0');
  const [tl, setTl] = useState(String(Math.max(1, lines)));
  const [comments, setComments] = useState('');
  const setC = (i: number, patch: Partial<(typeof crit)[number]>) => setCrit((o) => o.map((c, j) => (j === i ? { ...c, ...patch } : c)));

  const scores = crit.map((c, i) => {
    const max = Number(c.max) || 0;
    return { name: c.name.trim() || e.criteria[i].name, max, score: U.clamp(Number(c.score) || 0, 0, max) };
  });
  const total = scoreOf({ scores, mode, errors: Number(errors) || 0, lines: Number(tl) || 0 });

  const save = () => {
    Store.updateEssay(e.id, { criteria: scores.map((s) => ({ name: s.name, max: s.max })) }, false);
    Store.addCorrection(e.id, { by: by.trim() || 'Você', ai: false, mode, scores, errors: Number(errors) || 0, lines: Number(tl) || lines, comments: comments.trim() });
    toast('Correção salva.', 'ok');
  };

  return (
    <Modal title="Corrigir por critérios" size="wide" onClose={onClose}
      actions={[{ label: 'Cancelar' }, { label: 'Salvar correção', cls: 'primary', onClick: save }]}>
      <form className="stack" onSubmit={(ev) => ev.preventDefault()}>
        <label className="field"><span>Quem está corrigindo</span>
          <input className="input" list="corrNames" value={by} onChange={(ev) => setBy(ev.target.value)} />
          <datalist id="corrNames">
            <option value={Store.me.name} />
            <option value="Professor" />
          </datalist>
          <small>Outra pessoa pode corrigir a sua redação: é só trocar o nome.</small>
        </label>
        <div>
          <div className="row between small" style={{ fontWeight: 700, color: 'var(--ink-2)', marginBottom: 4 }}><span>Critério e nota máxima</span><span>Nota</span></div>
          {crit.map((c, i) => (
            <div key={i} className="crit-row">
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <input className="input" aria-label="Nome do critério" value={c.name} onChange={(ev) => setC(i, { name: ev.target.value })} />
                <input className="input num" style={{ width: 80 }} type="number" step="0.01" min="0" aria-label="Nota máxima" value={c.max} onChange={(ev) => setC(i, { max: ev.target.value })} />
              </div>
              <input className="input num" type="number" step="0.01" min="0" aria-label={'Nota em ' + c.name} value={c.score} onChange={(ev) => setC(i, { score: ev.target.value })} />
            </div>
          ))}
        </div>
        {mode === 'cebraspe' && (
          <div className="form-grid">
            <label className="field"><span>Erros de língua (NE)</span><input className="input num" type="number" min="0" value={errors} onChange={(ev) => setErrors(ev.target.value)} /></label>
            <label className="field"><span>Linhas escritas (TL)</span><input className="input num" type="number" min="1" value={tl} onChange={(ev) => setTl(ev.target.value)} /></label>
          </div>
        )}
        <label className="field"><span>Comentários</span>
          <textarea className="input" rows={4} value={comments} placeholder="O que ficou bom, o que faltou abordar, erros recorrentes" onChange={(ev) => setComments(ev.target.value)} />
        </label>
        <div className="stat"><span className="label">Nota final</span><span className="value">{fmtScore(total.total)} / {total.max}</span></div>
      </form>
    </Modal>
  );
}
