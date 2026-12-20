import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Store } from './store';
import * as U from './utils';
import * as C from './cycle';

/* localStorage em memória para o Store rodar no Node */
function fakeStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => { m.set(k, String(v)); },
    removeItem: (k: string) => { m.delete(k); },
    clear: () => m.clear(),
  };
}

let planId = '';
const ids: Record<string, string> = {};

function setup() {
  vi.stubGlobal('localStorage', fakeStorage());
  Store.load();
  const prof = Store.createProfile({ name: 'Teste' });
  Store.setActive(prof.id);
  planId = Store.addPlan({ name: 'Concurso X' }).id;
  [
    ['port', 3, 2], ['const', 3, 2], ['adm', 3, 3], ['rlm', 2, 3], ['info', 1, 2], ['leg', 2, 1],
  ].forEach(([name, weight, difficulty]) => {
    const s = Store.addSubject(planId, { name: String(name), weight: Number(weight), difficulty: Number(difficulty) }, true);
    s.topics = Store.parseTopics('1 Tópico A\n2 Tópico B\n3 Tópico C');
    ids[String(name)] = s.id;
  });
  Store.setRelated(ids.const, [ids.adm]);
  Store.generateCycle(planId, { mode: 'score' }); // os números abaixo usam um bloco por ponto
}

const state = () => Store.cycleState(planId)!;
const current = () => state().items[state().currentIndex];

describe('execução do ciclo', () => {
  beforeEach(setup);

  it('gera 36 blocos de 60 min e começa no primeiro', () => {
    const st = state();
    expect(st.blocks).toBe(36);
    expect(st.currentIndex).toBe(0);
    expect(st.items.every((it) => it.minutes === 60)).toBe(true);
    expect(Store.subject(ids.const)!.related).toContain(ids.adm);
    expect(Store.subject(ids.adm)!.related).toContain(ids.const); // afins é simétrico
  });

  it('concluir marca o bloco atual, registra data/hora e avança para o próximo', () => {
    const first = current();
    const res = Store.completeCycleBlock(planId)!;
    expect(res.block.id).toBe(first.id);
    expect(res.loopFinished).toBe(false);
    const st = state();
    expect(st.items[0].complete).toBe(true);
    expect(st.items[0].doneAt).toBeGreaterThan(0);
    expect(st.currentIndex).toBe(1);
    expect(Store.plan(planId)!.cycle.log!.at(-1)).toMatchObject({ action: 'done', blockId: first.id, loop: 0 });
  });

  it('não pula blocos: concluir sempre fecha o primeiro pendente, mesmo após reordenar', () => {
    Store.completeCycleBlock(planId);
    Store.reorderCycle(planId, 5, 1); // traz o 6º bloco para a posição 2
    const expected = state().items[1].id;
    expect(Store.completeCycleBlock(planId)!.block.id).toBe(expected);
  });

  it('pular é explícito e fica no histórico', () => {
    const b = current();
    Store.skipCycleBlock(planId);
    expect(state().items[0]).toMatchObject({ skipped: true, complete: true });
    expect(state().currentIndex).toBe(1);
    expect(Store.plan(planId)!.cycle.log!.at(-1)).toMatchObject({ action: 'skip', blockId: b.id });
  });

  it('ao concluir o último bloco, conta o ciclo, zera os status e volta ao primeiro', () => {
    let res;
    for (let i = 0; i < 36; i++) res = Store.completeCycleBlock(planId);
    expect(res!.loopFinished).toBe(true);
    expect(res!.completedLoop).toBe(0);
    const st = state();
    expect(st.loops).toBe(1);
    expect(st.currentIndex).toBe(0);
    expect(st.items.every((it) => !it.complete)).toBe(true);
    // a próxima conclusão já é registrada na volta seguinte
    Store.completeCycleBlock(planId);
    expect(Store.plan(planId)!.cycle.log!.at(-1)!.loop).toBe(1);
  });

  it('o resumo da volta conta blocos por disciplina e revisões', () => {
    for (let i = 0; i < 36; i++) Store.completeCycleBlock(planId);
    const sum = Store.cycleSummary(planId, 0)!;
    expect(sum.bySubject[ids.adm].done).toBe(9);
    expect(sum.reviewBlocks).toBe(5);
    expect(sum.skipped).toBe(0);
  });

  it('zerar a volta não conta como ciclo completo', () => {
    Store.completeCycleBlock(planId);
    Store.restartCycle(planId);
    expect(state()).toMatchObject({ currentIndex: 0, loops: 0, blocksDone: 0 });
  });

  it('itens antigos (ciclo por minutos, sem kind) viram blocos de disciplina pendentes', () => {
    Store.plan(planId)!.cycle.items = [{ id: 'old', subjectId: ids.port, minutes: 90 }];
    expect(state().items[0]).toMatchObject({ kind: 'subject', complete: false });
    expect(state().currentIndex).toBe(0);
  });
});

describe('ponteiro de tópicos', () => {
  beforeEach(setup);

  const goToSubjectBlock = (sid: string) => {
    while (current().subjectId !== sid) Store.completeCycleBlock(planId);
  };

  it('terminou o tópico: marca estudado e o ponteiro avança', () => {
    goToSubjectBlock(ids.adm);
    const sub = Store.subject(ids.adm)!;
    const t0 = C.topicPointer(sub)!;
    const res = Store.completeCycleBlock(planId, { topicId: t0.id, topicFinished: true })!;
    expect(res.topicFinished).toBe(true);
    expect(sub.topics[0].teoria).toBe(true);
    expect(C.topicPointer(sub)!.id).toBe(sub.topics[1].id);
    expect(Store.subjectProgress(sub)).toMatchObject({ done: 1, total: 3 });
  });

  it('não terminou: o ponteiro continua no mesmo tópico', () => {
    goToSubjectBlock(ids.adm);
    const sub = Store.subject(ids.adm)!;
    const t0 = C.topicPointer(sub)!;
    Store.completeCycleBlock(planId, { topicId: t0.id, topicFinished: false });
    expect(C.topicPointer(sub)!.id).toBe(t0.id);
    expect(Store.reviews(planId)).toHaveLength(0);
  });

  it('regenerar o ciclo mantém ponteiros, histórico e contador de ciclos', () => {
    goToSubjectBlock(ids.adm);
    const sub = Store.subject(ids.adm)!;
    Store.completeCycleBlock(planId, { topicId: sub.topics[0].id, topicFinished: true });
    Store.plan(planId)!.cycle.loops = 2;
    const logLen = Store.plan(planId)!.cycle.log!.length;
    Store.generateCycle(planId, { reviewPct: 30 }, { [ids.adm]: { weight: 3, difficulty: 1 } });
    expect(C.topicPointer(sub)!.id).toBe(sub.topics[1].id);
    expect(Store.plan(planId)!.cycle.log!.length).toBe(logLen);
    expect(state().loops).toBe(2);
    expect(state().currentIndex).toBe(0);
    expect(state().items.filter((it) => it.subjectId === ids.adm)).toHaveLength(3);
  });
});

describe('revisão espaçada', () => {
  beforeEach(setup);

  const finishFirstTopic = (sid: string) => {
    while (current().subjectId !== sid) Store.completeCycleBlock(planId);
    const sub = Store.subject(sid)!;
    Store.completeCycleBlock(planId, { topicId: sub.topics[0].id, topicFinished: true });
    return sub.topics[0];
  };

  const topicReviews = (topicId: string) => Store.reviews(planId).filter((r) => r.topicId === topicId);
  const pendingOf = (topicId: string) => topicReviews(topicId).filter((r) => !r.done);

  it('terminar o tópico agenda só a primeira revisão, para amanhã', () => {
    const t = finishFirstTopic(ids.port);
    expect(topicReviews(t.id)).toHaveLength(1);
    expect(topicReviews(t.id)[0]).toMatchObject({ dueDate: U.addDays(U.today(), 1), interval: 1, step: 1, source: 'cycle', adaptive: true, done: false });
    expect(Store.cycleReviewQueue(planId)).toHaveLength(0); // ainda não venceu
  });

  it('a próxima revisão sai dos acertos: alonga, repete ou volta a 1 dia', () => {
    const t = finishFirstTopic(ids.port);
    const first = pendingOf(t.id)[0];
    const n1 = Store.completeCycleReview(planId, first.id, { right: 9, wrong: 1 })!;
    expect(n1).toMatchObject({ interval: 3, step: 2, prevId: first.id, dueDate: U.addDays(U.today(), 3) });
    const n2 = Store.completeCycleReview(planId, n1.id, { right: 7, wrong: 3 })!;
    expect(n2.interval).toBe(3);
    const n3 = Store.completeCycleReview(planId, n2.id, { right: 3, wrong: 7 })!;
    expect(n3.interval).toBe(1);
    const n4 = Store.completeCycleReview(planId, n3.id)!; // sem questões: progressão padrão
    expect(n4.interval).toBe(3);
    expect(pendingOf(t.id)).toHaveLength(1);
  });

  it('desfazer uma revisão apaga a próxima que ela gerou', () => {
    const t = finishFirstTopic(ids.port);
    const first = pendingOf(t.id)[0];
    Store.completeReview(first.id);
    expect(pendingOf(t.id)).toHaveLength(1);
    Store.undoReview(first.id);
    expect(pendingOf(t.id).map((r) => r.id)).toEqual([first.id]);
  });

  it('com a prova perto, o intervalo fica em ~20% dos dias que faltam', () => {
    Store.plan(planId)!.examDate = U.addDays(U.today(), 10);
    const t = finishFirstTopic(ids.port);
    const next = Store.completeCycleReview(planId, pendingOf(t.id)[0].id, { right: 10, wrong: 0 })!;
    expect(next.interval).toBe(2);
    Store.plan(planId)!.examDate = U.addDays(U.today(), 1);
    expect(Store.completeCycleReview(planId, next.id, { right: 10, wrong: 0 })).toBeNull(); // nada no dia da prova
  });

  it('revisar pelo cronômetro também encadeia, com os acertos da sessão', () => {
    const t = finishFirstTopic(ids.port);
    const first = pendingOf(t.id)[0];
    Store.addSession({ planId, subjectId: ids.port, topicId: t.id, minutes: 20, type: 'revisao', right: 2, wrong: 8, reviewId: first.id });
    expect(pendingOf(t.id)[0]).toMatchObject({ interval: 1, prevId: first.id });
  });

  it('não duplica revisões quando o cronômetro já agendou as dele', () => {
    const sub = Store.subject(ids.port)!;
    Store.addSession({ planId, subjectId: sub.id, topicId: sub.topics[0].id, minutes: 60, type: 'teoria' }); // agenda 1, 7, 30
    finishFirstTopic(ids.port);
    expect(Store.reviews(planId).filter((r) => r.topicId === sub.topics[0].id)).toHaveLength(3);
  });

  it('a fila prioriza as revisões mais atrasadas', () => {
    Store.addReview({ planId, subjectId: ids.rlm, topicId: '', dueDate: U.addDays(U.today(), -2) });
    Store.addReview({ planId, subjectId: ids.leg, topicId: '', dueDate: U.addDays(U.today(), -10) });
    Store.addReview({ planId, subjectId: ids.info, topicId: '', dueDate: U.addDays(U.today(), 3) }); // ainda não venceu
    expect(Store.cycleReviewQueue(planId).map((r) => r.subjectId)).toEqual([ids.leg, ids.rlm]);
  });

  it('a fila alterna as disciplinas', () => {
    [-5, -4, -3].forEach((d) => Store.addReview({ planId, subjectId: ids.rlm, topicId: '', dueDate: U.addDays(U.today(), d) }));
    Store.addReview({ planId, subjectId: ids.leg, topicId: '', dueDate: U.addDays(U.today(), -1) });
    expect(Store.cycleReviewQueue(planId).map((r) => r.subjectId)).toEqual([ids.rlm, ids.leg, ids.rlm, ids.rlm]);
  });

  it('concluir revisão com questões registra acertos e entra no resumo', () => {
    const t = finishFirstTopic(ids.port);
    const r = pendingOf(t.id)[0];
    Store.completeCycleReview(planId, r.id, { right: 8, wrong: 2 });
    expect(Store.d.reviews.find((x) => x.id === r.id)).toMatchObject({ done: true, right: 8, wrong: 2 });
    expect(Store.totals(Store.sessions({ planId, subjectId: ids.port })).accuracy).toBe(80);
    const sum = Store.cycleSummary(planId, 0)!;
    expect(sum).toMatchObject({ reviews: 1, right: 8, wrong: 2, accuracy: 80, topics: 1 });
  });

  it('sem revisões pendentes, sugere as disciplinas com menor taxa de acerto', () => {
    Store.addSession({ planId, subjectId: ids.rlm, minutes: 30, type: 'questoes', right: 4, wrong: 6, createReviews: false });
    Store.addSession({ planId, subjectId: ids.port, minutes: 30, type: 'questoes', right: 9, wrong: 1, createReviews: false });
    expect(Store.cycleReviewQueue(planId)).toHaveLength(0);
    expect(Store.weakestSubjects(planId, 2).map((x) => x.s.id)).toEqual([ids.rlm, ids.port]);
  });
});

describe('roteiro do tópico', () => {
  beforeEach(setup);

  const goToAdm = () => { while (current().subjectId !== ids.adm) Store.completeCycleBlock(planId); };
  const setupRoteiro = () => {
    const t = Store.subject(ids.adm)!.topics[0];
    Store.saveRoteiro(ids.adm, t.id, ['Parte 1', 'Parte 2', 'Parte 3'], new Set());
    return t;
  };
  const studyBlock = (topicId: string, stepIds: string[]) => {
    goToAdm();
    return Store.completeCycleBlock(planId, { topicId, stepIds })!;
  };
  const revs = (topicId: string) => Store.reviews(planId).filter((r) => r.topicId === topicId);

  it('concluir uma parte mantém o tópico em aberto e agenda revisão dela', () => {
    const t = setupRoteiro();
    const res = studyBlock(t.id, [t.steps![0].id]);
    expect(res.topicFinished).toBe(false);
    expect(t.steps!.map((s) => s.done)).toEqual([true, false, false]);
    expect(t.teoria).toBe(false);
    expect(revs(t.id).map((r) => r.parts)).toEqual([['Parte 1']]);
  });

  it('a última parte conclui o tópico e as revisões próximas juntam as partes', () => {
    const t = setupRoteiro();
    studyBlock(t.id, [t.steps![0].id]);
    const res = studyBlock(t.id, [t.steps![1].id, t.steps![2].id]);
    expect(res.topicFinished).toBe(true);
    expect(t.teoria).toBe(true);
    expect(revs(t.id)).toHaveLength(1); // a revisão de amanhã junta as partes
    expect(revs(t.id)[0].parts).toEqual(['Parte 1', 'Parte 2', 'Parte 3']);
  });

  it('bloco sem nenhuma parte marcada não agenda revisão', () => {
    const t = setupRoteiro();
    studyBlock(t.id, []);
    expect(revs(t.id)).toHaveLength(0);
    expect(t.teoria).toBe(false);
  });

  it('sessão do cronômetro não marca a teoria enquanto houver partes pendentes', () => {
    const t = setupRoteiro();
    Store.addSession({ planId, subjectId: ids.adm, topicId: t.id, minutes: 60, type: 'teoria', markTopic: true });
    expect(t.teoria).toBe(false);
    Store.saveRoteiro(ids.adm, t.id, ['Parte 1'], new Set(['Parte 1']));
    expect(t.teoria).toBe(true);
  });
});
