import { describe, expect, it } from 'vitest';
import * as C from './cycle';
import type { CycleConfig } from './types';

/* exemplo do enunciado: peso, dificuldade → blocos */
const EXAMPLE = [
  { id: 'port', weight: 3, difficulty: 2 }, // 6
  { id: 'const', weight: 3, difficulty: 2 }, // 6
  { id: 'adm', weight: 3, difficulty: 3 }, // 9
  { id: 'rlm', weight: 2, difficulty: 3 }, // 6
  { id: 'info', weight: 1, difficulty: 2 }, // 2
  { id: 'leg', weight: 2, difficulty: 1 }, // 2
];
const RELATED = { const: ['adm'] };
const cfg = (patch: Partial<CycleConfig> = {}): CycleConfig => ({ ...C.DEFAULT_CYCLE_CONFIG, mode: 'score', ...patch });

const count = (seq: string[]) => seq.reduce<Record<string, number>>((m, x) => ((m[x] = (m[x] || 0) + 1), m), {});
const neighbours = (seq: string[]) => seq.map((x, i) => [x, seq[(i + 1) % seq.length]] as const);
const circularGaps = (seq: string[], id: string) => {
  const pos = seq.flatMap((x, i) => (x === id ? [i] : []));
  return pos.map((p, i) => (i + 1 < pos.length ? pos[i + 1] - p : seq.length - p + pos[0]));
};

describe('cálculo de blocos', () => {
  it('pontuação = peso × dificuldade, limitada a 1-3 em cada nota', () => {
    expect(C.subjectScore({ weight: 3, difficulty: 3 })).toBe(9);
    expect(C.subjectScore({ weight: 1, difficulty: 1 })).toBe(1);
    expect(C.subjectScore({ weight: 5, difficulty: 0 })).toBe(3);
    expect(C.subjectScore({ weight: 2 })).toBe(4); // dificuldade padrão 2
  });

  it('modo padrão: um bloco por ponto e ~15% de revisão (exemplo: 31 + 5 = 36)', () => {
    const { counts, review } = C.computeCounts(EXAMPLE, cfg());
    expect(counts).toEqual({ port: 6, const: 6, adm: 9, rlm: 6, info: 2, leg: 2 });
    expect(review).toBe(5);
  });

  it('a quantidade de revisão segue o percentual configurado e o modo reta final', () => {
    expect(C.computeCounts(EXAMPLE, cfg({ reviewPct: 0 })).review).toBe(0);
    expect(C.computeCounts(EXAMPLE, cfg({ reviewPct: 30 })).review).toBe(13); // 31·0,3/0,7 ≈ 13,3
    expect(C.computeCounts(EXAMPLE, cfg({ finalStretch: true, finalStretchPct: 30 })).review).toBe(13);
  });

  it('modo por horas: reparte proporcionalmente à pontuação', () => {
    const { counts, review } = C.computeCounts(EXAMPLE, cfg({ mode: 'hours', totalHours: 36, blockMinutes: 60 }));
    expect(review).toBe(5);
    expect(counts).toEqual({ port: 6, const: 6, adm: 9, rlm: 6, info: 2, leg: 2 });
  });

  it('modo por horas: fecha o total, arredonda e garante ao menos 1 bloco por disciplina', () => {
    const { counts, review } = C.computeCounts(EXAMPLE, cfg({ mode: 'hours', totalHours: 10, blockMinutes: 60 }));
    const subj = Object.values(counts).reduce((s, n) => s + n, 0);
    expect(subj + review).toBe(10);
    Object.values(counts).forEach((n) => expect(n).toBeGreaterThanOrEqual(1));
    expect(counts.adm).toBeGreaterThanOrEqual(counts.info);
  });

  it('distribuição com total menor que o número de disciplinas ainda dá 1 a cada', () => {
    const out = C.distributeBlocks([{ id: 'a', score: 9 }, { id: 'b', score: 1 }, { id: 'c', score: 1 }], 2);
    expect(out).toEqual({ a: 1, b: 1, c: 1 });
  });

  it('distribuição pelos maiores restos soma exatamente o total', () => {
    const out = C.distributeBlocks([{ id: 'a', score: 9 }, { id: 'b', score: 4 }, { id: 'c', score: 1 }], 20);
    expect(out.a + out.b + out.c).toBe(20);
    expect(out).toEqual({ a: 13, b: 6, c: 1 });
  });

  it('quem já subiu para o mínimo de 1 bloco não ganha outro na sobra', () => {
    // ideal: a 2,73 · b 1,36 · c 0,91
    const out = C.distributeBlocks([{ id: 'a', score: 6 }, { id: 'b', score: 3 }, { id: 'c', score: 2 }], 5);
    expect(out).toEqual({ a: 3, b: 1, c: 1 });
  });
});

describe('ordenação da sequência', () => {
  const { counts, review } = C.computeCounts(EXAMPLE, cfg());
  const seq = C.buildSequence(counts, review, { related: RELATED, order: EXAMPLE.map((x) => x.id) });

  it('mantém a quantidade de blocos de cada disciplina e de revisão', () => {
    expect(seq).toHaveLength(36);
    expect(count(seq)).toEqual({ ...counts, [C.REVIEW]: 5 });
  });

  it('não tem dois blocos da mesma disciplina em sequência (nem na virada do ciclo)', () => {
    neighbours(seq).forEach(([a, b]) => { if (a !== C.REVIEW) expect(a).not.toBe(b); });
  });

  it('não coloca disciplinas afins lado a lado', () => {
    neighbours(seq).forEach(([a, b]) => expect([a, b].sort().join()).not.toBe('adm,const'));
  });

  it('espalha as revisões de forma uniforme e sem revisões seguidas', () => {
    const gaps = circularGaps(seq, C.REVIEW);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(2);
    expect(Math.min(...gaps)).toBeGreaterThan(1);
  });

  it('intercala os blocos de cada disciplina ao longo do ciclo', () => {
    Object.entries(counts).forEach(([id, c]) => {
      const gaps = circularGaps(seq, id);
      // nenhum vão maior que o dobro do espaçamento ideal (+1 de folga)
      expect(Math.max(...gaps)).toBeLessThanOrEqual(Math.ceil((2 * seq.length) / c) + 1);
    });
  });

  it('é determinística', () => {
    expect(C.buildSequence(counts, review, { related: RELATED, order: EXAMPLE.map((x) => x.id) })).toEqual(seq);
    expect(C.sequencePenalty(seq, RELATED)).toBe(0);
  });

  it('com uma disciplina só, devolve os blocos sem travar', () => {
    expect(C.buildSequence({ a: 3 }, 0)).toEqual(['a', 'a', 'a']);
    expect(C.buildSequence({ a: 3 }, 3)).toEqual(['a', C.REVIEW, 'a', C.REVIEW, 'a', C.REVIEW]);
  });

  it('posições de revisão: uniformes, a última fecha o ciclo', () => {
    expect(C.reviewPositions(36, 5)).toEqual([6, 13, 21, 28, 35]); // 7º, 14º, 22º, 29º e 36º blocos
    expect(C.reviewPositions(10, 0)).toEqual([]);
  });

  it('a repetição consecutiva é corrigida mesmo quando o ponto de partida é ruim', () => {
    const fixed = C.repairSequence(['a', 'a', 'b', 'b', 'c', 'c']);
    neighbours(fixed).forEach(([x, y]) => expect(x).not.toBe(y));
  });
});

describe('ponteiro de tópicos', () => {
  it('aponta para o primeiro tópico não estudado na ordem do edital', () => {
    const t = (id: string, teoria: boolean) => ({ id, num: '', name: id, level: 1, teoria, revisao: false, questoes: false, notes: '' });
    expect(C.topicPointer({ topics: [t('1', true), t('2', false), t('3', false)] })?.id).toBe('2');
    expect(C.topicPointer({ topics: [t('1', true)] })).toBeNull();
    expect(C.topicPointer(null)).toBeNull();
  });
});

describe('ritmo do ciclo e voltas', () => {
  it('modo semana: o total de blocos cabe na meta semanal', () => {
    const { counts, review } = C.computeCounts(EXAMPLE, cfg({ mode: 'week', blockMinutes: 60 }), 15 * 60);
    expect(Object.values(counts).reduce((s, n) => s + n, 0) + review).toBe(15);
    Object.values(counts).forEach((n) => expect(n).toBeGreaterThanOrEqual(1));
    // sem meta semanal, usa o total de horas
    const alt = C.computeCounts(EXAMPLE, cfg({ mode: 'week', totalHours: 10, blockMinutes: 60 }), 0);
    expect(Object.values(alt.counts).reduce((s, n) => s + n, 0) + alt.review).toBe(10);
  });

  it('dias por volta e disciplinas que demoram mais de uma semana para voltar', () => {
    const r = C.cycleRhythm({ a: 6, b: 1 }, 1, 60, 8 * 60)!; // 8 blocos de 1 h com 8 h/semana
    expect(r.daysPerLoop).toBe(7);
    expect(r.gaps.a).toBeCloseTo(7 / 6);
    expect(r.slow).toEqual([]);
    const big = C.cycleRhythm({ a: 30, b: 1 }, 5, 60, 15 * 60)!; // 36 h de ciclo com 15 h/semana
    expect(big.daysPerLoop).toBeCloseTo(16.8);
    expect(big.slow).toEqual(['b']);
    expect(C.cycleRhythm({ a: 1 }, 0, 60, 0)).toBeNull();
  });

  it('voltas para terminar a teoria contam as partes do roteiro', () => {
    const t = (teoria: boolean, steps?: boolean[]) => ({ id: '', num: '', name: '', level: 1, teoria, revisao: false, questoes: false, notes: '', steps: steps?.map((done, i) => ({ id: String(i), name: 'p' + i, done })) });
    const sub = { topics: [t(true), t(false), t(false, [true, false, false])] };
    expect(C.pendingUnits(sub)).toBe(3); // 1 tópico sem roteiro + 2 partes pendentes
    expect(C.cyclesToFinish(sub, 2)).toBe(1.5);
    expect(C.cyclesToFinish({ topics: [t(true)] }, 2)).toBe(0);
    expect(C.cyclesToFinish(sub, 0)).toBe(Infinity);
  });
});

describe('revisão adaptativa', () => {
  it('primeira revisão no dia seguinte', () => {
    expect(C.nextReviewInterval(0, null)).toBe(1);
  });

  it('acertos altos alongam, médios repetem, baixos voltam a 1 dia', () => {
    expect(C.nextReviewInterval(1, 0.9)).toBe(3);
    expect(C.nextReviewInterval(3, 0.85)).toBe(7);
    expect(C.nextReviewInterval(7, 0.7)).toBe(7);
    expect(C.nextReviewInterval(16, 0.3)).toBe(1);
    expect(C.nextReviewInterval(40, 1)).toBe(90);
  });

  it('sem questões, segue a progressão; acaba depois de ~6 meses', () => {
    expect(C.nextReviewInterval(7, null)).toBe(16);
    expect(C.nextReviewInterval(90, null)).toBeNull(); // 225 dias passa do limite
  });

  it('teto de ~20% dos dias até a prova e nada no dia da prova', () => {
    expect(C.nextReviewInterval(7, 0.9, 10)).toBe(2);
    expect(C.nextReviewInterval(1, 0.9, 100)).toBe(3);
    expect(C.nextReviewInterval(0, null, 1)).toBeNull();
    expect(C.nextReviewInterval(0, null, 0)).toBeNull();
    expect(C.nextReviewInterval(0, null, 3)).toBe(1);
  });

  it('a fila alterna disciplinas sem perder a ordem de atraso', () => {
    const q = ['a', 'a', 'a', 'b', 'c'].map((subjectId, i) => ({ subjectId, i }));
    expect(C.interleaveBySubject(q).map((x) => x.subjectId)).toEqual(['a', 'b', 'a', 'c', 'a']);
    expect(C.interleaveBySubject([{ subjectId: 'a' }, { subjectId: 'a' }])).toHaveLength(2);
  });
});
