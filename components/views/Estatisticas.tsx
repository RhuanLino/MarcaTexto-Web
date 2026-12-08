'use client';

/* Estatísticas: tempo, questões, desempenho por disciplina e hábitos */

import { useEffect, useState } from 'react';
import { STUDY_TYPES, Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';
import * as U from '@/lib/utils';
import type { BarDatum } from '../charts';
import { Bars, Donut, HBars, Line } from '../charts';
import { SubjectDot } from '../ui';
import { NoPlan } from './NoPlan';

type Period = '7' | '30' | 'mes' | '90' | 'tudo';
const PERIODS: [Period, string][] = [['7', '7 dias'], ['30', '30 dias'], ['mes', 'Este mês'], ['90', '90 dias'], ['tudo', 'Tudo']];
const memo = { period: '30' as Period }; // período lembrado ao trocar de tela

const TYPE_COLORS = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--series-6)', 'var(--series-7)', 'var(--series-8)'];
const ORDER = [1, 2, 3, 4, 5, 6, 0];
const fmtMin0 = (v: number) => U.fmtMin(v, { zero: '0' });

export function Estatisticas() {
  useStore();
  const [period, setPeriod] = useState<Period>(memo.period);
  useEffect(() => { memo.period = period; }, [period]);

  if (!Store.loaded || !Store.me) return null;
  const plan = Store.plan();
  if (!plan) return <NoPlan />;

  const today = U.today();
  const allPlan = Store.sessions({ planId: plan.id });
  const first = allPlan.map((s) => s.date).sort()[0] || today;
  const from = period === 'mes' ? U.monthStart(today) : period === 'tudo' ? first : U.addDays(today, -(Number(period) - 1));
  const list = allPlan.filter((s) => s.date >= from && s.date <= today);
  const t = Store.totals(list);
  const ndays = U.diffDays(from, today) + 1;
  const subs = Store.subjects();
  const simCount = Store.d.simulados.filter((s) => s.planId === plan.id && s.date >= from).length;

  /* tempo por dia, ou por semana em períodos longos */
  const byDay = Store.minutesByDate(list);
  const weekly = ndays > 62;
  let timeData: BarDatum[];
  if (weekly) {
    const weeks: Record<string, number> = {};
    U.range(from, today).forEach((d) => { const w = U.weekStart(d); weeks[w] = (weeks[w] || 0) + (byDay[d] || 0); });
    timeData = Object.keys(weeks).sort().map((w) => ({ label: U.fmtDateShort(w), tipTitle: 'Semana de ' + U.fmtDate(w), value: weeks[w], color: 'var(--series-1)' }));
  } else {
    timeData = U.range(from, today).map((d) => ({
      label: ndays > 14 ? U.fmtDateShort(d) : U.WEEKDAYS_SHORT[U.weekday(d)] + ' ' + d.slice(8),
      tipTitle: U.fmtDateLong(d), value: byDay[d] || 0, color: d === today ? 'var(--hl-strong)' : 'var(--series-1)',
    }));
  }

  /* por disciplina */
  const bySub = U.groupBy(list, (s) => s.subjectId);
  const rows = subs.map((s) => ({ s, t: Store.totals(bySub[s.id] || []) }));
  const subRows = rows.filter((r) => r.t.minutes).sort((a, b) => b.t.minutes - a.t.minutes)
    .map((r) => ({ label: r.s.name, value: r.t.minutes, display: U.fmtMin(r.t.minutes), color: r.s.color }));
  const accRows = rows.filter((r) => r.t.questions).sort((a, b) => (b.t.accuracy || 0) - (a.t.accuracy || 0))
    .map((r) => ({ label: r.s.name, value: r.t.accuracy || 0, display: r.t.accuracy + '%', tip: r.t.right + ' de ' + r.t.questions + ' questões', color: r.s.color }));

  /* tipo de estudo */
  const byType = U.groupBy(list, (s) => s.type);
  const typeSegs = STUDY_TYPES.map((ty, i) => ({ label: ty.label, value: U.sum(byType[ty.id] || [], (s) => s.minutes), color: TYPE_COLORS[i % TYPE_COLORS.length] }));

  /* evolução semanal dos acertos */
  const wk: Record<string, { r: number; q: number }> = {};
  list.filter((s) => s.right + s.wrong).forEach((s) => {
    const w = U.weekStart(s.date);
    wk[w] = wk[w] || { r: 0, q: 0 };
    wk[w].r += s.right; wk[w].q += s.right + s.wrong;
  });
  const evo = Object.keys(wk).sort().map((w) => ({
    label: U.fmtDateShort(w), tipTitle: 'Semana de ' + U.fmtDate(w), value: Math.round((wk[w].r / wk[w].q) * 100), tip: wk[w].r + ' de ' + wk[w].q + ' questões',
  }));

  /* dia da semana */
  const wdm = [0, 0, 0, 0, 0, 0, 0];
  list.forEach((s) => { wdm[U.weekday(s.date)] += s.minutes; });
  const wdData = ORDER.map((i) => ({ label: U.WEEKDAYS_SHORT[i], tipTitle: U.WEEKDAYS[i], value: wdm[i], color: 'var(--series-7)' }));

  /* horário de início (só a faixa com estudo, com 1h de folga) */
  const hrs: number[] = Array(24).fill(0);
  list.filter((s) => s.startTime).forEach((s) => { hrs[Number(s.startTime.slice(0, 2))] += s.minutes; });
  let hourData: BarDatum[] = [];
  if (hrs.some((x) => x)) {
    const a = Math.max(0, hrs.findIndex((x) => x) - 1);
    const b = Math.min(23, 23 - hrs.slice().reverse().findIndex((x) => x) + 1);
    hourData = hrs.slice(a, b + 1).map((v, i) => ({ label: a + i + 'h', tipTitle: 'Começando às ' + (a + i) + 'h', value: v, color: 'var(--series-2)' }));
  }

  return (
    <>
      <div className="toolbar">
        <div className="seg">
          {PERIODS.map(([v, l]) => <button key={v} className={period === v ? 'on' : ''} onClick={() => setPeriod(v)}>{l}</button>)}
        </div>
        <span className="spacer" />
        <span className="muted small">{U.fmtDate(from)} a {U.fmtDate(today)}</span>
      </div>

      <section className="stat-strip" style={{ marginBottom: 16 }}>
        <div className="stat"><span className="label">Tempo estudado</span><span className="value">{U.fmtMin(t.minutes)}</span><span className="sub">{U.plural(t.sessions, 'sessão', 'sessões')}</span></div>
        <div className="stat"><span className="label">Média diária</span><span className="value">{U.fmtMin(t.minutes / ndays)}</span><span className="sub">Estudou em {t.days} de {ndays} dias</span></div>
        <div className="stat"><span className="label">Questões</span><span className="value">{U.fmtNum(t.questions)}</span><span className="sub">{t.right} certas, {t.wrong} erradas</span></div>
        <div className="stat"><span className="label">Acertos</span><span className="value">{t.accuracy === null ? '–' : t.accuracy + '%'}</span><span className="sub">Simulados: {simCount}</span></div>
      </section>

      <div className="grid dash">
        <section className="panel span-12">
          <div className="panel-head"><h2>Tempo por {weekly ? 'semana' : 'dia'}</h2></div>
          <Bars data={timeData} goal={weekly ? Store.settings.weeklyGoalMin : Store.settings.dailyGoalMin} fmt={fmtMin0} minutes height={220} maxLabels={16} label="Tempo estudado" />
        </section>
        <section className="panel span-6">
          <div className="panel-head"><h2>Tempo por disciplina</h2></div>
          <HBars rows={subRows} />
        </section>
        <section className="panel span-6">
          <div className="panel-head"><h2>Acertos por disciplina</h2></div>
          <HBars rows={accRows} />
        </section>
        <section className="panel span-6">
          <div className="panel-head"><h2>Tipo de estudo</h2></div>
          <Donut segments={typeSegs} fmt={(v) => U.fmtMin(v)} centerSub="no período" label="Tempo por tipo de estudo" />
        </section>
        <section className="panel span-6">
          <div className="panel-head"><h2>Evolução dos acertos por semana</h2></div>
          {evo.length
            ? <Line points={evo} max={100} fmt={(v) => Math.round(v) + '%'} label="Percentual de acertos por semana" color="var(--series-3)" />
            : <p className="muted">Registre questões nas sessões para ver a evolução.</p>}
        </section>
        <section className="panel span-6">
          <div className="panel-head"><h2>Dia da semana</h2></div>
          <Bars data={wdData} fmt={fmtMin0} minutes height={190} label="Tempo por dia da semana" />
        </section>
        <section className="panel span-6">
          <div className="panel-head"><h2>Horário de início</h2></div>
          {hourData.length
            ? <Bars data={hourData} fmt={fmtMin0} minutes height={190} label="Tempo por horário de início" />
            : <p className="muted">Sessões com hora de início aparecem aqui. O cronômetro preenche a hora sozinho.</p>}
        </section>

        <section className="span-12">
          <h2 className="section-title">Resumo por disciplina</h2>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr><th>Disciplina</th><th className="r">Tempo</th><th className="r">% do tempo</th><th className="r">Questões</th><th className="r">Acertos</th><th className="r">Edital</th><th>Último estudo</th></tr>
              </thead>
              <tbody>
                {rows.length ? rows.map((r) => {
                  const p = Store.subjectProgress(r.s);
                  const last = (bySub[r.s.id] || []).map((x) => x.date).sort().pop();
                  const acc = r.t.accuracy;
                  return (
                    <tr key={r.s.id}>
                      <td><div className="row" style={{ gap: 7, flexWrap: 'nowrap' }}><SubjectDot s={r.s} />{r.s.name}</div></td>
                      <td className="r num">{U.fmtMin(r.t.minutes)}</td>
                      <td className="r num">{U.pct(r.t.minutes, t.minutes)}%</td>
                      <td className="r num">{r.t.questions}</td>
                      <td className="r">{acc === null ? <span className="muted">–</span> : <span className={'acc ' + (acc >= 80 ? 'ok' : acc >= 60 ? 'warn' : 'bad')}>{acc}%</span>}</td>
                      <td className="r num">{p.pct}%</td>
                      <td className="small">{last ? U.relDay(last) : <span className="muted">sem estudo no período</span>}</td>
                    </tr>
                  );
                }) : <tr><td colSpan={7} className="muted">Sem disciplinas.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
