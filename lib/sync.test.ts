import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Store, emptyData } from './store';
import { Sync } from './sync';
import { onToast } from './toast';
import * as C from './cycle';

/* API falsa, em memória, com as regras da Greefy API que importam aqui:
   ids gerados pelo servidor, tópicos e blocos novos ganham id, cascatas ao apagar. */
/* eslint-disable @typescript-eslint/no-explicit-any */
function fakeApi() {
  let seq = 0;
  const id = () => 'srv-' + ++seq;
  const db: any = { plans: [], subjects: [], sessions: [], reviews: [], events: [], settings: {}, activePlanId: null, log: [] };
  const calls: string[] = [];
  const fail = new Set<string>();
  const withIds = (list: any[] | null | undefined, keep: (x: string) => boolean) =>
    (list || []).map((x) => ({ ...x, id: x.id && keep(x.id) ? x.id : id() }));
  const subjectOut = (s: any) => ({ ...s, topics: s.topics.map((t: any) => ({ ...t, steps: t.steps?.length ? t.steps : null })) });
  const syncTopics = (old: any[], incoming: any[]) => {
    const known = new Set(old.map((t) => t.id));
    return withIds(incoming, (x) => known.has(x)).map((t: any) => {
      const prev = old.find((o) => o.id === t.id);
      const stepIds = new Set((prev?.steps || []).map((s: any) => s.id));
      return { ...t, steps: withIds(t.steps, (x) => stepIds.has(x)) };
    });
  };

  const handle = (method: string, path: string, body: any): [number, any] => {
    const key = method + ' ' + path.replace(/srv-\d+/g, ':id').replace(/\?.*$/, '');
    calls.push(key);
    if (fail.has(key)) return [400, { status: 400, title: 'Bad Request', detail: 'Recusado no teste' }];
    let m: RegExpMatchArray | null;
    if (key === 'GET /api/me') return [200, { id: 'u1', name: 'Teste', email: 't@e.com', emoji: '', color: '#000', theme: null, activePlanId: db.activePlanId, createdAt: 0 }];
    if (key === 'GET /api/me/data') {
      return [200, {
        schema: 1, settings: db.settings, activePlanId: db.activePlanId,
        plans: db.plans.map((p: any) => ({ ...p, cycle: { ...p.cycle, log: db.log.filter((e: any) => e.planId === p.id) } })),
        subjects: db.subjects.map(subjectOut), sessions: db.sessions, reviews: db.reviews, events: db.events,
        schedule: [], simulados: [], essays: [], essayThemes: [], notifications: [],
      }];
    }
    if (key === 'PATCH /api/me/settings') { db.settings = { ...db.settings, ...body, extra: undefined }; return [200, db.settings]; }
    if (key === 'PATCH /api/me') { if (body.activePlanId) db.activePlanId = body.activePlanId; return [200, handle('GET', '/api/me', null)[1]]; }
    if (key === 'POST /api/plans') {
      const p = { id: id(), ...body, createdAt: 1, cycle: { items: [], loopStartedAt: 1, loops: 0, config: null, log: null } };
      db.plans.push(p); db.activePlanId = p.id; return [201, p];
    }
    if ((m = path.match(/^\/api\/plans\/([^/]+)\/cycle$/)) && method === 'PUT') {
      const p = db.plans.find((x: any) => x.id === m![1]);
      const known = new Set(p.cycle.items.map((x: any) => x.id));
      p.cycle = { items: withIds(body.items, (x) => known.has(x)), loops: body.loops, loopStartedAt: body.loopStartedAt, config: body.config, log: null };
      return [200, p.cycle];
    }
    if ((m = path.match(/^\/api\/plans\/([^/]+)\/cycle\/log$/))) { const e = { ...body, id: id(), planId: m[1] }; db.log.push(e); return [201, e]; }
    if ((m = path.match(/^\/api\/plans\/([^/]+)$/)) && method === 'DELETE') {
      const pid = m[1];
      db.plans = db.plans.filter((p: any) => p.id !== pid);
      db.subjects = db.subjects.filter((s: any) => s.planId !== pid);
      db.sessions = db.sessions.filter((s: any) => s.planId !== pid);
      return [204, null];
    }
    if (key === 'POST /api/subjects') {
      const s = { id: id(), ...body, order: db.subjects.filter((x: any) => x.planId === body.planId).length, topics: syncTopics([], body.topics) };
      db.subjects.push(s); return [201, subjectOut(s)];
    }
    if (key === 'PUT /api/subjects/order') {
      const pid = new URL('http://x' + path).searchParams.get('planId');
      body.ids.forEach((sid: string, i: number) => { const s = db.subjects.find((x: any) => x.id === sid); if (s) s.order = i; });
      return [200, db.subjects.filter((s: any) => s.planId === pid).sort((a: any, b: any) => a.order - b.order).map(subjectOut)];
    }
    if ((m = path.match(/^\/api\/subjects\/([^/]+)\/topics\/([^/]+)$/))) {
      const s = db.subjects.find((x: any) => x.id === m![1]);
      const old = s.topics.find((t: any) => t.id === m![2]);
      const [t] = syncTopics([old], [{ ...body, id: old.id }]);
      s.topics = s.topics.map((x: any) => (x.id === old.id ? t : x));
      return [200, { ...t, steps: t.steps.length ? t.steps : null }];
    }
    if ((m = path.match(/^\/api\/subjects\/([^/?]+)$/))) {
      const s = db.subjects.find((x: any) => x.id === m![1]);
      if (!s) return [404, { detail: 'Disciplina não encontrada' }];
      if (method === 'DELETE') {
        db.subjects = db.subjects.filter((x: any) => x !== s);
        db.sessions = db.sessions.filter((x: any) => x.subjectId !== s.id);
        db.reviews = db.reviews.filter((x: any) => x.subjectId !== s.id);
        db.plans.forEach((p: any) => { p.cycle.items = p.cycle.items.filter((it: any) => it.subjectId !== s.id); });
        return [204, null];
      }
      Object.assign(s, { ...body, planId: s.planId, topics: syncTopics(s.topics, body.topics) });
      return [200, subjectOut(s)];
    }
    if (key === 'POST /api/events/batch') { const list = body.map((e: any) => ({ ...e, id: id() })); db.events.push(...list); return [201, list]; }
    if ((m = path.match(/^\/api\/(sessions|reviews|events)(?:\/([^/]+))?$/))) {
      const coll = m[1];
      if (method === 'POST') { const x = { ...body, id: id(), createdAt: 1 }; db[coll].push(x); return [201, x]; }
      const cur = db[coll].find((x: any) => x.id === m![2]);
      if (!cur) return [404, { detail: 'Não encontrado' }];
      if (method === 'DELETE') { db[coll] = db[coll].filter((x: any) => x !== cur); return [204, null]; }
      Object.assign(cur, body); return [200, cur];
    }
    throw new Error('rota não simulada: ' + key);
  };

  const fetchFn = vi.fn(async (url: string, init: RequestInit) => {
    const u = new URL(url);
    const [status, out] = handle(init.method || 'GET', u.pathname + u.search, init.body ? JSON.parse(String(init.body)) : null);
    return new Response(status === 204 ? null : JSON.stringify(out), { status, headers: { 'Content-Type': 'application/json' } });
  });
  return { db, calls, fail, fetchFn };
}

const account = { id: 'u1', name: 'Teste', email: 't@e.com', emoji: '', color: '#000', theme: null, activePlanId: null, createdAt: 0 };
const noTmp = () => expect(JSON.stringify(Store.d)).not.toMatch(/tmp_/);
let srv: ReturnType<typeof fakeApi>;

describe('sincronização com a API', () => {
  beforeEach(() => {
    srv = fakeApi();
    vi.stubGlobal('fetch', srv.fetchFn);
    Store.adopt(account, emptyData());
  });
  afterEach(() => { Sync.stop(); vi.unstubAllGlobals(); });

  it('cria plano, disciplinas, tópicos e ciclo na ordem certa e troca os ids provisórios', async () => {
    const plan = Store.addPlan({ name: 'INSS' });
    Store.loadExample(plan.id);
    await Sync.idle();

    noTmp();
    const p = Store.plan()!;
    expect(p.id).toMatch(/^srv-/);
    expect(srv.db.plans).toHaveLength(1);
    expect(srv.db.subjects).toHaveLength(5);
    expect(srv.db.subjects.every((s: { planId: string }) => s.planId === p.id)).toBe(true);
    // ids dos tópicos e blocos são os do servidor
    expect(Store.subjects()[0].topics.map((t) => t.id)).toEqual(srv.db.subjects[0].topics.map((t: { id: string }) => t.id));
    expect(p.cycle.items.map((it) => it.id)).toEqual(srv.db.plans[0].cycle.items.map((it: { id: string }) => it.id));
    expect(p.cycle.items.every((it) => it.kind === 'review' || srv.db.subjects.some((s: { id: string }) => s.id === it.subjectId))).toBe(true);
    const order = srv.calls.map((c) => c.split(' ')[1]);
    expect(order.indexOf('/api/plans')).toBeLessThan(order.indexOf('/api/subjects'));
    expect(order.lastIndexOf('/api/subjects')).toBeLessThan(order.indexOf('/api/plans/:id/cycle'));
    // nada mais a enviar: um novo commit sem mudanças não chama a API
    const n = srv.calls.length;
    Store.commit();
    await Sync.idle();
    expect(srv.calls.length).toBe(n);
  });

  it('concluir um bloco atualiza o tópico, agenda a revisão e grava o histórico com os ids do servidor', async () => {
    const plan = Store.addPlan({ name: 'INSS' });
    Store.loadExample(plan.id);
    await Sync.idle();
    const st = Store.cycleState()!;
    const block = st.items[st.currentIndex];
    const sub = Store.subject(block.subjectId)!;
    const topic = C.topicPointer(sub)!;
    Store.completeCycleBlock(plan.id, { topicId: topic.id, topicFinished: true });
    Store.addSession({ subjectId: sub.id, topicId: topic.id, minutes: 50, type: 'questoes', right: 8, wrong: 2 });
    await Sync.idle();

    noTmp();
    const sSub = srv.db.subjects.find((s: { id: string }) => s.id === sub.id);
    expect(sSub.topics.find((t: { id: string }) => t.id === topic.id).teoria).toBe(true);
    expect(srv.calls).toContain('PUT /api/subjects/:id/topics/:id'); // só o tópico, não a disciplina inteira
    expect(srv.db.reviews.length).toBeGreaterThan(0);
    expect(srv.db.reviews[0]).toMatchObject({ subjectId: sub.id, topicId: topic.id, adaptive: true });
    expect(srv.db.log).toHaveLength(1);
    expect(srv.db.log[0].blockId).toBe(block.id);
    expect(srv.db.plans[0].cycle.items.find((it: { id: string }) => it.id === block.id).done).toBe(true);
    expect(srv.db.sessions[0]).toMatchObject({ subjectId: sub.id, topicId: topic.id, right: 8, wrong: 2 });
  });

  it('agendamentos criados juntos vão num lote só', async () => {
    Store.addEvents([
      { date: '2026-12-21', title: 'A' }, { date: '2026-12-22', title: 'B' }, { date: '2026-12-23', title: 'C' },
    ]);
    await Sync.idle();
    noTmp();
    expect(srv.calls.filter((c) => c === 'POST /api/events/batch')).toHaveLength(1);
    expect(srv.db.events.map((e: { title: string }) => e.title)).toEqual(['A', 'B', 'C']);
  });

  it('apagar disciplina e plano chega ao servidor, e itens já apagados em cascata não dão erro', async () => {
    const plan = Store.addPlan({ name: 'INSS' });
    Store.loadExample(plan.id);
    const sub = Store.subjects(plan.id)[0];
    await Sync.idle();
    Store.addSession({ subjectId: sub.id, minutes: 30, type: 'questoes' });
    await Sync.idle();
    Store.deleteSubject(sub.id);
    await Sync.idle();
    expect(srv.db.subjects).toHaveLength(4);
    expect(srv.db.sessions).toHaveLength(0);
    Store.deletePlan(Store.plan()!.id);
    await Sync.idle();
    expect(srv.db.plans).toHaveLength(0);
    expect(Sync.status).toBe('idle');
  });

  it('não reenvia para sempre quando o servidor devolve algo diferente do enviado', async () => {
    (Store.settings as unknown as Record<string, number>).extra = 1; // campo que a API descarta
    Store.settings.dailyGoalMin = 240;
    Store.commit();
    await Sync.idle();
    expect(srv.calls.filter((c) => c === 'PATCH /api/me/settings')).toHaveLength(1);
    Store.commit();
    await Sync.idle();
    expect(srv.calls.filter((c) => c === 'PATCH /api/me/settings')).toHaveLength(1);
    expect(srv.db.settings.dailyGoalMin).toBe(240);
  });

  it('se a API recusa uma alteração, avisa e recarrega os dados do servidor', async () => {
    const plan = Store.addPlan({ name: 'INSS' });
    await Sync.idle();
    const msgs: string[] = [];
    const off = onToast((t) => msgs.push(t.msg));
    srv.fail.add('POST /api/sessions');
    Store.addSession({ planId: plan.id, minutes: 30, type: 'questoes' });
    expect(Store.d.sessions).toHaveLength(1);
    await Sync.idle();
    await vi.waitFor(() => expect(Store.d.sessions).toHaveLength(0));
    off();
    expect(msgs.join(' ')).toMatch(/Recusado no teste/);
    expect(Store.plan()?.name).toBe('INSS');
  });

  it('arrastar disciplinas manda só a nova ordem', async () => {
    const plan = Store.addPlan({ name: 'INSS' });
    Store.loadExample(plan.id);
    await Sync.idle();
    const before = Store.subjects().map((s) => s.id);
    const n = srv.calls.length;
    Store.reorderSubjects(0, 2);
    await Sync.idle();
    expect(srv.calls.slice(n)).toEqual(['PUT /api/subjects/order']);
    const serverOrder = srv.db.subjects.slice().sort((a: { order: number }, b: { order: number }) => a.order - b.order).map((s: { id: string }) => s.id);
    expect(serverOrder).toEqual([before[1], before[2], before[0], before[3], before[4]]);
  });
});
