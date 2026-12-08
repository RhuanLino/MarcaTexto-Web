/* Ciclo de estudos: regras puras (sem localStorage nem React), usadas pelo Store
   e cobertas pelos testes em lib/cycle.test.ts.

   - pontuação da disciplina = peso (1-3) × dificuldade (1-3)
   - blocos por disciplina = pontuação, ou o total de horas repartido pela pontuação
   - blocos de Revisão/Questões ≈ reviewPct% do total, espalhados de forma uniforme
   - a sequência intercala as disciplinas, evita repetição e afins lado a lado
   - a fila é circular: o próximo bloco é o primeiro pendente */

import type { CycleConfig, CycleItem, Subject, Topic } from './types';

export const REVIEW = 'review'; // marcador dos blocos de Revisão/Questões na sequência
export const CYCLE_REVIEW_INTERVALS = [0, 7, 30]; // 0 = já no próximo bloco de revisão

export const DEFAULT_CYCLE_CONFIG: CycleConfig = {
  blockMinutes: 60,
  mode: 'score',
  totalHours: 36,
  reviewPct: 15,
  finalStretch: false,
  finalStretchPct: 30,
};

export interface SubjectRating { id: string; weight: number; difficulty: number }

export const clampRating = (n: unknown) => Math.min(3, Math.max(1, Math.round(Number(n) || 1)));
export const subjectScore = (r: { weight: number; difficulty?: number }) => clampRating(r.weight) * clampRating(r.difficulty ?? 2);
export const effectiveReviewPct = (cfg: CycleConfig) => (cfg.finalStretch ? Math.max(cfg.reviewPct, cfg.finalStretchPct) : cfg.reviewPct);

/* Blocos de revisão para que sejam ~pct% do total (disciplinas + revisão) */
export function reviewCountFor(subjectBlocks: number, pct: number) {
  if (pct <= 0 || subjectBlocks <= 0) return 0;
  const p = Math.min(pct, 90) / 100;
  return Math.max(1, Math.round((subjectBlocks * p) / (1 - p)));
}

/* Reparte `total` blocos proporcionalmente à pontuação (maiores restos),
   com pelo menos 1 bloco por disciplina. */
export function distributeBlocks(items: { id: string; score: number }[], total: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (!items.length) return out;
  const sum = items.reduce((s, x) => s + x.score, 0) || items.length;
  total = Math.max(items.length, Math.round(total));
  const raw = items.map((x) => ({ id: x.id, raw: (total * (x.score || 1)) / sum }));
  raw.forEach((x) => { out[x.id] = Math.max(1, Math.floor(x.raw)); });
  let diff = total - Object.values(out).reduce((s, n) => s + n, 0);
  // faltam blocos: dá para quem teve o maior resto
  const byRest = [...raw].sort((a, b) => (b.raw - Math.floor(b.raw)) - (a.raw - Math.floor(a.raw)) || b.raw - a.raw);
  for (let i = 0; diff > 0; i = (i + 1) % byRest.length) { out[byRest[i].id]++; diff--; }
  // sobraram (por causa do mínimo de 1): tira de quem está mais acima do ideal
  while (diff < 0) {
    const cand = raw.filter((x) => out[x.id] > 1).sort((a, b) => (out[b.id] - b.raw) - (out[a.id] - a.raw))[0];
    if (!cand) break;
    out[cand.id]--; diff++;
  }
  return out;
}

/* Quantidade de blocos por disciplina e de revisão, conforme a configuração */
export function computeCounts(ratings: SubjectRating[], cfg: CycleConfig): { counts: Record<string, number>; review: number } {
  const pct = effectiveReviewPct(cfg);
  if (!ratings.length) return { counts: {}, review: 0 };
  if (cfg.mode === 'hours') {
    const totalBlocks = Math.max(ratings.length, Math.round((cfg.totalHours * 60) / Math.max(5, cfg.blockMinutes)));
    const review = Math.min(totalBlocks - ratings.length, pct > 0 ? Math.max(1, Math.round((totalBlocks * pct) / 100)) : 0);
    return { counts: distributeBlocks(ratings.map((r) => ({ id: r.id, score: subjectScore(r) })), totalBlocks - review), review: Math.max(0, review) };
  }
  const counts: Record<string, number> = {};
  ratings.forEach((r) => { counts[r.id] = subjectScore(r); });
  return { counts, review: reviewCountFor(Object.values(counts).reduce((s, n) => s + n, 0), pct) };
}

/* ---------- ordenação ---------- */

export type Related = Record<string, string[] | undefined>;
const isRelated = (rel: Related, a?: string, b?: string) =>
  !!a && !!b && a !== REVIEW && b !== REVIEW && a !== b && (!!rel[a]?.includes(b) || !!rel[b]?.includes(a));

/* Posições (índices) dos blocos de revisão: espaçamento uniforme na volta,
   tratando a fila como circular, com a última revisão fechando o ciclo. */
export function reviewPositions(total: number, reviews: number) {
  const out: number[] = [];
  if (reviews <= 0 || total <= 0) return out;
  reviews = Math.min(reviews, total);
  for (let k = 0; k < reviews; k++) out.push(Math.round(((k + 1) * total) / reviews) - 1);
  return out;
}

/* Penalidade de uma sequência circular: mesma disciplina lado a lado pesa 100,
   afins lado a lado 10, mesma disciplina separada só por uma revisão 1. */
export function sequencePenalty(seq: string[], rel: Related = {}) {
  const n = seq.length;
  if (n < 2) return 0;
  let p = 0;
  for (let i = 0; i < n; i++) {
    const a = seq[i], b = seq[(i + 1) % n], c = seq[(i + 2) % n];
    if (a !== REVIEW && a === b) p += 100;
    else if (isRelated(rel, a, b)) p += 10;
    if (n > 2 && a !== REVIEW && b === REVIEW && a === c) p += 1;
  }
  return p;
}

/* Monta a sequência da volta. `order` desempata (disciplinas que vêm antes
   no edital primeiro). Devolve ids de disciplina e REVIEW. */
export function buildSequence(counts: Record<string, number>, reviewCount: number, opts: { related?: Related; order?: string[] } = {}): string[] {
  const rel = opts.related || {};
  const ids = Object.keys(counts).filter((id) => counts[id] > 0);
  const order = opts.order || ids;
  const rank = (id: string) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  const M = ids.reduce((s, id) => s + counts[id], 0);
  const N = M + Math.max(0, reviewCount);
  const revAt = new Set(M ? reviewPositions(N, reviewCount) : Array.from({ length: reviewCount }, (_, i) => i));
  const placed: Record<string, number> = Object.fromEntries(ids.map((id) => [id, 0]));
  const seq: string[] = [];

  for (let i = 0; i < N; i++) {
    if (revAt.has(i)) { seq.push(REVIEW); continue; }
    const prev = seq[i - 1];
    const beforeReview = prev === REVIEW ? seq[i - 2] : undefined;
    const left = ids.filter((id) => placed[id] < counts[id]);
    // prazo ideal do próximo bloco de cada disciplina, para espalhar por igual
    const due = (id: string) => ((placed[id] + 0.5) * M) / counts[id];
    const tiers = [
      (id: string) => id !== prev && !isRelated(rel, prev, id) && id !== beforeReview && !isRelated(rel, beforeReview, id),
      (id: string) => id !== prev && !isRelated(rel, prev, id) && id !== beforeReview,
      (id: string) => id !== prev && !isRelated(rel, prev, id),
      (id: string) => id !== prev,
      () => true,
    ];
    const pool = tiers.map((t) => left.filter(t)).find((l) => l.length)!;
    // a mais urgente pelo prazo ideal; empate: a que tem mais blocos sobrando, depois a ordem do edital
    pool.sort((a, b) => due(a) - due(b) || (counts[b] - placed[b]) - (counts[a] - placed[a]) || rank(a) - rank(b));
    const pick = pool[0];
    seq.push(pick);
    placed[pick]++;
  }
  return repairSequence(seq, rel);
}

/* Melhora local: troca blocos de disciplina de lugar enquanto a penalidade cair.
   As posições de revisão não mudam. */
export function repairSequence(seq: string[], rel: Related = {}) {
  const s = seq.slice();
  let best = sequencePenalty(s, rel);
  for (let guard = 0; best > 0 && guard < 50; guard++) {
    let improved = false;
    for (let i = 0; i < s.length && best > 0; i++) {
      if (s[i] === REVIEW) continue;
      for (let j = 0; j < s.length; j++) {
        if (j === i || s[j] === REVIEW || s[j] === s[i]) continue;
        [s[i], s[j]] = [s[j], s[i]];
        const p = sequencePenalty(s, rel);
        if (p < best) { best = p; improved = true; break; }
        [s[i], s[j]] = [s[j], s[i]];
      }
    }
    if (!improved) break;
  }
  return s;
}

/* Converte a sequência em blocos do ciclo */
export function sequenceToItems(seq: string[], blockMinutes: number, uid: () => string): CycleItem[] {
  return seq.map((x) => (x === REVIEW
    ? { id: uid(), kind: 'review' as const, subjectId: '', minutes: blockMinutes, done: false, skipped: false, doneAt: null }
    : { id: uid(), kind: 'subject' as const, subjectId: x, minutes: blockMinutes, done: false, skipped: false, doneAt: null }));
}

/* Contagem atual de blocos por disciplina (e de revisão) numa lista de blocos */
export function countsFromItems(items: CycleItem[]) {
  const counts: Record<string, number> = {};
  let review = 0;
  items.forEach((it) => {
    if (blockKind(it) === 'review') review++;
    else counts[it.subjectId] = (counts[it.subjectId] || 0) + 1;
  });
  return { counts, review };
}

/* ---------- execução ---------- */
export const blockKind = (it: CycleItem) => it.kind || (it.subjectId ? 'subject' : 'review');
export const isBlockClosed = (it: CycleItem) => !!(it.done || it.skipped);
export const nextBlockIndex = (items: CycleItem[]) => items.findIndex((it) => !isBlockClosed(it));

/* Ponteiro: o primeiro tópico ainda não estudado, na ordem do edital */
export function topicPointer(sub: Pick<Subject, 'topics'> | null | undefined): Topic | null {
  return sub?.topics.find((t) => !t.teoria) || null;
}
