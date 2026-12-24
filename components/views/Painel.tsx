'use client';

/* Painel: resumo do dia, da semana, ciclo, revisões, agenda e constância */

import Link from 'next/link';
import { Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import { useChallenges } from '@/lib/challenges';
import { cardsToday, useDecks } from '@/lib/flashcards';
import * as U from '@/lib/utils';
import { useDialogs } from '../Dialogs';
import { Icon } from '../Icon';
import { Bars, Donut, Heatmap } from '../charts';
import { Avatar, ReviewParts, SubjectDot, subjectName, topicName } from '../ui';
import { NoPlan } from './NoPlan';

export function Painel() {
  useStore();
  const dialogs = useDialogs();
  const decks = useDecks();
  if (!Store.loaded || !Store.me) return null; // dados ainda não carregados da API
  const me = Store.me, d = Store.d, plan = Store.plan();
  const firstName = me.name.split(' ')[0];

  if (!plan) return <><h2 className="section-title">{U.greeting()}, {firstName}</h2><NoPlan /></>;

  const subs = Store.subjects();
  const today = U.today(), ws = U.weekStart(today);
  const s = d.settings;
  const all = Store.sessions({ planId: plan.id });
  const allT = Store.totals(all);
  const todayT = Store.totals(all.filter((x) => x.date === today));
  const weekS = all.filter((x) => x.date >= ws && x.date <= today);
  const weekT = Store.totals(weekS);
  const streak = Store.streak();
  const ed = Store.editalProgress(plan.id);
  const cyc = Store.cycleState(plan.id)!;
  const next = cyc.currentIndex >= 0 ? cyc.items[cyc.currentIndex] : null;
  const nextSub = next ? Store.subject(next.subjectId) : null;
  const daysToExam = plan.examDate ? U.diffDays(today, plan.examDate) : null;

  let heroLine: React.ReactNode;
  if (nextSub) heroLine = <>Próximo no ciclo: <span className="hl">{nextSub.name}</span></>;
  else if (next) heroLine = <>Próximo no ciclo: <span className="hl">Revisão/Questões</span></>;
  else if (!subs.length) heroLine = 'Cadastre as disciplinas do edital para começar';
  else if (!cyc.items.length) heroLine = 'Monte seu ciclo de estudos';
  else heroLine = 'Bora estudar';

  // barras dos últimos 14 dias
  const byDay = Store.minutesByDate(all);
  const bars = U.range(U.addDays(today, -13), today).map((dd) => ({
    label: U.WEEKDAYS_SHORT[U.weekday(dd)] + ' ' + dd.slice(8), tipTitle: U.fmtDateLong(dd), value: byDay[dd] || 0,
    color: dd === today ? 'var(--hl-strong)' : 'var(--series-1)',
  }));
  const bySub = U.groupBy(weekS, (x) => x.subjectId);

  // agenda de hoje
  const items: { time: string; end?: string; title: string; subId?: string; kind: string; done?: boolean }[] = [];
  Store.blocksForDay(today).forEach((b) => items.push({ time: b.start, end: b.end, title: b.label || subjectName(b.subjectId, 'Estudo'), subId: b.subjectId, kind: 'Horário fixo' }));
  d.events.filter((e) => e.date === today).forEach((e) => items.push({ time: e.time || '', end: e.endTime || '', title: e.title, subId: e.subjectId, kind: e.type === 'prova' ? 'Prova' : 'Cronograma', done: e.done }));
  if (plan.examDate === today) items.push({ time: '', title: 'Dia da prova: ' + plan.name, kind: 'Prova' });
  items.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));

  const pend = Store.pendingReviews();
  const cards = cardsToday(decks.list || []);

  const goalBar = (label: string, value: number, goal: number, goalLabel: string) => (
    <div>
      <div className="meta"><span>{label}</span><strong className="num">{U.fmtMin(value)}</strong></div>
      <div className="bar"><i style={{ width: Math.min(100, U.pct(value, goal)) + '%' }} /></div>
      <div className="meta" style={{ marginTop: 4 }}><span>{goalLabel} {U.fmtMin(goal)}</span><span>{U.pct(value, goal)}%</span></div>
    </div>
  );

  return (
    <div className="stack">
      <section className="hero">
        <div className="hero-main">
          <p>{U.greeting()}, {firstName}. {plan.name}{plan.banca ? ', ' + plan.banca : ''}</p>
          <h2>{heroLine}</h2>
          {next && <p>Bloco {cyc.currentIndex + 1} de {cyc.blocks} do ciclo {cyc.loops + 1}, {U.fmtMin(next.minutes)}.</p>}
          <div className="hero-next">
            {subs.length ? <>
              {next
                ? <Link className="btn mark lg" href="/estudar"><Icon name="play" />Estudar agora</Link>
                : <button className="btn mark lg" onClick={() => dialogs.openStart()}><Icon name="play" />Estudar agora</button>}
              <button className="btn" onClick={() => dialogs.openSession()}><Icon name="plus" />Registrar estudo</button>
            </> : <Link className="btn mark lg" href="/edital">Montar edital</Link>}
            {subs.length > 0 && !cyc.items.length && <Link className="btn" href="/plano">Montar ciclo</Link>}
          </div>
        </div>
        <div className="hero-side">
          {goalBar('Hoje', todayT.minutes, s.dailyGoalMin, 'Meta diária')}
          {goalBar('Semana', weekT.minutes, s.weeklyGoalMin, 'Meta semanal')}
          {daysToExam !== null
            ? <div className="meta"><span>{daysToExam >= 0 ? 'Prova em ' : 'Prova realizada em '}{U.fmtDate(plan.examDate)}</span><strong className="num">{daysToExam > 0 ? daysToExam + ' dias' : daysToExam === 0 ? 'Hoje' : ''}</strong></div>
            : <div className="meta"><span>Data da prova não definida</span><Link href="/plano" style={{ color: 'var(--hl)' }}>Definir</Link></div>}
        </div>
      </section>

      <section className="stat-strip">
        <div className="stat"><span className="label">Questões na semana</span><span className="value">{U.fmtNum(weekT.questions)}</span><span className="sub">{weekT.right} certas, {weekT.wrong} erradas</span></div>
        <div className="stat"><span className="label">Acertos na semana</span><span className="value">{weekT.accuracy === null ? '–' : weekT.accuracy + '%'}</span><span className="sub">Total no plano: {allT.accuracy === null ? '–' : allT.accuracy + '%'}</span></div>
        <div className="stat"><span className="label">Dias seguidos</span><span className="value">{streak}</span><span className="sub">Recorde: {Store.maxStreak()} dias</span></div>
        <div className="stat"><span className="label">Edital estudado</span><span className="value">{ed.pct}%</span><span className="sub">{ed.done} de {ed.total} tópicos</span></div>
      </section>

      <div className="grid dash">
        <section className="panel span-8">
          <div className="panel-head"><h2>Últimos 14 dias</h2><span className="spacer" /><Link className="btn ghost sm" href="/estatisticas">Estatísticas</Link></div>
          <Bars data={bars} goal={s.dailyGoalMin} fmt={(v) => U.fmtMin(v, { zero: '0' })} minutes height={210} label="Minutos estudados por dia" />
        </section>
        <section className="panel span-4">
          <div className="panel-head"><h2>Semana por disciplina</h2></div>
          <Donut
            segments={subs.filter((x) => bySub[x.id]).map((x) => ({ label: x.name, value: U.sum(bySub[x.id], (y) => y.minutes), color: x.color }))}
            fmt={(v) => U.fmtMin(v)} centerSub="na semana" label="Tempo por disciplina na semana"
          />
        </section>

        <section className="panel span-4">
          <div className="panel-head">
            <h2 className="today">
              {pend.length || cards ? <>Hoje:{' '}
                {pend.length > 0 && <Link href="/revisoes">{U.plural(pend.length, 'tópico', 'tópicos')}</Link>}
                {pend.length > 0 && cards > 0 && ' e '}
                {cards > 0 && <Link href="/revisoes/flashcards">{U.plural(cards, 'cartão', 'cartões')}</Link>}
              </> : 'Revisões de hoje'}
            </h2>
            {!pend.length && !cards && <><span className="spacer" /><Link className="btn ghost sm" href="/revisoes">Todas</Link></>}
          </div>
          {pend.length ? <>
            <ul className="list">
              {pend.slice(0, 5).map((r) => (
                <li key={r.id}>
                  <SubjectDot s={Store.subject(r.subjectId)} />
                  <div className="grow">
                    <div className="title">{topicName(r.subjectId, r.topicId) || subjectName(r.subjectId)}</div>
                    <div className="meta">{subjectName(r.subjectId)}, {r.dueDate < today ? <span style={{ color: 'var(--bad)' }}>atrasada desde {U.fmtDateShort(r.dueDate)}</span> : 'revisão de ' + r.interval + 'd'}</div>
                    <ReviewParts parts={r.parts} />
                  </div>
                  <button className="btn sm" onClick={() => dialogs.openStart({ subjectId: r.subjectId, topicId: r.topicId, type: 'revisao', reviewId: r.id })}>Revisar</button>
                </li>
              ))}
            </ul>
            {pend.length > 5 && <p className="muted small">E mais {pend.length - 5}.</p>}
          </> : <p className="muted">Nenhum tópico para revisar hoje. As revisões aparecem aqui {s.reviewIntervals.join(', ')} dias depois de estudar a teoria.</p>}
        </section>

        <section className="panel span-4">
          <div className="panel-head"><h2>Agenda de hoje</h2><span className="spacer" /><Link className="btn ghost sm" href="/cronograma">Cronograma</Link></div>
          {items.length
            ? <ul className="list">{items.map((i, k) => (
              <li key={k}>
                <span className="num" style={{ width: 48, fontWeight: 700 }}>{i.time || 'Dia'}</span>
                <SubjectDot s={Store.subject(i.subId)} />
                <div className="grow">
                  <div className="title" style={i.done ? { textDecoration: 'line-through' } : undefined}>{i.title}</div>
                  <div className="meta">{i.kind}{i.end ? ', até ' + i.end : ''}</div>
                </div>
              </li>
            ))}</ul>
            : <p className="muted">Nada marcado para hoje. Defina seus <Link href="/horarios">horários da semana</Link> ou agende no <Link href="/cronograma">cronograma</Link>.</p>}
        </section>

        <section className="panel span-4">
          <div className="panel-head"><h2>Ciclo de estudos</h2><span className="spacer" /><Link className="btn ghost sm" href="/plano">Editar</Link></div>
          {!cyc.items.length ? <>
            <p className="muted">O ciclo é uma fila de blocos intercalados, sem dia fixo: você sempre faz o próximo.</p>
            <Link className="btn sm" href="/plano">Montar ciclo</Link>
          </> : <>
            <div className="row between small" style={{ marginBottom: 8 }}><span>Ciclo {cyc.loops + 1}</span><span className="num">{cyc.blocksDone} de {cyc.blocks} blocos</span></div>
            <div className="bar" style={{ marginBottom: 12 }}><i style={{ width: U.pct(cyc.blocksDone, cyc.blocks) + '%' }} /></div>
            <ul className="list">
              {cyc.items.slice(Math.max(0, cyc.currentIndex), Math.max(0, cyc.currentIndex) + 4).map((it, k) => {
                const sb = Store.subject(it.subjectId);
                return (
                  <li key={it.id}>
                    <SubjectDot s={sb} />
                    <div className="grow"><div className="title">{it.kind === 'review' ? 'Revisão/Questões' : sb ? sb.name : '?'}</div><div className="meta num">Bloco {(Math.max(0, cyc.currentIndex) + k) + 1}, {U.fmtMin(it.minutes)}</div></div>
                    {k === 0 && <span className="chip mark">Agora</span>}
                  </li>
                );
              })}
            </ul>
          </>}
        </section>

        <section className="panel span-8">
          <div className="panel-head"><h2>Constância</h2><span className="spacer" /><span className="muted small">{streak} dias seguidos</span></div>
          <Heatmap minutesByDate={Store.minutesByDate(d.sessions)} weeks={22} goal={s.dailyGoalMin} />
        </section>
        <ChallengesPanel />
      </div>
    </div>
  );
}

/* desafios em andamento: sua posição e quem está na frente */
function ChallengesPanel() {
  const ch = useChallenges();
  const me = Store.me;
  const today = U.today();
  const active = (ch.list || []).filter((c) => c.end >= today && c.start <= today).slice(0, 2);
  return (
    <section className="panel span-4">
      <div className="panel-head"><h2>Desafios</h2><span className="spacer" /><Link className="btn ghost sm" href="/competicao">Competição</Link></div>
      {!ch.list && <p className="muted">{ch.error ? 'Não foi possível carregar os desafios.' : 'Carregando...'}</p>}
      {ch.list && !active.length && <>
        <p className="muted">Nenhum desafio em andamento. Convide alguém pelo e-mail e veja quem estuda mais.</p>
        <Link className="btn sm" href="/competicao">Criar desafio</Link>
      </>}
      {active.map((c) => {
        const rows = c.ranking || [];
        const pos = rows.findIndex((r) => r.participant.id === me.id);
        return (
          <div key={c.id} style={{ marginBottom: 10 }}>
            <div className="meta"><strong>{c.title}</strong><span className="muted small">{pos >= 0 ? 'Você: ' + (pos + 1) + 'º de ' + rows.length : ''}</span></div>
            <ul className="list">
              {rows.slice(0, 3).map((r, i) => (
                <li key={r.participant.id}>
                  <span className="num" style={{ width: 20, fontWeight: 700, color: 'var(--muted)' }}>{i + 1}</span>
                  <Avatar p={r.participant} size="sm" />
                  <div className="grow"><div className="title">{r.participant.name}{r.participant.id === me.id && <span className="muted small"> (você)</span>}</div></div>
                  <strong className="num">{c.metric === 'minutes' ? U.fmtMin(r.value) : c.metric === 'accuracy' ? Math.round(r.value) + '%' : U.fmtNum(r.value)}</strong>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
