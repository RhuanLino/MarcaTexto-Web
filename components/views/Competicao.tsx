'use client';

/* Competição entre contas: desafios com ranking (calculado pela API a partir
   das sessões de cada participante), seus números e conquistas.
   Os rivais são outras contas, convidadas pelo e-mail ao criar o desafio. */

import { useEffect, useState } from 'react';
import { Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { Challenges, useChallenges, type ChallengeView } from '@/lib/challenges';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import type { ChallengeMetric } from '@/lib/types';
import { useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Avatar, Modal } from '../ui';

type Period = 'hoje' | 'semana' | 'mes' | 'total';
const PERIODS: [Period, string][] = [['hoje', 'Hoje'], ['semana', 'Semana'], ['mes', 'Mês'], ['total', 'Total']];

export const METRICS: Record<ChallengeMetric, { label: string; fmt: (v: number | null) => string }> = {
  minutes: { label: 'Horas', fmt: (v) => U.fmtMin(v || 0) },
  questions: { label: 'Questões', fmt: (v) => U.fmtNum(v || 0) },
  accuracy: { label: 'Acertos', fmt: (v) => (v === null ? '–' : Math.round(v) + '%') },
  days: { label: 'Dias estudados', fmt: (v) => U.plural(v || 0, 'dia', 'dias') },
  sessions: { label: 'Sessões', fmt: (v) => U.fmtNum(v || 0) },
};
const METRIC_KEYS = Object.keys(METRICS) as ChallengeMetric[];

/* filtro lembrado ao trocar de tela */
const memo: { period: Period } = { period: 'semana' };

function rangeFor(p: Period): [string, string] {
  const t = U.today();
  if (p === 'hoje') return [t, t];
  if (p === 'semana') return [U.weekStart(t), t];
  if (p === 'mes') return [U.monthStart(t), t];
  return ['0000-01-01', t];
}

export function Competicao() {
  useStore();
  const ch = useChallenges(true);
  const [period, setPeriod] = useState<Period>(memo.period);
  const [newChallenge, setNewChallenge] = useState(false);
  useEffect(() => { memo.period = period; }, [period]);

  if (!Store.loaded || !Store.me) return null;
  const [from, to] = rangeFor(period);
  const t = Store.totals(Store.sessions({ from, to }));
  const ach = Store.achievements();
  const list = (ch.list || []).slice().sort((a, b) => b.end.localeCompare(a.end));

  return (
    <>
      <div className="toolbar">
        <div className="seg">{PERIODS.map(([v, l]) => <button key={v} className={period === v ? 'on' : ''} onClick={() => setPeriod(v)}>{l}</button>)}</div>
        <span className="spacer" />
        <button className="btn" disabled={ch.loading} onClick={() => Challenges.load(true)}>{ch.loading ? 'Atualizando...' : 'Atualizar ranking'}</button>
        <button className="btn primary" onClick={() => setNewChallenge(true)}><Icon name="plus" />Novo desafio</button>
      </div>

      <section className="stat-strip" style={{ marginBottom: 16 }}>
        <div className="stat"><span className="label">Tempo estudado</span><span className="value">{U.fmtMin(t.minutes)}</span><span className="sub">{U.plural(t.sessions, 'sessão', 'sessões')}</span></div>
        <div className="stat"><span className="label">Questões</span><span className="value">{U.fmtNum(t.questions)}</span><span className="sub">{t.right} certas, {t.wrong} erradas</span></div>
        <div className="stat"><span className="label">Acertos</span><span className="value">{t.accuracy === null ? '–' : t.accuracy + '%'}</span><span className="sub">no período</span></div>
        <div className="stat"><span className="label">Dias seguidos</span><span className="value">{Store.streak()}</span><span className="sub">{U.plural(t.days, 'dia estudado', 'dias estudados')} no período</span></div>
      </section>

      <div className="grid dash">
        <section className="span-12">
          <h2 className="section-title">Desafios</h2>
          {ch.error && !ch.list && <section className="panel"><p style={{ margin: 0, color: 'var(--bad)' }}>Não foi possível carregar os desafios: {ch.error}</p></section>}
          {!ch.list && !ch.error && <section className="panel"><p className="muted" style={{ margin: 0 }}>Carregando desafios...</p></section>}
          {ch.list && !list.length && (
            <section className="panel empty">
              <h3>Chame alguém para competir</h3>
              <p>Crie um desafio com prazo, por exemplo: quem estuda mais horas até sexta, ou quem chega primeiro a 500 questões no mês. Convide pelo e-mail quem já tem conta no Marca-Texto.</p>
              <button className="btn primary" onClick={() => setNewChallenge(true)}>Criar desafio</button>
            </section>
          )}
          {list.map((c) => <ChallengeCard key={c.id} c={c} />)}
        </section>

        <section className="panel span-7">
          <div className="panel-head"><h2>Suas conquistas</h2></div>
          <p className="muted small" style={{ marginTop: 0 }}>{ach.filter((a) => a.ok).length} de {ach.length} conquistadas</p>
          <div className="badges">
            {ach.map((a) => (
              <div key={a.id} className={'badge-ach' + (a.ok ? '' : ' locked')} title={a.desc}>
                <span className="ic">{a.icon}</span>
                <div><strong>{a.title}</strong><div className="muted" style={{ fontSize: 12 }}>{a.desc}</div></div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel span-5">
          <div className="panel-head"><h2>Como funciona</h2></div>
          <ul className="small" style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7 }}>
            <li>Cada pessoa estuda na própria conta, em qualquer aparelho.</li>
            <li>Ao criar um desafio, informe o e-mail de quem vai competir. A pessoa precisa já ter conta.</li>
            <li>O ranking conta as sessões de estudo de cada participante dentro do período do desafio.</li>
            <li>Quem criou o desafio pode excluí-lo; os convidados podem sair dele.</li>
          </ul>
        </section>
      </div>

      {newChallenge && <ChallengeModal onClose={() => setNewChallenge(false)} />}
    </>
  );
}

function ChallengeCard({ c }: { c: ChallengeView }) {
  const dialogs = useDialogs();
  const me = Store.me;
  const today = U.today();
  const M = METRICS[c.metric] || METRICS.minutes;
  const rows = c.ranking || [];
  const top = rows[0]?.value || 0;
  const scale = Math.max(Number(c.goal) || 0, top, 1);
  const ended = c.end < today;
  const goalReached = !!c.goal && rows.some((x) => x.value >= c.goal);
  const status = ended
    ? (rows[0] && rows[0].value > 0 ? 'Vencedor: ' + rows[0].participant.name : 'Encerrado sem pontos')
    : c.start > today ? 'Começa ' + U.relDay(c.start) : 'Termina ' + U.relDay(c.end);
  const mine = c.ownerId === me.id;

  const remove = async () => {
    const ok = await dialogs.confirm(mine ? 'Excluir este desafio para todos os participantes?' : 'Sair deste desafio?', { danger: true, ok: mine ? 'Excluir' : 'Sair' });
    if (!ok) return;
    try { await (mine ? Challenges.remove(c.id) : Challenges.leave(c.id)); toast(mine ? 'Desafio excluído.' : 'Você saiu do desafio.'); }
    catch (err) { toast((err as Error).message, 'bad'); }
  };

  return (
    <div className="challenge">
      <div className="row between">
        <div>
          <strong>{c.title}</strong>
          <div className="muted small">{M.label}, de {U.fmtDate(c.start)} a {U.fmtDate(c.end)}{c.goal ? ', meta ' + M.fmt(Number(c.goal)) : ''}</div>
        </div>
        <div className="row">
          <span className={'chip ' + (ended ? 'mark' : goalReached ? 'ok' : 'primary')}>{status}</span>
          <button className="btn sm ghost" aria-label={mine ? 'Excluir desafio' : 'Sair do desafio'} title={mine ? 'Excluir desafio' : 'Sair do desafio'} onClick={remove}>
            {mine ? <Icon name="trash" /> : 'Sair'}
          </button>
        </div>
      </div>
      {!c.ranking && <p className="muted small">Não foi possível carregar o ranking deste desafio.</p>}
      {rows.map((x, i) => (
        <div key={x.participant.id} className="vs-row" data-tip-title={x.participant.name}
          data-tip={U.fmtMin(x.minutes) + ', ' + x.questions + ' questões' + (x.accuracy === null ? '' : ' (' + Math.round(x.accuracy * 100) + '% de acertos)') + ', ' + U.plural(x.days, 'dia', 'dias')}>
          <span className="who"><Avatar p={x.participant} size="sm" />{x.participant.name}{x.participant.id === me.id && <span className="muted small"> (você)</span>}</span>
          <div className="bar"><i style={{ width: Math.min(100, (x.value / scale) * 100) + '%', background: i === 0 && x.value > 0 ? 'var(--hl-strong)' : x.participant.color }} /></div>
          <span className="num r" style={{ textAlign: 'right', fontWeight: 700 }}>{M.fmt(x.value)}</span>
        </div>
      ))}
    </div>
  );
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function ChallengeModal({ onClose }: { onClose: () => void }) {
  const [f, setF] = useState(() => ({ title: '', metric: 'minutes' as ChallengeMetric, goal: '', start: U.today(), end: U.addDays(U.today(), 6), emails: '' }));
  const set = (patch: Partial<typeof f>) => setF((o) => ({ ...o, ...patch }));

  const save = async () => {
    const mine = Store.me.email.toLowerCase();
    const emails = [...new Set(f.emails.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))].filter((e) => e !== mine);
    if (!f.title.trim()) { toast('Dê um nome ao desafio.', 'bad'); return false; }
    if (f.end < f.start) { toast('O fim precisa ser depois do início.', 'bad'); return false; }
    const bad = emails.filter((e) => !EMAIL.test(e));
    if (bad.length) { toast('E-mail inválido: ' + bad.join(', '), 'bad'); return false; }
    let goal = f.goal === '' ? 0 : Number(f.goal);
    if (f.metric === 'minutes') goal = Math.round(goal * 60); // informado em horas, guardado em minutos
    try {
      await Challenges.create({ title: f.title.trim(), metric: f.metric, goal: Math.max(0, Math.round(goal)), start: f.start, end: f.end, participantEmails: emails });
      toast('Desafio criado.', 'ok');
    } catch (err) {
      toast((err as Error).message, 'bad');
      return false;
    }
  };

  return (
    <Modal title="Novo desafio" size="wide" onClose={onClose}
      actions={[{ label: 'Cancelar' }, { label: 'Criar desafio', cls: 'primary', onClick: save }]}>
      <form className="form-grid" onSubmit={(e) => e.preventDefault()}>
        <label className="field full"><span>Nome do desafio</span>
          <input className="input" value={f.title} placeholder="Ex.: Quem estuda mais nesta semana" onChange={(e) => set({ title: e.target.value })} />
        </label>
        <label className="field"><span>Medida</span>
          <select className="input" value={f.metric} onChange={(e) => set({ metric: e.target.value as ChallengeMetric })}>
            {METRIC_KEYS.map((k) => <option key={k} value={k}>{METRICS[k].label}</option>)}
          </select>
        </label>
        <label className="field"><span>Meta (opcional)</span>
          <input className="input num" type="number" min="0" value={f.goal} placeholder="Horas, questões, % ou dias" onChange={(e) => set({ goal: e.target.value })} />
          <small>Para horas, informe em horas.</small>
        </label>
        <label className="field"><span>Início</span><input className="input" type="date" value={f.start} onChange={(e) => set({ start: e.target.value })} /></label>
        <label className="field"><span>Fim</span><input className="input" type="date" value={f.end} onChange={(e) => set({ end: e.target.value })} /></label>
        <label className="field full"><span>Convidar pelo e-mail</span>
          <textarea className="input" rows={3} value={f.emails} placeholder="ana@exemplo.com, bruno@exemplo.com" onChange={(e) => set({ emails: e.target.value })} />
          <small>Separe por vírgula ou um por linha. Cada pessoa precisa ter conta no Marca-Texto. Você entra automaticamente.</small>
        </label>
      </form>
    </Modal>
  );
}
