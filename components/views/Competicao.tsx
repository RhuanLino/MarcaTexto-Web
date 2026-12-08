'use client';

/* Competição entre perfis: ranking, duelo dos últimos 7 dias, desafios e conquistas.
   Perfis de outros aparelhos entram por arquivo (exportar/importar placar). */

import { useEffect, useState } from 'react';
import { Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import type { Challenge, ChallengeMetric, Profile, Totals } from '@/lib/types';
import { useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Avatar, Modal } from '../ui';

type Period = 'hoje' | 'semana' | 'mes' | 'total';
const PERIODS: [Period, string][] = [['hoje', 'Hoje'], ['semana', 'Semana'], ['mes', 'Mês'], ['total', 'Total']];

const METRICS: Record<ChallengeMetric, { label: string; fmt: (v: number | null) => string }> = {
  minutes: { label: 'Horas', fmt: (v) => U.fmtMin(v || 0) },
  questions: { label: 'Questões', fmt: (v) => U.fmtNum(v || 0) },
  accuracy: { label: 'Acertos', fmt: (v) => (v === null ? '–' : v + '%') },
  days: { label: 'Dias estudados', fmt: (v) => U.plural(v || 0, 'dia', 'dias') },
  sessions: { label: 'Sessões', fmt: (v) => U.fmtNum(v || 0) },
};
const METRIC_KEYS = Object.keys(METRICS) as ChallengeMetric[];

/* filtros lembrados ao trocar de tela */
const memo: { period: Period; metric: ChallengeMetric; achWho: string | null } = { period: 'semana', metric: 'minutes', achWho: null };

function rangeFor(p: Period): [string, string] {
  const t = U.today();
  if (p === 'hoje') return [t, t];
  if (p === 'semana') return [U.weekStart(t), t];
  if (p === 'mes') return [U.monthStart(t), t];
  return ['0000-01-01', t];
}
const statsFor = (pid: string, from: string, to: string) => Store.totals(Store.data(pid).sessions.filter((s) => s.date >= from && s.date <= to));
const metricValue = (t: Totals, m: ChallengeMetric) => (m === 'accuracy' ? t.accuracy : t[m]);

export function Competicao() {
  useStore();
  const dialogs = useDialogs();
  const [period, setPeriod] = useState<Period>(memo.period);
  const [metric, setMetric] = useState<ChallengeMetric>(memo.metric);
  const [achWho, setAchWho] = useState<string | null>(memo.achWho);
  const [newChallenge, setNewChallenge] = useState(false);
  useEffect(() => { memo.period = period; memo.metric = metric; memo.achWho = achWho; }, [period, metric, achWho]);

  if (!Store.loaded || !Store.me) return null;
  const me = Store.me;
  const profs = Store.root.profiles;
  const [from, to] = rangeFor(period);
  const rows = profs.map((p) => {
    const t = statsFor(p.id, from, to);
    return { p, t, v: metricValue(t, metric), streak: Store.streak(p.id) };
  }).sort((a, b) => (b.v ?? -1) - (a.v ?? -1) || b.t.minutes - a.t.minutes);
  const M = METRICS[metric];

  const newProfile = () => dialogs.openProfile(null, () => toast('Perfil criado. Para estudar nele, troque de perfil no menu do avatar.', 'ok'));
  const exportMe = () => U.download('placar-' + U.slug(me.name) + '-' + U.today() + '.json', Store.exportProfileForRanking(me.id));
  const importComp = async () => {
    const f = await U.pickFile('.json,application/json');
    if (!f) return;
    try { const p = Store.importCompetitor(f.text); toast('Placar de ' + p.name + ' importado.', 'ok'); }
    catch (err) { toast((err as Error).message, 'bad'); }
  };
  const removeImported = async (id: string) => {
    if (await dialogs.confirm('Remover este competidor importado?', { danger: true, ok: 'Remover' })) Store.deleteProfile(id);
  };

  const achPid = achWho && Store.profile(achWho) ? achWho : me.id;
  const ach = Store.achievements(achPid);

  return (
    <>
      <div className="toolbar">
        <div className="seg">{PERIODS.map(([v, l]) => <button key={v} className={period === v ? 'on' : ''} onClick={() => setPeriod(v)}>{l}</button>)}</div>
        <div className="seg">{METRIC_KEYS.map((k) => <button key={k} className={metric === k ? 'on' : ''} onClick={() => setMetric(k)}>{METRICS[k].label}</button>)}</div>
        <span className="spacer" />
        <button className="btn" onClick={newProfile}><Icon name="users" />Novo perfil</button>
      </div>

      {profs.length < 2 && (
        <section className="panel empty" style={{ marginBottom: 16 }}>
          <h3>Chame alguém para competir</h3>
          <p>Crie um segundo perfil neste aparelho, ou importe o perfil de quem estuda em outro aparelho (mais abaixo). O ranking compara horas, questões, acertos e constância.</p>
          <button className="btn primary" onClick={newProfile}>Criar segundo perfil</button>
        </section>
      )}

      <div className="podium" style={{ marginBottom: 16 }}>
        {[rows[1], rows[0], rows[2]].map((r, i) => {
          if (!r) return <div key={i} />;
          const pos = [2, 1, 3][i];
          return (
            <div key={r.p.id} className={'place p' + pos}>
              <span className="pos">{pos}º</span>
              <Avatar p={r.p} size="lg" />
              <strong>{r.p.name}{r.p.id === me.id && <> <span className="muted small">(você)</span></>}</strong>
              <span className="big">{M.fmt(r.v)}</span>
              <span className="muted small">{U.fmtMin(r.t.minutes)}, {r.t.questions} questões, {r.streak} dias seguidos</span>
            </div>
          );
        })}
      </div>

      <div className="grid dash">
        <section className="span-7">
          <h2 className="section-title">Ranking</h2>
          <div className="table-wrap">
            <table className="table rank-table">
              <thead><tr><th>#</th><th>Perfil</th><th className="r">Tempo</th><th className="r">Questões</th><th className="r">Acertos</th><th className="r">Dias</th><th className="r">Seguidos</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.p.id} style={r.p.id === me.id ? { background: 'var(--primary-soft)' } : undefined}>
                    <td>{i + 1}</td>
                    <td>
                      <span className="who">
                        <Avatar p={r.p} size="sm" />{r.p.name}
                        {r.p.imported && <> <span className="chip" title={'Atualizado em ' + U.fmtDateTime(r.p.importedAt || 0)}>outro aparelho</span></>}
                      </span>
                    </td>
                    <td className="r num">{U.fmtMin(r.t.minutes)}</td>
                    <td className="r num">{r.t.questions}</td>
                    <td className="r num">{r.t.accuracy === null ? '–' : r.t.accuracy + '%'}</td>
                    <td className="r num">{r.t.days}</td>
                    <td className="r num">{r.streak}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel span-5">
          <div className="panel-head"><h2>Duelo dos últimos 7 dias</h2></div>
          <Duel profs={profs} />
        </section>

        <section className="span-12">
          <div className="row between" style={{ marginBottom: 10 }}>
            <h2 className="section-title" style={{ margin: 0 }}>Desafios</h2>
            <button className="btn primary" onClick={() => setNewChallenge(true)}><Icon name="plus" />Novo desafio</button>
          </div>
          <Challenges />
        </section>

        <section className="panel span-7">
          <div className="panel-head">
            <h2>Conquistas</h2>
            <span className="spacer" />
            <select className="input" style={{ width: 'auto' }} aria-label="Perfil" value={achPid} onChange={(e) => setAchWho(e.target.value)}>
              {profs.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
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
          <div className="panel-head"><h2>Competir com outro aparelho</h2></div>
          <p className="small" style={{ marginTop: 0 }}>
            Como os dados ficam no navegador, quem estuda em outro celular ou computador troca um arquivo com você. Exporte o seu, mande para a pessoa e importe o dela. Importe de novo sempre que quiser atualizar o placar.
          </p>
          <div className="row">
            <button className="btn" onClick={exportMe}><Icon name="download" />Exportar meu placar</button>
            <button className="btn primary" onClick={importComp}><Icon name="upload" />Importar competidor</button>
          </div>
          {profs.some((p) => p.imported) && (
            <ul className="list" style={{ marginTop: 10 }}>
              {profs.filter((p) => p.imported).map((p) => (
                <li key={p.id}>
                  <Avatar p={p} size="sm" />
                  <div className="grow"><div className="title">{p.name}</div><div className="meta">Atualizado em {U.fmtDateTime(p.importedAt || 0)}</div></div>
                  <button className="btn sm ghost" onClick={() => removeImported(p.id)}>Remover</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {newChallenge && <ChallengeModal onClose={() => setNewChallenge(false)} />}
    </>
  );
}

/* tabela dia a dia: cor mais forte = mais tempo; negrito = quem mais estudou no dia */
function Duel({ profs }: { profs: Profile[] }) {
  const days = U.range(U.addDays(U.today(), -6), U.today());
  const byProf = Object.fromEntries(profs.map((p) => [p.id, Store.minutesByDate(Store.data(p.id).sessions)]));
  const maxDay = Math.max(1, ...profs.flatMap((p) => days.map((d) => byProf[p.id][d] || 0)));
  return (
    <>
      <div style={{ overflowX: 'auto' }}>
        <table className="table">
          <thead><tr><th />{days.map((d) => <th key={d} className="c">{U.WEEKDAYS_SHORT[U.weekday(d)]}</th>)}</tr></thead>
          <tbody>
            {profs.map((p) => (
              <tr key={p.id}>
                <td><Avatar p={p} size="sm" /></td>
                {days.map((d) => {
                  const v = byProf[p.id][d] || 0;
                  const best = profs.length > 1 && v > 0 && profs.every((o) => (byProf[o.id][d] || 0) <= v);
                  return (
                    <td key={d} className="c num small" data-tip-title={p.name} data-tip={U.fmtDateLong(d) + ': ' + U.fmtMin(v)}
                      style={{ background: `color-mix(in srgb, ${p.color} ${Math.round((v / maxDay) * 55)}%, transparent)`, fontWeight: best ? 700 : undefined }}>
                      {v ? U.fmtMin(v) : '·'}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small" style={{ marginBottom: 0 }}>Em negrito, quem mais estudou no dia.</p>
    </>
  );
}

function Challenges() {
  const dialogs = useDialogs();
  const list = Store.root.challenges.slice().sort((a, b) => b.end.localeCompare(a.end));
  if (!list.length) {
    return (
      <section className="panel">
        <p className="muted" style={{ margin: 0 }}>Crie um desafio com prazo, por exemplo: quem estuda mais horas até sexta, ou quem chega primeiro a 500 questões no mês.</p>
      </section>
    );
  }
  const today = U.today();
  const del = async (id: string) => {
    if (await dialogs.confirm('Excluir este desafio?', { danger: true, ok: 'Excluir' })) Store.deleteChallenge(id);
  };
  return <>{list.map((c) => <ChallengeCard key={c.id} c={c} today={today} onDelete={() => del(c.id)} />)}</>;
}

function ChallengeCard({ c, today, onDelete }: { c: Challenge; today: string; onDelete: () => void }) {
  const M = METRICS[c.metric] || METRICS.minutes;
  const parts = c.participants.map((pid) => Store.profile(pid)).filter((p): p is Profile => !!p)
    .map((p) => ({ p, v: metricValue(statsFor(p.id, c.start, c.end < today ? c.end : today), c.metric) || 0 }))
    .sort((a, b) => b.v - a.v);
  const top = parts[0]?.v || 0;
  const scale = Math.max(Number(c.goal) || 0, top, 1);
  const ended = c.end < today;
  const goalReached = c.goal && parts.some((x) => x.v >= c.goal);
  const status = ended
    ? (parts[0] && parts[0].v > 0 ? 'Vencedor: ' + parts[0].p.name : 'Encerrado sem pontos')
    : c.start > today ? 'Começa ' + U.relDay(c.start) : 'Termina ' + U.relDay(c.end);
  return (
    <div className="challenge">
      <div className="row between">
        <div>
          <strong>{c.title}</strong>
          <div className="muted small">{M.label}, de {U.fmtDate(c.start)} a {U.fmtDate(c.end)}{c.goal ? ', meta ' + M.fmt(Number(c.goal)) : ''}</div>
        </div>
        <div className="row">
          <span className={'chip ' + (ended ? 'mark' : goalReached ? 'ok' : 'primary')}>{status}</span>
          <button className="btn sm ghost" aria-label="Excluir desafio" onClick={onDelete}><Icon name="trash" /></button>
        </div>
      </div>
      {parts.map((x, i) => (
        <div key={x.p.id} className="vs-row">
          <span className="who"><Avatar p={x.p} size="sm" />{x.p.name}</span>
          <div className="bar"><i style={{ width: Math.min(100, (x.v / scale) * 100) + '%', background: i === 0 && x.v > 0 ? 'var(--hl-strong)' : x.p.color }} /></div>
          <span className="num r" style={{ textAlign: 'right', fontWeight: 700 }}>{M.fmt(x.v)}</span>
        </div>
      ))}
    </div>
  );
}

function ChallengeModal({ onClose }: { onClose: () => void }) {
  const profs = Store.root.profiles;
  const [f, setF] = useState(() => ({
    title: '', metric: 'minutes' as ChallengeMetric, goal: '', start: U.today(), end: U.addDays(U.today(), 6), participants: profs.map((p) => p.id),
  }));
  const set = (patch: Partial<typeof f>) => setF((o) => ({ ...o, ...patch }));
  const toggle = (id: string, on: boolean) => set({ participants: on ? [...f.participants, id] : f.participants.filter((x) => x !== id) });

  const save = () => {
    if (!f.title.trim()) { toast('Dê um nome ao desafio.', 'bad'); return false; }
    if (f.participants.length < 1) { toast('Escolha os participantes.', 'bad'); return false; }
    if (f.end < f.start) { toast('O fim precisa ser depois do início.', 'bad'); return false; }
    let goal = f.goal === '' ? 0 : Number(f.goal);
    if (f.metric === 'minutes') goal = Math.round(goal * 60); // informado em horas, guardado em minutos
    Store.addChallenge({ title: f.title.trim(), metric: f.metric, goal, start: f.start, end: f.end, participants: profs.filter((p) => f.participants.includes(p.id)).map((p) => p.id) });
    toast('Desafio criado.', 'ok');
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
        <div className="field full"><span>Participantes</span>
          <div className="row">
            {profs.map((p) => (
              <label key={p.id} className="check">
                <input type="checkbox" checked={f.participants.includes(p.id)} onChange={(e) => toggle(p.id, e.target.checked)} /> <Avatar p={p} size="sm" />{p.name}
              </label>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}
