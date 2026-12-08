'use client';

/* Modais do ciclo de estudos: gerar/regenerar, ajustar quantidade de blocos
   e resumo de uma volta (com a opção de reavaliar as dificuldades). */

import { useState } from 'react';
import { Store } from '@/lib/store';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import * as C from '@/lib/cycle';
import type { CycleConfig, Plan } from '@/lib/types';
import { Modal, SubjectDot } from './ui';

const RATING = { weight: ['Baixo', 'Médio', 'Alto'], difficulty: ['Domino', 'Médio', 'Estou cru'] };

/* nome do bloco para listas */
export function blockTitle(it: { kind?: string; subjectId: string }) {
  if ((it.kind || (it.subjectId ? 'subject' : 'review')) === 'review') return 'Revisão/Questões';
  return Store.subject(it.subjectId)?.name || 'Disciplina removida';
}

export function GenerateCycleModal({ plan, onClose, reassess }: { plan: Plan; onClose: () => void; reassess?: boolean }) {
  const subs = Store.subjects(plan.id);
  const [cfg, setCfg] = useState<CycleConfig>(() => Store.cycleConfig(plan.id));
  const [rows, setRows] = useState(() => Object.fromEntries(subs.map((s) => [s.id, { weight: C.clampRating(s.weight), difficulty: C.clampRating(s.difficulty ?? 2) }])));
  const [related, setRelated] = useState(() => Object.fromEntries(subs.map((s) => [s.id, s.related || []])));
  const setRow = (id: string, patch: Partial<{ weight: number; difficulty: number }>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...patch } }));
  const setC = (patch: Partial<CycleConfig>) => setCfg((c) => ({ ...c, ...patch }));
  const toggleRel = (a: string, b: string, on: boolean) => setRelated((r) => {
    const add = (l: string[], x: string) => (on ? [...new Set([...l, x])] : l.filter((y) => y !== x));
    return { ...r, [a]: add(r[a] || [], b), [b]: add(r[b] || [], a) };
  });

  const preview = C.computeCounts(subs.map((s) => ({ id: s.id, ...rows[s.id] })), cfg);
  const totalBlocks = U.sum(Object.values(preview.counts)) + preview.review;
  const daysToExam = plan.examDate ? U.diffDays(U.today(), plan.examDate) : null;

  const generate = () => {
    if (!subs.length) { toast('Cadastre as disciplinas primeiro.', 'bad'); return false; }
    subs.forEach((s) => { s.related = related[s.id] || []; });
    Store.generateCycle(plan.id, { ...cfg, blockMinutes: Math.max(5, Math.round(cfg.blockMinutes) || 60) }, rows);
    toast('Ciclo gerado com ' + U.plural(totalBlocks, 'bloco', 'blocos') + '.', 'ok');
  };

  return (
    <Modal title={reassess ? 'Reavaliar e gerar o próximo ciclo' : 'Gerar ciclo de estudos'} size="xl" onClose={onClose}
      actions={[{ label: 'Cancelar' }, { label: 'Gerar ciclo', cls: 'primary', onClick: generate }]}>
      <p className="muted" style={{ marginTop: 0 }}>
        Pontuação = peso na prova × sua dificuldade (1 a 9). Por padrão cada ponto vira um bloco. A sequência intercala as disciplinas e espalha os blocos de Revisão/Questões.
        {reassess && ' Os tópicos já estudados e o histórico são mantidos.'}
      </p>
      <div className="form-grid" style={{ marginBottom: 14 }}>
        <label className="field"><span>Duração do bloco (min)</span>
          <input className="input num" type="number" min={5} step={5} value={cfg.blockMinutes} onChange={(e) => setC({ blockMinutes: Number(e.target.value) })} />
        </label>
        <label className="field"><span>Quantidade de blocos</span>
          <select className="input" value={cfg.mode} onChange={(e) => setC({ mode: e.target.value as CycleConfig['mode'] })}>
            <option value="score">Um bloco por ponto (padrão)</option>
            <option value="hours">Distribuir um total de horas</option>
          </select>
        </label>
        {cfg.mode === 'hours' && (
          <label className="field"><span>Total de horas do ciclo</span>
            <input className="input num" type="number" min={1} step={1} value={cfg.totalHours} onChange={(e) => setC({ totalHours: Number(e.target.value) })} />
          </label>
        )}
        <label className="field"><span>Revisão/Questões (% dos blocos)</span>
          <input className="input num" type="number" min={0} max={80} step={1} value={cfg.reviewPct} onChange={(e) => setC({ reviewPct: Number(e.target.value) })} />
        </label>
        <div className="field full">
          <label className="check">
            <input type="checkbox" checked={cfg.finalStretch} onChange={(e) => setC({ finalStretch: e.target.checked })} />
            Modo reta final: pelo menos <input className="input num" style={{ width: 70, display: 'inline-block' }} type="number" min={0} max={80} value={cfg.finalStretchPct} onChange={(e) => setC({ finalStretchPct: Number(e.target.value) })} />% de Revisão/Questões
          </label>
          {daysToExam !== null && daysToExam >= 0 && daysToExam <= 45 && !cfg.finalStretch && (
            <small style={{ color: 'var(--warn)' }}>A prova é em {U.plural(daysToExam, 'dia', 'dias')}. Vale considerar o modo reta final.</small>
          )}
        </div>
      </div>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Disciplina</th><th className="c">Peso na prova</th><th className="c">Dificuldade</th><th className="c">Pontos</th><th className="c">Blocos</th><th>Afins</th></tr></thead>
          <tbody>
            {subs.map((s) => (
              <tr key={s.id}>
                <td><SubjectDot s={s} /> {s.name}</td>
                {(['weight', 'difficulty'] as const).map((k) => (
                  <td key={k} className="c">
                    <select className="input" style={{ width: 'auto' }} value={rows[s.id][k]} onChange={(e) => setRow(s.id, { [k]: Number(e.target.value) })}>
                      {[1, 2, 3].map((n) => <option key={n} value={n}>{n} · {RATING[k][n - 1]}</option>)}
                    </select>
                  </td>
                ))}
                <td className="c num">{C.subjectScore(rows[s.id])}</td>
                <td className="c num"><strong>{preview.counts[s.id] || 0}</strong></td>
                <td>
                  <details>
                    <summary className="small">{(related[s.id] || []).length ? (related[s.id] || []).map((id) => Store.subject(id)?.name).filter(Boolean).join(', ') : 'nenhuma'}</summary>
                    <div className="stack" style={{ gap: 4, marginTop: 6 }}>
                      {subs.filter((o) => o.id !== s.id).map((o) => (
                        <label key={o.id} className="check small">
                          <input type="checkbox" checked={(related[s.id] || []).includes(o.id)} onChange={(e) => toggleRel(s.id, o.id, e.target.checked)} /> {o.name}
                        </label>
                      ))}
                    </div>
                  </details>
                </td>
              </tr>
            ))}
            <tr>
              <td><strong>Revisão/Questões</strong></td><td /><td /><td />
              <td className="c num"><strong>{preview.review}</strong></td><td />
            </tr>
          </tbody>
        </table>
      </div>
      <p className="small" style={{ marginBottom: 0 }}>
        Total: <strong>{U.plural(totalBlocks, 'bloco', 'blocos')}</strong> de {cfg.blockMinutes} min ({U.fmtMin(totalBlocks * cfg.blockMinutes)} por ciclo).
        {plan.cycle.items.length > 0 && <span style={{ color: 'var(--warn)' }}> A sequência atual será substituída e a volta recomeça do primeiro bloco.</span>}
      </p>
    </Modal>
  );
}

/* ajuste manual da quantidade de blocos de cada disciplina */
export function CycleCountsModal({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const subs = Store.subjects(plan.id);
  const cur = C.countsFromItems(plan.cycle.items);
  const [counts, setCounts] = useState<Record<string, number>>(() => Object.fromEntries(subs.map((s) => [s.id, cur.counts[s.id] || 0])));
  const [review, setReview] = useState(cur.review);
  const total = U.sum(Object.values(counts)) + review;
  return (
    <Modal title="Ajustar blocos por disciplina" onClose={onClose} actions={[{ label: 'Cancelar' }, {
      label: 'Remontar sequência', cls: 'primary', onClick: () => {
        if (!total) { toast('O ciclo precisa de pelo menos um bloco.', 'bad'); return false; }
        Store.setCycleCounts(plan.id, counts, review);
        toast('Sequência remontada com ' + U.plural(total, 'bloco', 'blocos') + '.', 'ok');
      },
    }]}>
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Disciplina</th><th className="c">Pontos</th><th className="c">Blocos</th></tr></thead>
          <tbody>
            {subs.map((s) => (
              <tr key={s.id}>
                <td><SubjectDot s={s} /> {s.name}</td>
                <td className="c num muted">{C.subjectScore(s)}</td>
                <td className="c"><input className="input num" style={{ width: 80 }} type="number" min={0} value={counts[s.id]} onChange={(e) => setCounts({ ...counts, [s.id]: Math.max(0, Number(e.target.value) || 0) })} /></td>
              </tr>
            ))}
            <tr>
              <td><strong>Revisão/Questões</strong></td><td />
              <td className="c"><input className="input num" style={{ width: 80 }} type="number" min={0} value={review} onChange={(e) => setReview(Math.max(0, Number(e.target.value) || 0))} /></td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="small muted" style={{ marginBottom: 0 }}>Total: {U.plural(total, 'bloco', 'blocos')}. A sequência é remontada com as regras de intercalação e a volta recomeça.</p>
    </Modal>
  );
}

/* resumo de uma volta do ciclo */
export function CycleSummary({ plan, loop }: { plan: Plan; loop?: number }) {
  const sum = Store.cycleSummary(plan.id, loop);
  if (!sum || !sum.entries) return <p className="muted">Ainda não há histórico desta volta.</p>;
  const rows = Store.subjects(plan.id).filter((s) => sum.bySubject[s.id]);
  return (
    <div className="stack">
      <div className="stat-strip" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
        <div className="stat"><span className="label">Tópicos avançados</span><span className="value">{sum.topics}</span></div>
        <div className="stat"><span className="label">Revisões feitas</span><span className="value">{sum.reviews}</span><span className="sub">{U.plural(sum.reviewBlocks, 'bloco', 'blocos')} de revisão</span></div>
        <div className="stat"><span className="label">Questões</span><span className="value">{sum.right + sum.wrong}</span><span className="sub">{sum.accuracy === null ? 'sem registro' : sum.accuracy + '% de acerto'}</span></div>
        <div className="stat"><span className="label">Blocos pulados</span><span className="value">{sum.skipped}</span></div>
      </div>
      {rows.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Disciplina</th><th className="r">Blocos feitos</th><th className="r">Tópicos</th><th className="r">Revisões</th><th className="r">Acertos</th></tr></thead>
            <tbody>
              {rows.map((s) => {
                const r = sum.bySubject[s.id], q = r.right + r.wrong;
                return (
                  <tr key={s.id}>
                    <td><SubjectDot s={s} /> {s.name}</td>
                    <td className="r num">{r.done}{r.skipped ? <span className="muted small"> (+{r.skipped} pulado{r.skipped > 1 ? 's' : ''})</span> : null}</td>
                    <td className="r num">{r.topics}</td>
                    <td className="r num">{r.reviews}</td>
                    <td className="r num">{q ? Math.round((r.right / q) * 100) + '% (' + r.right + '/' + q + ')' : '–'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function CycleSummaryModal({ plan, loop, onClose, onReassess }: { plan: Plan; loop: number; onClose: () => void; onReassess: () => void }) {
  return (
    <Modal title={'Ciclo ' + (loop + 1) + ' concluído'} size="wide" onClose={onClose} actions={[
      { label: 'Reavaliar dificuldades', onClick: () => { onReassess(); return false; } },
      { label: 'Seguir com o mesmo ciclo', cls: 'primary' },
    ]}>
      <p style={{ marginTop: 0 }}>Você fechou uma volta completa. A fila recomeçou do primeiro bloco.</p>
      <CycleSummary plan={plan} loop={loop} />
    </Modal>
  );
}
