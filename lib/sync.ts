/* Sincronização com a Greefy API.

   O Store continua síncrono: as telas leem e alteram os dados em memória e
   chamam Store.commit(). A cada commit, os dados em memória são comparados com
   a última cópia confirmada pelo servidor (shadow) e cada diferença vira uma
   chamada à API, uma de cada vez e na ordem das dependências (plano antes da
   disciplina, disciplina antes da sessão, criar antes de atualizar, apagar por
   último). Como a diferença é recalculada antes de cada chamada, várias
   alterações seguidas no mesmo item viram uma só chamada.

   Itens novos nascem com id provisório (tmp_...). Quando a API devolve o id
   definitivo, ele substitui o provisório em todos os dados, e Sync.resolve()
   traduz ids provisórios guardados fora do Store (estado de tela, URL). */

import { ApiError, http } from './api';
import { uid } from './utils';
import type {
  Account, CycleLogEntry, Essay, EssayCorrection, Plan, ProfileData, Review, Session, Settings, Simulado, Subject, Topic,
} from './types';

/* ---------- ids provisórios ---------- */
const TMP = /^tmp_[0-9a-z]{8,24}$/;
export const tmpId = () => 'tmp_' + uid();
export const isTmp = (v: unknown): v is string => typeof v === 'string' && TMP.test(v);

const aliases = new Map<string, string>();
export const resolveId = (id: string) => aliases.get(id) || id;

/* troca, em qualquer lugar dos dados, os ids antigos pelos novos */
function replaceIds(obj: unknown, map: Map<string, string>) {
  if (!map.size || !obj || typeof obj !== 'object') return;
  const walk = (o: Record<string, unknown> | unknown[]) => {
    const keys = Array.isArray(o) ? o.keys() : Object.keys(o);
    for (const k of keys) {
      const v = (o as Record<string | number, unknown>)[k];
      if (typeof v === 'string') { const r = map.get(v); if (r) (o as Record<string | number, unknown>)[k] = r; }
      else if (v && typeof v === 'object') walk(v as Record<string, unknown>);
    }
  };
  walk(obj as Record<string, unknown>);
}

/* antes de enviar: ids provisórios já confirmados viram definitivos; os ainda
   sem id no servidor saem das listas e viram '' (ou null no campo id) */
function prep<T>(v: T, key = ''): T {
  if (typeof v === 'string') {
    if (!isTmp(v)) return v;
    const r = aliases.get(v);
    return (r ?? (key === 'id' ? null : '')) as T;
  }
  if (Array.isArray(v)) return v.map((x) => prep(x, key)).filter((x, i) => !(isTmp(v[i]) && x === '')) as T;
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) out[k] = prep(x, k);
    return out as T;
  }
  return v;
}

/* JSON com as chaves em ordem, para comparar objetos */
function stable(v: unknown): string {
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().filter((k) => (v as Record<string, unknown>)[k] !== undefined)
      .map((k) => JSON.stringify(k) + ':' + stable((v as Record<string, unknown>)[k])).join(',') + '}';
  }
  return JSON.stringify(v ?? null);
}

/* ---------- formato enviado à API (também usado para comparar) ---------- */
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
const int = (v: unknown) => Math.round(Number(v) || 0);
const intOrNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : int(v));
const rating = (v: unknown) => Math.min(3, Math.max(1, int(v) || 2));

/* eslint-disable @typescript-eslint/no-explicit-any */
const P = {
  plan: (p: Plan) => ({ name: str(p.name).trim(), banca: str(p.banca), cargo: str(p.cargo), examDate: p.examDate || null }),
  cycle: (p: Plan) => {
    const c = p.cycle || ({} as Plan['cycle']);
    const cfg = c.config;
    return {
      items: (c.items || []).map((it) => ({
        id: it.id, subjectId: str(it.subjectId), minutes: int(it.minutes), kind: it.kind === 'review' ? 'review' : 'subject',
        done: !!it.done, skipped: !!it.skipped, doneAt: it.doneAt || null,
      })),
      loops: int(c.loops),
      loopStartedAt: c.loopStartedAt || null,
      config: cfg ? {
        blockMinutes: int(cfg.blockMinutes), mode: str(cfg.mode), totalHours: int(cfg.totalHours), reviewPct: int(cfg.reviewPct),
        finalStretch: !!cfg.finalStretch, finalStretchPct: int(cfg.finalStretchPct),
      } : null,
    };
  },
  log: (e: CycleLogEntry) => ({
    at: e.at, loop: int(e.loop), action: e.action, blockId: str(e.blockId), kind: e.kind || 'subject', subjectId: str(e.subjectId),
    topicId: str(e.topicId), topicFinished: e.topicFinished ?? null, reviewId: str(e.reviewId), right: intOrNull(e.right), wrong: intOrNull(e.wrong),
  }),
  topic: (t: Topic) => ({
    id: t.id, num: str(t.num), name: str(t.name), level: int(t.level), teoria: !!t.teoria, revisao: !!t.revisao, questoes: !!t.questoes,
    notes: str(t.notes), steps: t.steps?.length ? t.steps.map((s) => ({ id: s.id, name: str(s.name), done: !!s.done })) : null,
  }),
  subjectFields: (s: Subject) => ({
    planId: s.planId, name: str(s.name).trim(), color: str(s.color), weight: rating(s.weight), difficulty: rating(s.difficulty ?? 2),
    items: intOrNull(s.items), related: [...new Set(s.related || [])].filter((x) => x !== s.id).sort(),
  }),
  subject: (s: Subject) => ({ ...P.subjectFields(s), topics: (s.topics || []).map(P.topic) }),
  sessions: (s: Session) => ({
    planId: str(s.planId), subjectId: str(s.subjectId), topicId: str(s.topicId), date: s.date, startTime: str(s.startTime), minutes: int(s.minutes),
    type: s.type, right: int(s.right), wrong: int(s.wrong), pageFrom: str(s.pageFrom), pageTo: str(s.pageTo), notes: str(s.notes), source: str(s.source),
  }),
  reviews: (r: Review) => ({
    planId: str(r.planId), subjectId: str(r.subjectId), topicId: str(r.topicId), sessionId: str(r.sessionId), dueDate: r.dueDate,
    interval: intOrNull(r.interval), step: int(r.step), done: !!r.done, doneAt: r.doneAt || null, note: r.note || null,
    parts: r.parts?.length ? r.parts : null, adaptive: r.adaptive ? true : null, prevId: str(r.prevId), source: str(r.source),
    right: intOrNull(r.right), wrong: intOrNull(r.wrong),
  }),
  events: (e: any) => ({
    date: e.date, time: str(e.time), endTime: str(e.endTime), title: str(e.title), subjectId: str(e.subjectId), topicId: str(e.topicId),
    type: str(e.type), notes: str(e.notes), notify: !!e.notify, done: !!e.done, generated: !!e.generated, group: str(e.group),
  }),
  schedule: (b: any) => ({ weekday: int(b.weekday), start: str(b.start), end: str(b.end), label: str(b.label), subjectId: str(b.subjectId), notify: !!b.notify }),
  simulados: (s: Simulado) => ({
    planId: str(s.planId), name: str(s.name), date: s.date, banca: str(s.banca), minutes: int(s.minutes), total: int(s.total),
    right: int(s.right), wrong: int(s.wrong), notes: str(s.notes),
    perSubject: (s.perSubject || []).filter((x) => x.subjectId).map((x) => ({ subjectId: x.subjectId, right: int(x.right), wrong: int(x.wrong) })),
  }),
  essays: (e: Essay) => ({
    title: str(e.title), themeId: str(e.themeId), themeText: str(e.themeText), model: str(e.model),
    criteria: (e.criteria || []).map((c) => ({ name: str(c.name), max: Number(c.max) || 0 })), maxLines: int(e.maxLines), timeLimit: int(e.timeLimit),
    text: str(e.text), status: e.status || 'rascunho', timeSpentSec: int(e.timeSpentSec),
  }),
  correction: (c: EssayCorrection) => ({
    by: str(c.by), ai: !!c.ai, mode: str(c.mode), scores: c.scores || [], errors: int(c.errors), lines: int(c.lines), comments: str(c.comments), aiData: c.aiData || null,
  }),
  essayThemes: (t: any) => ({ title: str(t.title), text: str(t.text), custom: t.custom !== false }),
  notifications: (n: any) => ({ title: str(n.title), body: str(n.body), at: n.at, read: !!n.read }),
};

/* ---------- o que vem da API, no formato do front ---------- */
const KEEP_NULL = new Set(['doneAt', 'activePlanId']);
function clean<T>(v: T): T {
  if (Array.isArray(v)) return v.map(clean) as T;
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) if (x !== null || KEEP_NULL.has(k)) out[k] = clean(x);
    return out as T;
  }
  return v;
}
const normTopic = (t: any): Topic => ({ num: '', notes: '', level: 0, ...clean(t) });
const normSubject = (s: any): Subject => {
  const o = clean(s);
  return { ...o, related: o.related || [], topics: (o.topics || []).map(normTopic) };
};
const normCycle = (c: any, createdAt?: number) => {
  const o = clean(c || {});
  return {
    ...o,
    items: (o.items || []).map((it: any) => ({ ...it, doneAt: it.doneAt ?? null })),
    loopStartedAt: o.loopStartedAt ?? createdAt ?? Date.now(),
    loops: o.loops ?? 0,
    log: o.log || [],
  };
};
const normPlan = (p: any): Plan => {
  const o = clean(p);
  return { ...o, banca: o.banca || '', cargo: o.cargo || '', examDate: o.examDate || '', cycle: normCycle(p.cycle, o.createdAt) };
};
const normEssay = (e: any): Essay => {
  const o = clean(e);
  return { ...o, criteria: o.criteria || [], corrections: (o.corrections || []).map((c: any) => ({ comments: '', ...c })) };
};

type Coll = 'sessions' | 'reviews' | 'events' | 'schedule' | 'simulados' | 'essays' | 'essayThemes' | 'notifications';
const PATH: Record<Coll, string> = {
  sessions: '/api/sessions', reviews: '/api/reviews', events: '/api/events', schedule: '/api/schedule',
  simulados: '/api/simulados', essays: '/api/essays', essayThemes: '/api/essay-themes', notifications: '/api/notifications',
};
const normItem = (coll: Coll, x: any) => (coll === 'essays' ? normEssay(x) : clean(x));

export function normalizeData(raw: any, mergeSettings: (s: Partial<Settings> | undefined) => Settings): ProfileData {
  const list = (v: unknown) => (Array.isArray(v) ? v : []);
  return {
    schema: raw?.schema || 1,
    settings: mergeSettings(clean(raw?.settings || {})),
    plans: list(raw?.plans).map(normPlan),
    activePlanId: raw?.activePlanId || null,
    subjects: list(raw?.subjects).map(normSubject),
    sessions: list(raw?.sessions).map(clean),
    reviews: list(raw?.reviews).map(clean),
    events: list(raw?.events).map(clean),
    schedule: list(raw?.schedule).map(clean),
    simulados: list(raw?.simulados).map(clean),
    essays: list(raw?.essays).map(normEssay),
    essayThemes: list(raw?.essayThemes).map(clean),
    notifications: list(raw?.notifications).map(clean),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

/* ---------- motor ---------- */
export type SyncStatus = 'idle' | 'saving' | 'offline' | 'error';

interface Host {
  local(): ProfileData | null;
  emit(): void;
  /* busca tudo de novo no servidor (quando a API recusa uma alteração) */
  reload(): Promise<void>;
  onAccount(a: Account): void;
  onError(message: string): void;
}

interface Op { key: string; payload?: string; run: () => Promise<void> }

let host: Host | null = null;
let shadow: ProfileData | null = null;
let generation = 0;
let running = false;
let dirty = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retries = 0;
let status: SyncStatus = 'idle';
let version = 0;
const listeners = new Set<() => void>();
/* último corpo aceito pela API em cada atualização: se o servidor devolve algo
   um pouco diferente do enviado, não reenviamos o mesmo corpo para sempre */
const lastSent = new Map<string, string>();
let idleWaiters: (() => void)[] = [];

function setStatus(s: SyncStatus) {
  if (status === s) return;
  status = s; version++;
  listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } });
}
function settle() { idleWaiters.forEach((r) => r()); idleWaiters = []; }

function alias(map: Map<string, string>) {
  if (!map.size) return;
  map.forEach((real, old) => { aliases.set(old, real); });
  // quem já apontava para o id antigo passa a apontar para o novo
  aliases.forEach((v, k) => { const r = map.get(v); if (r) aliases.set(k, r); });
  replaceIds(host?.local(), map);
  host?.emit();
}

const byId = <T extends { id: string }>(arr: T[]) => new Map(arr.map((x) => [x.id, x] as const));
const notFound = (e: unknown) => e instanceof ApiError && e.status === 404;
async function del(path: string) {
  try { await http.del(path); } catch (e) { if (!notFound(e)) throw e; }
}
const enc = encodeURIComponent;

/* mapeia por posição os ids provisórios enviados para os devolvidos */
function mapNested(got: { id: string; steps?: { id: string }[] | null }[], out: Map<string, string>, local: { id: string; steps?: { id: string }[] }[]) {
  local.forEach((t, i) => {
    const g = got[i];
    if (!g) return;
    if (t.id !== g.id) out.set(t.id, g.id);
    (t.steps || []).forEach((s, j) => { const gs = g.steps?.[j]; if (gs && s.id !== gs.id) out.set(s.id, gs.id); });
  });
}

function nextOp(L: ProfileData, S: ProfileData): Op | null {
  const ops: Op[] = [];
  const want = (key: string, payload: unknown, run: () => Promise<void>) => {
    const p = stable(payload);
    if (lastSent.get(key) === p) return false;
    ops.push({ key, payload: p, run });
    return true;
  };

  /* configurações */
  if (stable(L.settings) !== stable(S.settings)) {
    const body = structuredClone(L.settings);
    if (want('settings', body, async () => { S.settings = { ...S.settings, ...(await http.patch<Settings>('/api/me/settings', body)) }; })) return ops[0];
  }

  const sPlans = byId(S.plans);
  const sSubs = byId(S.subjects);

  /* planos novos */
  for (const p of L.plans) {
    if (sPlans.has(p.id)) continue;
    return { key: 'plan+' + p.id, run: async () => {
      const res = normPlan(await http.post('/api/plans', prep(P.plan(p))));
      res.cycle.log = [];
      S.plans.push(res);
      S.activePlanId = res.id; // a API deixa ativo o plano criado
      alias(new Map([[p.id, res.id]]));
    } };
  }

  /* disciplinas novas e alteradas (os tópicos novos ganham id aqui) */
  for (const s of L.subjects) {
    if (isTmp(s.planId)) continue; // espera o plano
    const old = sSubs.get(s.id);
    if (!old) {
      return { key: 'subject+' + s.id, run: async () => {
        const body = prep(P.subject(s));
        const res = normSubject(await http.post('/api/subjects', body));
        S.subjects.push(res);
        const map = new Map([[s.id, res.id]]);
        mapNested(res.topics, map, s.topics);
        alias(map);
      } };
    }
    const a = P.subject(s), b = P.subject(old);
    if (stable(a) === stable(b)) continue;
    // só um tópico mudou (marcar, anotar, roteiro): atualiza só ele
    const sameShape = stable(P.subjectFields(s)) === stable(P.subjectFields(old)) && stable(a.topics.map((t) => t.id)) === stable(b.topics.map((t) => t.id));
    if (sameShape) {
      const changed = s.topics.filter((t, i) => stable(a.topics[i]) !== stable(b.topics[i]));
      for (const t of changed) {
        const body = prep(P.topic(t));
        if (want('topic:' + t.id, body, async () => {
          const res = normTopic(await http.put('/api/subjects/' + enc(s.id) + '/topics/' + enc(t.id), body));
          const sub = S.subjects.find((x) => x.id === s.id);
          if (sub) sub.topics = sub.topics.map((x) => (x.id === t.id ? res : x));
          const map = new Map<string, string>();
          mapNested([res], map, [t]);
          alias(map);
        })) return ops[ops.length - 1];
      }
      continue;
    }
    const body = prep(a);
    if (want('subject:' + s.id, body, async () => {
      const res = normSubject(await http.put('/api/subjects/' + enc(s.id), body));
      S.subjects = S.subjects.map((x) => (x.id === s.id ? { ...res, order: x.order } : x));
      const map = new Map<string, string>();
      mapNested(res.topics, map, s.topics);
      alias(map);
    })) return ops[ops.length - 1];
  }

  /* ciclo de cada plano (blocos, voltas, configuração) */
  for (const p of L.plans) {
    const old = sPlans.get(p.id);
    if (!old) continue;
    const a = P.cycle(p);
    if (stable(a) === stable(P.cycle(old))) continue;
    const body = prep(a);
    if (want('cycle:' + p.id, body, async () => {
      const res = normCycle(await http.put('/api/plans/' + enc(p.id) + '/cycle', body), old.createdAt);
      const sp = S.plans.find((x) => x.id === p.id);
      if (sp) sp.cycle = { ...res, log: sp.cycle.log || [] };
      const map = new Map<string, string>();
      (p.cycle.items || []).forEach((it, i) => { const g = res.items[i]; if (g && it.id !== g.id) map.set(it.id, g.id); });
      alias(map);
    })) return ops[ops.length - 1];
  }

  /* demais coleções: criar */
  const colls: Coll[] = ['essayThemes', 'essays', 'sessions', 'reviews', 'events', 'schedule', 'simulados', 'notifications'];
  const shadowMaps = Object.fromEntries(colls.map((c) => [c, byId(S[c] as { id: string }[])])) as Record<Coll, Map<string, { id: string }>>;
  for (const c of colls) {
    const fresh = (L[c] as { id: string }[]).filter((x) => !shadowMaps[c].has(x.id));
    if (!fresh.length) continue;
    const canon = P[c] as (x: unknown) => unknown;
    if ((c === 'events' || c === 'schedule') && fresh.length > 1) {
      return { key: c + '+batch', run: async () => {
        const res = await http.post<unknown[]>(PATH[c] + '/batch', fresh.map((x) => prep(canon(x))));
        const map = new Map<string, string>();
        res.forEach((r, i) => { const n = normItem(c, r); (S[c] as unknown[]).push(n); if (fresh[i].id !== n.id) map.set(fresh[i].id, n.id); });
        alias(map);
      } };
    }
    const item = fresh[0];
    return { key: c + '+' + item.id, run: async () => {
      const n = normItem(c, await http.post(PATH[c], prep(canon(item))));
      (S[c] as unknown[]).push(n);
      alias(new Map([[item.id, n.id]]));
    } };
  }

  /* demais coleções: atualizar (avisos não têm edição, só "marcar como lidos") */
  for (const c of colls) {
    if (c === 'notifications') continue;
    const canon = P[c] as (x: unknown) => unknown;
    for (const x of L[c] as { id: string }[]) {
      const old = shadowMaps[c].get(x.id);
      if (!old) continue;
      const a = canon(x);
      if (stable(a) === stable(canon(old))) continue;
      const body = prep(a);
      if (want(c + ':' + x.id, body, async () => {
        const n = normItem(c, await http.put(PATH[c] + '/' + enc(x.id), body));
        (S as unknown as Record<string, { id: string }[]>)[c] = (S[c] as { id: string }[]).map((y) => (y.id === x.id ? n : y));
      })) return ops[ops.length - 1];
    }
  }

  /* dados do plano (nome, banca, cargo, data da prova) */
  for (const p of L.plans) {
    const old = sPlans.get(p.id);
    if (!old) continue;
    const a = P.plan(p);
    if (stable(a) === stable(P.plan(old))) continue;
    if (want('plan:' + p.id, a, async () => {
      const res = normPlan(await http.put('/api/plans/' + enc(p.id), a));
      const sp = S.plans.find((x) => x.id === p.id);
      if (sp) Object.assign(sp, { name: res.name, banca: res.banca, cargo: res.cargo, examDate: res.examDate });
    })) return ops[ops.length - 1];
  }

  /* ordem das disciplinas */
  for (const p of L.plans) {
    if (!sPlans.has(p.id)) continue;
    const seq = (subs: Subject[]) => subs.filter((s) => s.planId === p.id).sort((x, y) => x.order - y.order).map((s) => s.id);
    // só entre as que existem dos dois lados: criar e apagar não contam como reordenar
    const both = new Set(S.subjects.map((s) => s.id));
    const a = seq(L.subjects).filter((id) => both.has(id)), b = seq(S.subjects).filter((id) => a.includes(id));
    if (a.some(isTmp) || stable(a) === stable(b)) continue;
    if (want('order:' + p.id, a, async () => {
      const res = (await http.put<unknown[]>('/api/subjects/order?planId=' + enc(p.id), { ids: a })).map(normSubject);
      const pos = new Map(res.map((s, i) => [s.id, i]));
      S.subjects.forEach((s) => { const i = pos.get(s.id); if (i !== undefined) s.order = i; });
      L.subjects.forEach((s) => { const i = pos.get(s.id); if (i !== undefined) s.order = i; });
    })) return ops[ops.length - 1];
  }

  /* plano ativo */
  if (L.activePlanId && !isTmp(L.activePlanId) && L.activePlanId !== S.activePlanId) {
    const id = L.activePlanId;
    if (want('active', id, async () => {
      const acc = await http.patch<Account>('/api/me', { activePlanId: id });
      S.activePlanId = acc.activePlanId;
      host?.onAccount(acc);
    })) return ops[ops.length - 1];
  }

  /* avisos lidos */
  const sNotifs = shadowMaps.notifications as Map<string, { id: string; read?: boolean }>;
  if (L.notifications.some((n) => n.read && sNotifs.get(n.id) && !sNotifs.get(n.id)!.read)) {
    return { key: 'read-all', run: async () => {
      await http.post('/api/notifications/read-all');
      S.notifications.forEach((n) => { n.read = true; });
    } };
  }

  /* histórico do ciclo (só cresce) */
  for (const p of L.plans) {
    const sp = sPlans.get(p.id);
    if (!sp) continue;
    const known = new Set((sp.cycle.log || []).map((e) => e.id));
    const e = (p.cycle.log || []).find((x) => !known.has(x.id));
    if (!e) continue;
    return { key: 'log+' + e.id, run: async () => {
      const res = clean(await http.post<CycleLogEntry>('/api/plans/' + enc(p.id) + '/cycle/log', prep(P.log(e))));
      const target = S.plans.find((x) => x.id === p.id);
      if (target) (target.cycle.log = target.cycle.log || []).push(res);
      alias(new Map([[e.id, res.id]]));
    } };
  }

  /* correções de redação */
  const sEssays = shadowMaps.essays as Map<string, Essay>;
  for (const e of L.essays) {
    const old = sEssays.get(e.id);
    if (!old) continue;
    const known = new Set(old.corrections.map((c) => c.id));
    const add = e.corrections.find((c) => !known.has(c.id));
    if (add) {
      return { key: 'corr+' + add.id, run: async () => {
        const res = normEssay(await http.post('/api/essays/' + enc(e.id) + '/corrections', prep(P.correction(add))));
        const created = res.corrections.filter((c) => !known.has(c.id)).pop();
        S.essays = S.essays.map((x) => (x.id === e.id ? res : x));
        if (created) alias(new Map([[add.id, created.id]]));
      } };
    }
    const mine = new Set(e.corrections.map((c) => c.id));
    const gone = old.corrections.find((c) => !mine.has(c.id));
    if (gone) {
      return { key: 'corr-' + gone.id, run: async () => {
        try {
          const res = normEssay(await http.del('/api/essays/' + enc(e.id) + '/corrections/' + enc(gone.id)));
          S.essays = S.essays.map((x) => (x.id === e.id ? res : x));
        } catch (err) {
          if (!notFound(err)) throw err;
          old.corrections = old.corrections.filter((c) => c.id !== gone.id);
        }
      } };
    }
  }

  /* apagar: primeiro o que depende dos outros */
  const lMaps = Object.fromEntries(colls.map((c) => [c, new Set((L[c] as { id: string }[]).map((x) => x.id))])) as Record<Coll, Set<string>>;
  for (const c of ['notifications', 'schedule', 'events', 'simulados', 'reviews', 'sessions', 'essays', 'essayThemes'] as Coll[]) {
    const gone = (S[c] as { id: string }[]).filter((x) => !lMaps[c].has(x.id));
    if (!gone.length) continue;
    // apagou tudo de uma vez: uma chamada só
    if ((c === 'notifications' || c === 'schedule') && !lMaps[c].size && gone.length > 1) {
      return { key: c + '-all', run: async () => { await http.del(PATH[c]); (S as unknown as Record<string, unknown[]>)[c] = []; } };
    }
    const x = gone[0];
    return { key: c + '-' + x.id, run: async () => {
      await del(PATH[c] + '/' + enc(x.id));
      (S as unknown as Record<string, { id: string }[]>)[c] = (S[c] as { id: string }[]).filter((y) => y.id !== x.id);
    } };
  }
  const lSubs = new Set(L.subjects.map((s) => s.id));
  const goneSub = S.subjects.find((s) => !lSubs.has(s.id));
  if (goneSub) {
    return { key: 'subject-' + goneSub.id, run: async () => {
      await del('/api/subjects/' + enc(goneSub.id));
      // a API apaga junto as sessões e revisões e solta agendamentos e horários
      const id = goneSub.id;
      S.subjects = S.subjects.filter((s) => s.id !== id);
      S.sessions = S.sessions.filter((s) => s.subjectId !== id);
      S.reviews = S.reviews.filter((r) => r.subjectId !== id);
      S.subjects.forEach((s) => { if (s.related) s.related = s.related.filter((x) => x !== id); });
      S.plans.forEach((p) => { p.cycle.items = p.cycle.items.filter((it) => it.subjectId !== id); });
      S.events.forEach((e) => { if (e.subjectId === id) delete e.subjectId; });
      S.schedule.forEach((b) => { if (b.subjectId === id) delete b.subjectId; });
    } };
  }
  const lPlans = new Set(L.plans.map((p) => p.id));
  const gonePlan = S.plans.find((p) => !lPlans.has(p.id));
  if (gonePlan) {
    return { key: 'plan-' + gonePlan.id, run: async () => {
      await del('/api/plans/' + enc(gonePlan.id));
      const id = gonePlan.id;
      const subIds = new Set(S.subjects.filter((s) => s.planId === id).map((s) => s.id));
      S.plans = S.plans.filter((p) => p.id !== id);
      S.subjects = S.subjects.filter((s) => s.planId !== id);
      S.sessions = S.sessions.filter((s) => s.planId !== id);
      S.reviews = S.reviews.filter((r) => r.planId !== id);
      S.simulados = S.simulados.filter((s) => s.planId !== id);
      S.events = S.events.filter((e) => !e.subjectId || !subIds.has(e.subjectId));
      S.schedule = S.schedule.filter((b) => !b.subjectId || !subIds.has(b.subjectId));
      if (S.activePlanId === id) S.activePlanId = S.plans[0]?.id || null;
    } };
  }
  return ops[0] || null;
}

async function loop() {
  if (running || !host || !shadow) return;
  running = true;
  const gen = generation;
  try {
    for (;;) {
      if (gen !== generation || !host || !shadow) return;
      dirty = false;
      const L = host.local();
      if (!L) break;
      const op = nextOp(L, shadow);
      if (!op) break;
      setStatus('saving');
      try {
        await op.run();
        if (gen !== generation) return;
        if (op.payload !== undefined) lastSent.set(op.key, op.payload);
        retries = 0;
      } catch (e) {
        if (gen !== generation) return;
        const err = e instanceof ApiError ? e : new ApiError(0, String((e as Error)?.message || e));
        if (err.status === 401) { setStatus('error'); return; }
        if (err.offline) { setStatus('offline'); retryLater(); return; }
        // a API recusou a alteração: volta para o que está no servidor
        console.error('[sync]', op.key, err);
        host.onError('Não foi possível salvar uma alteração: ' + err.message + ' Os dados foram recarregados do servidor.');
        setStatus('error');
        await host.reload();
        return;
      }
    }
    setStatus('idle');
  } finally {
    running = false;
    if (dirty && gen === generation && status !== 'offline') schedule(50);
    else if (!timer) settle();
  }
}

function retryLater() {
  if (retryTimer) clearTimeout(retryTimer);
  const wait = [3, 10, 30, 60][Math.min(retries, 3)] * 1000;
  retries++;
  retryTimer = setTimeout(() => { retryTimer = null; loop(); }, wait);
}

function schedule(delay = 300) {
  dirty = true;
  if (!host) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => { timer = null; loop(); }, delay);
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => { if (status === 'offline') { retries = 0; loop(); } });
  // avisa antes de fechar a aba com alterações ainda não enviadas
  window.addEventListener('beforeunload', (e) => { if (Sync.pending) e.preventDefault(); });
}

export const Sync = {
  /* começa a sincronizar; server é o que acabou de vir da API (já normalizado) */
  start(h: Host, server: ProfileData) {
    generation++;
    host = h;
    shadow = structuredClone(server);
    lastSent.clear();
    retries = 0;
    running = false;
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
    setStatus('idle');
    settle();
  },
  stop() {
    generation++;
    host = null; shadow = null;
    if (timer) clearTimeout(timer);
    if (retryTimer) clearTimeout(retryTimer);
    timer = retryTimer = null;
    lastSent.clear();
    setStatus('idle');
    settle();
  },
  schedule,
  resolve: resolveId,
  get status() { return status; },
  /* há alterações ainda não confirmadas pelo servidor */
  get pending() { return !!host && (status === 'saving' || status === 'offline' || dirty || !!timer); },
  /* espera tudo ser enviado (ou a API ficar fora do ar) */
  idle(): Promise<void> {
    if (!Sync.pending) return Promise.resolve();
    // a espera entra antes do laço: sem nada a enviar, ele termina na hora
    const done = new Promise<void>((r) => { idleWaiters.push(r); });
    if (status === 'offline' && !running) settle();
    else if (timer) { clearTimeout(timer); timer = null; loop(); }
    else if (!running) loop();
    return done;
  },
  retry() { retries = 0; loop(); },
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  getVersion() { return version; },
};
