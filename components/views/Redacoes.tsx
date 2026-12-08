'use client';

/* Redações: lista das redações e banco de temas. O editor fica em RedacaoEditor.tsx (/redacoes/[id]). */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ESSAY_MODELS, Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import { STATUS, essayStats, fmtScore, scoreOf } from '@/lib/essay';
import type { EssayTheme } from '@/lib/types';
import { useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Modal } from '../ui';
import { Line } from '../charts';

type Tab = 'minhas' | 'temas';
const memo = { tab: 'minhas' as Tab }; // aba lembrada ao trocar de tela
const MODELS = ESSAY_MODELS as Record<string, { label: string; mode: string; criteria: { name: string; max: number }[] }>;

export function Redacoes() {
  useStore();
  const dialogs = useDialogs();
  const [tab, setTab] = useState<Tab>(memo.tab);
  const [newFor, setNewFor] = useState<{ theme: EssayTheme | null } | null>(null);
  const [themeEdit, setThemeEdit] = useState<{ t: EssayTheme | null } | null>(null);
  useEffect(() => { memo.tab = tab; }, [tab]);

  if (!Store.loaded || !Store.me) return null;
  const d = Store.d;

  const delTheme = async (id: string) => {
    if (await dialogs.confirm('Excluir este tema do banco?', { danger: true, ok: 'Excluir' })) Store.remove('essayThemes', id);
  };
  const delEssay = async (id: string) => {
    if (await dialogs.confirm('Excluir esta redação e as correções dela?', { danger: true, ok: 'Excluir' })) Store.remove('essays', id);
  };

  return (
    <>
      <div className="toolbar">
        <div className="seg">
          <button className={tab === 'minhas' ? 'on' : ''} onClick={() => setTab('minhas')}>Minhas redações ({d.essays.length})</button>
          <button className={tab === 'temas' ? 'on' : ''} onClick={() => setTab('temas')}>Banco de temas ({d.essayThemes.length})</button>
        </div>
        <span className="spacer" />
        {tab === 'temas' && <button className="btn" onClick={() => setThemeEdit({ t: null })}><Icon name="plus" />Novo tema</button>}
        <button className="btn primary" onClick={() => setNewFor({ theme: null })}><Icon name="redacao" />Nova redação</button>
      </div>

      {tab === 'temas' ? (
        d.essayThemes.length ? (
          <div className="grid cols-2">
            {d.essayThemes.map((t) => (
              <section key={t.id} className="panel">
                <div className="panel-head"><h3>{t.title}</h3><span className="spacer" />{t.custom && <span className="chip">seu tema</span>}</div>
                <p className="small" style={{ marginTop: 0, color: 'var(--ink-2)' }}>{t.text}</p>
                <div className="row">
                  <button className="btn sm mark" onClick={() => setNewFor({ theme: t })}><Icon name="edit" />Escrever sobre este tema</button>
                  <span className="spacer" style={{ flex: 1 }} />
                  <button className="btn sm ghost" aria-label="Editar tema" onClick={() => setThemeEdit({ t })}><Icon name="edit" /></button>
                  <button className="btn sm ghost" aria-label="Excluir tema" onClick={() => delTheme(t.id)}><Icon name="trash" /></button>
                </div>
              </section>
            ))}
          </div>
        ) : (
          <section className="panel empty"><h3>Banco de temas vazio</h3><p>Cadastre temas de provas anteriores da sua banca para treinar.</p></section>
        )
      ) : <EssayList onNew={() => setNewFor({ theme: null })} onDelete={delEssay} />}

      {newFor && <NewEssayModal theme={newFor.theme} onClose={() => setNewFor(null)} />}
      {themeEdit && <ThemeModal t={themeEdit.t} onClose={() => setThemeEdit(null)} />}
    </>
  );
}

function EssayList({ onNew, onDelete }: { onNew: () => void; onDelete: (id: string) => void }) {
  const d = Store.d;
  const list = d.essays.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  const cpl = d.settings.essayCharsPerLine;
  if (!list.length) {
    return (
      <section className="panel empty">
        <h3>Escreva sua primeira redação</h3>
        <p>Escolha um tema do banco ou cole o comando da sua prova. A folha tem linhas numeradas, contador de linhas e cronômetro, e você pode corrigir por critérios ou com IA.</p>
        <button className="btn primary" onClick={onNew}>Nova redação</button>
      </section>
    );
  }
  const scores = list.filter((e) => e.corrections?.length).map((e) => {
    const s = scoreOf(e.corrections[e.corrections.length - 1]);
    return { e, pct: s.max ? Math.round((s.total / s.max) * 100) : 0 };
  });

  return (
    <>
      {scores.length > 1 && (
        <section className="panel" style={{ marginBottom: 16 }}>
          <div className="panel-head"><h2>Evolução das notas (% da nota máxima)</h2></div>
          <Line
            points={scores.slice().reverse().map((s) => ({ label: U.fmtDateShort(U.toISO(new Date(s.e.updatedAt))), tipTitle: s.e.title, value: s.pct, tip: s.pct + '% da nota máxima' }))}
            max={100} fmt={(v) => Math.round(v) + '%'} color="var(--series-7)" height={180} label="Evolução das notas"
          />
        </section>
      )}
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Redação</th><th>Situação</th><th className="r">Linhas</th><th className="r">Tempo</th><th className="r">Última nota</th><th>Atualizada</th><th /></tr></thead>
          <tbody>
            {list.map((e) => {
              const st = essayStats(e.text, cpl);
              const c = e.corrections?.[e.corrections.length - 1];
              const sc = c && scoreOf(c);
              const [stLabel, stCls] = STATUS[e.status] || STATUS.rascunho;
              return (
                <tr key={e.id}>
                  <td>
                    <Link href={'/redacoes/' + e.id} style={{ fontWeight: 700, color: 'var(--ink)' }}>{e.title || 'Sem título'}</Link><br />
                    <span className="muted small">{MODELS[e.model]?.label || ''}</span>
                  </td>
                  <td><span className={'chip ' + stCls}>{stLabel}</span></td>
                  <td className="r num" style={st.lines > e.maxLines ? { color: 'var(--bad)' } : undefined}>{st.lines}/{e.maxLines}</td>
                  <td className="r num">{U.fmtClock(e.timeSpentSec || 0)}</td>
                  <td className="r num">
                    {sc ? <>{fmtScore(sc.total)} / {sc.max}{c.ai && <> <span className="chip primary">IA</span></>}</> : <span className="muted">–</span>}
                  </td>
                  <td className="small">{U.fmtDateTime(e.updatedAt || e.createdAt)}</td>
                  <td className="r nowrap">
                    <Link className="btn sm" href={'/redacoes/' + e.id}>Abrir</Link>
                    <button className="btn sm ghost" aria-label="Excluir" onClick={() => onDelete(e.id)}><Icon name="trash" /></button>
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

function ThemeModal({ t, onClose }: { t: EssayTheme | null; onClose: () => void }) {
  const [title, setTitle] = useState(t?.title || '');
  const [text, setText] = useState(t?.text || '');
  return (
    <Modal title={t ? 'Editar tema' : 'Novo tema'} size="wide" onClose={onClose}
      actions={[{ label: 'Cancelar' }, {
        label: 'Salvar tema', cls: 'primary', onClick: () => {
          if (!title.trim()) { toast('Dê um título ao tema.', 'bad'); return false; }
          Store.upsert('essayThemes', { ...(t ? { id: t.id } : { custom: true }), title: title.trim(), text: text.trim() });
        },
      }]}>
      <form className="stack" onSubmit={(e) => e.preventDefault()}>
        <label className="field"><span>Título</span><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label className="field"><span>Comando da questão</span>
          <textarea className="input" rows={8} value={text} placeholder="Cole aqui a proposta, os textos motivadores e os aspectos que devem ser abordados." onChange={(e) => setText(e.target.value)} />
        </label>
      </form>
    </Modal>
  );
}

function NewEssayModal({ theme, onClose }: { theme: EssayTheme | null; onClose: () => void }) {
  const router = useRouter();
  const plan = Store.plan();
  const [f, setF] = useState(() => ({
    themeId: theme?.id || '', title: theme?.title || '', themeText: theme?.text || '',
    model: plan && /cebraspe|cespe/i.test(plan.banca) ? 'cebraspe' : 'generico', maxLines: '30', timeLimit: '60',
  }));
  const set = (patch: Partial<typeof f>) => setF((o) => ({ ...o, ...patch }));
  const pickTheme = (id: string) => {
    const t = Store.d.essayThemes.find((x) => x.id === id);
    set(t ? { themeId: id, title: t.title, themeText: t.text } : { themeId: id });
  };

  const start = () => {
    const model = MODELS[f.model];
    const e = Store.upsert('essays', {
      title: f.title.trim() || 'Redação de ' + U.fmtDate(U.today()), themeId: f.themeId, themeText: f.themeText.trim(), model: f.model,
      criteria: U.clone(model.criteria), maxLines: Number(f.maxLines) || 30, timeLimit: Number(f.timeLimit) || 0,
      text: '', status: 'rascunho', timeSpentSec: 0, corrections: [], updatedAt: Date.now(),
    });
    router.push('/redacoes/' + e.id);
  };

  return (
    <Modal title="Nova redação" size="wide" onClose={onClose}
      actions={[{ label: 'Cancelar' }, { label: 'Começar a escrever', cls: 'primary', onClick: start }]}>
      <form className="form-grid" onSubmit={(e) => e.preventDefault()}>
        <label className="field full"><span>Tema do banco</span>
          <select className="input" value={f.themeId} onChange={(e) => pickTheme(e.target.value)}>
            <option value="">Escrever o comando abaixo</option>
            {Store.d.essayThemes.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </label>
        <label className="field full"><span>Título</span><input className="input" value={f.title} placeholder="Ex.: Discursiva PF 2021" onChange={(e) => set({ title: e.target.value })} /></label>
        <label className="field full"><span>Comando da questão</span><textarea className="input" rows={5} value={f.themeText} onChange={(e) => set({ themeText: e.target.value })} /></label>
        <label className="field"><span>Modelo de correção</span>
          <select className="input" value={f.model} onChange={(e) => set({ model: e.target.value })}>
            {Object.keys(MODELS).map((k) => <option key={k} value={k}>{MODELS[k].label}</option>)}
          </select>
          <small>Os critérios e notas máximas podem ser ajustados na redação.</small>
        </label>
        <label className="field"><span>Limite de linhas</span><input className="input num" type="number" min="5" value={f.maxLines} onChange={(e) => set({ maxLines: e.target.value })} /></label>
        <label className="field"><span>Tempo de prova (min)</span>
          <input className="input num" type="number" min="0" value={f.timeLimit} onChange={(e) => set({ timeLimit: e.target.value })} />
          <small>0 para não usar cronômetro regressivo.</small>
        </label>
      </form>
    </Modal>
  );
}
