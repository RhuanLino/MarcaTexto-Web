/* Camada de dados: planos, disciplinas, sessões, revisões etc. da conta logada.
   Os dados vêm da Greefy API (GET /api/me/data) e ficam em memória; as telas
   leem e alteram tudo de forma síncrona e chamam commit(), que avisa as telas
   e manda as diferenças para a API em segundo plano (lib/sync.ts). */

import * as U from './utils';
import * as C from './cycle';
import { parseEditalText, parseTopicsText } from './edital';
import { buildSteps, pendingSteps, stepKey } from './roteiro';
import { toast } from './toast';
import { ApiError, Auth, api } from './api';
import { Sync, normalizeData, resolveId as R, tmpId } from './sync';
import type {
  Account, CalendarEvent, CycleConfig, CycleItem, CycleLogEntry, Essay, EssayCorrection, Plan, ProfileData, Review, ScheduleBlock, Session, Settings, Subject, Topic, Totals,
} from './types';

const SCHEMA = 1;

export const COLORS = ['#2a78d6', '#eb6834', '#1baf7a', '#eda100', '#e87ba4', '#008300', '#6250d6', '#e34948'];
export const PROFILE_COLORS = ['#2f5bea', '#d6453d', '#1f8a5b', '#b97a00', '#6250d6', '#c2417a', '#0f7c8c', '#4a5568'];
export const EMOJIS = ['📚', '🦉', '🚀', '🎯', '⚖️', '🧠', '🔥', '🌱', '🐺', '🦁', '☕', '⭐'];

export const STUDY_TYPES = [
  { id: 'teoria', label: 'Teoria' },
  { id: 'questoes', label: 'Questões' },
  { id: 'revisao', label: 'Revisão' },
  { id: 'videoaula', label: 'Videoaula' },
  { id: 'lei', label: 'Lei seca' },
  { id: 'leitura', label: 'Leitura de PDF' },
  { id: 'resumo', label: 'Resumo ou mapa' },
  { id: 'simulado', label: 'Simulado' },
] as const;
export const REVIEW_TRIGGER_TYPES = ['teoria', 'videoaula', 'leitura', 'resumo', 'lei'];

export const ESSAY_MODELS = {
  generico: {
    label: 'Por critérios (genérico)', mode: 'criterios',
    criteria: [{ name: 'Conteúdo e argumentação', max: 4 }, { name: 'Estrutura e coesão', max: 3 }, { name: 'Gramática e expressão', max: 3 }],
  },
  cebraspe: {
    label: 'CEBRASPE (nota de conteúdo menos erros)', mode: 'cebraspe',
    criteria: [
      { name: 'Apresentação e estrutura textual', max: 2 },
      { name: 'Quesito 2.1', max: 6 },
      { name: 'Quesito 2.2', max: 6 },
      { name: 'Quesito 2.3', max: 6 },
    ],
  },
  enem: {
    label: 'ENEM (5 competências)', mode: 'criterios',
    criteria: [
      { name: 'C1: Domínio da norma padrão', max: 200 },
      { name: 'C2: Compreensão da proposta e do tipo textual', max: 200 },
      { name: 'C3: Seleção e organização dos argumentos', max: 200 },
      { name: 'C4: Mecanismos linguísticos de coesão', max: 200 },
      { name: 'C5: Proposta de intervenção', max: 200 },
    ],
  },
};

export const EXAMPLE_EDITAL = [
  { name: 'Língua Portuguesa', weight: 2, topics: ['1 Compreensão e interpretação de textos', '2 Tipologia textual e gêneros textuais', '3 Ortografia oficial', '4 Acentuação gráfica', '5 Classes de palavras', '6 Emprego do sinal indicativo de crase', '7 Sintaxe da oração e do período', '8 Pontuação', '9 Concordância nominal e verbal', '10 Regência nominal e verbal', '11 Colocação pronominal', '12 Reescrita de frases e parágrafos'] },
  { name: 'Raciocínio Lógico', weight: 1, topics: ['1 Proposições e conectivos', '2 Tabelas-verdade', '3 Equivalências e negações lógicas', '4 Argumentação lógica', '5 Diagramas lógicos', '6 Análise combinatória', '7 Probabilidade', '8 Porcentagem e juros'] },
  { name: 'Direito Constitucional', weight: 2, topics: ['1 Princípios fundamentais', '2 Direitos e garantias fundamentais', '2.1 Direitos e deveres individuais e coletivos', '2.2 Direitos sociais', '2.3 Nacionalidade', '2.4 Direitos políticos', '3 Organização do Estado', '4 Administração pública', '5 Poder Legislativo', '6 Poder Executivo', '7 Poder Judiciário', '8 Funções essenciais à justiça'] },
  { name: 'Direito Administrativo', weight: 2, topics: ['1 Princípios da administração pública', '2 Organização administrativa', '3 Atos administrativos', '4 Poderes administrativos', '5 Agentes públicos', '6 Licitações e contratos (Lei 14.133/2021)', '7 Controle da administração', '8 Responsabilidade civil do Estado', '9 Improbidade administrativa', '10 Processo administrativo (Lei 9.784/1999)'] },
  { name: 'Informática', weight: 1, topics: ['1 Sistemas operacionais', '2 Editores de texto e planilhas', '3 Redes de computadores e internet', '4 Correio eletrônico', '5 Segurança da informação', '6 Computação em nuvem', '7 Noções de inteligência artificial'] },
];

function defaultSettings(): Settings {
  return {
    dailyGoalMin: 180,
    weeklyGoalMin: 1200,
    weekStudyDays: [1, 2, 3, 4, 5, 6],
    pomodoro: { focus: 25, short: 5, long: 15, every: 4, autoBreak: true, autoFocus: false },
    autoReviews: true,
    reviewIntervals: [1, 7, 30],
    notify: { enabled: false, sound: true, scheduleLead: 5, eventLead: 15, reviewTime: '08:00', goalTime: '21:00' },
    ai: { provider: 'anthropic', apiKey: '', model: '' },
    essayCharsPerLine: 70,
  };
}

export function emptyData(): ProfileData {
  return {
    schema: SCHEMA,
    settings: defaultSettings(),
    plans: [],
    activePlanId: null,
    subjects: [],
    sessions: [],
    reviews: [],
    events: [],
    schedule: [],
    simulados: [],
    essays: [],
    essayThemes: [],
    notifications: [],
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function deepMerge(base: any, extra: any): any {
  if (!extra || typeof extra !== 'object' || Array.isArray(extra)) return extra === undefined ? base : extra;
  const out = Array.isArray(base) ? base.slice() : Object.assign({}, base);
  Object.keys(extra).forEach((k) => {
    out[k] = base && typeof base[k] === 'object' && !Array.isArray(base[k]) && base[k] !== null ? deepMerge(base[k], extra[k]) : extra[k];
  });
  return out;
}

const listeners = new Set<() => void>();
let cache: ProfileData | null = null;
let account: Account | null = null;
let version = 0;

/* loading: conferindo o login; anon: precisa entrar; ready: dados carregados;
   offline: tem login, mas a API não respondeu */
export type StoreStatus = 'loading' | 'anon' | 'ready' | 'offline';

/* backup exportado pelo app (formato da versão original, com um perfil por conta) */
export interface BackupProfile { id: string; name: string; data: ProfileData }

const byId = <T extends { id: string }>(arr: T[], id: string | null | undefined) => (id ? arr.find((x) => x.id === R(id)) || null : null);

export const Store = {
  loaded: false,
  status: 'loading' as StoreStatus,
  error: '',

  /* ---------- reatividade (para useSyncExternalStore) ---------- */
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  getVersion() { return version; },
  emit() { version++; listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); },

  /* ---------- login e carregamento ---------- */
  /* abre o app: com token salvo, busca a conta e os dados */
  async init() {
    Auth.onUnauthorized(() => this.signedOut('Sua sessão expirou. Entre de novo.'));
    if (!Auth.token) { this.status = 'anon'; this.emit(); return; }
    await this.reload();
  },
  async reload() {
    try {
      const [me, data] = await Promise.all([api.me(), api.data()]);
      this.adopt(me, data);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return; // signedOut já cuidou
      this.status = cache ? 'ready' : 'offline';
      this.error = (e as Error).message;
      this.emit();
      if (cache) toast(this.error, 'bad');
    }
  },
  async login(email: string, password: string) {
    const me = await api.login(email, password);
    this.adopt(me, await api.data());
  },
  async register(f: { name: string; email: string; password: string; emoji?: string; color?: string }) {
    const me = await api.register(f);
    this.adopt(me, await api.data());
  },
  /* sync = false: só em memória (testes) */
  adopt(me: Account, raw: unknown, sync = true) {
    account = me;
    cache = normalizeData(raw, (s) => deepMerge(defaultSettings(), s || {}));
    cache.activePlanId = cache.activePlanId || me.activePlanId || null;
    this.loaded = true;
    this.status = 'ready';
    this.error = '';
    if (sync) {
      Sync.start({
        local: () => cache,
        emit: () => this.emit(),
        reload: () => this.reload(),
        onAccount: (a) => { account = a; },
        onError: (msg) => toast(msg, 'bad'),
      }, structuredClone(cache));
    }
    this.emit();
  },
  async logout() {
    await Sync.idle();
    this.signedOut();
  },
  signedOut(message?: string) {
    Sync.stop();
    Auth.clear();
    account = null;
    cache = null;
    this.loaded = false;
    this.status = 'anon';
    this.error = message || '';
    this.emit();
  },
  data(): ProfileData { return cache as ProfileData; },
  /* alterações feitas: redesenha as telas e envia à API */
  commit() { this.emit(); Sync.schedule(); },

  get d() { return this.data(); },
  get me() { return account as Account; },
  get user() { return account; },
  get settings() { return this.d.settings; },

  /* ---------- conta ---------- */
  setTheme(t: 'light' | 'dark') {
    if (!account) return;
    account.theme = t;
    this.emit();
    api.updateMe({ theme: t }).catch((e) => toast('Não foi possível salvar o tema: ' + (e as Error).message, 'bad'));
  },
  async updateAccount(patch: { name?: string; emoji?: string; color?: string }) {
    account = await api.updateMe({ ...patch, ...(patch.name !== undefined ? { name: patch.name.trim() } : {}) });
    this.emit();
    return account;
  },
  async deleteAccount() {
    await api.deleteAccount();
    this.signedOut();
  },

  /* ---------- planos (concursos) ---------- */
  plans() { return this.d.plans; },
  plan(id?: string | null): Plan | null { const d = this.d; return byId(d.plans, id || d.activePlanId); },
  addPlan(p: { name: string; banca?: string; cargo?: string; examDate?: string }) {
    const plan: Plan = {
      id: tmpId(), name: p.name.trim(), banca: p.banca || '', cargo: p.cargo || '', examDate: p.examDate || '',
      createdAt: Date.now(), cycle: { items: [], loopStartedAt: Date.now(), loops: 0 },
    };
    this.d.plans.push(plan);
    this.d.activePlanId = plan.id;
    this.commit();
    return plan;
  },
  updatePlan(id: string, patch: Partial<Plan>) { Object.assign(this.plan(id)!, patch); this.commit(); },
  deletePlan(id: string) {
    id = R(id);
    const d = this.d;
    const subIds = d.subjects.filter((s) => s.planId === id).map((s) => s.id);
    d.plans = d.plans.filter((p) => p.id !== id);
    d.subjects = d.subjects.filter((s) => s.planId !== id);
    d.sessions = d.sessions.filter((s) => s.planId !== id);
    d.reviews = d.reviews.filter((r) => r.planId !== id);
    d.simulados = d.simulados.filter((s) => s.planId !== id);
    d.events = d.events.filter((e) => !e.subjectId || !subIds.includes(e.subjectId));
    d.schedule = d.schedule.filter((e) => !e.subjectId || !subIds.includes(e.subjectId));
    if (d.activePlanId === id) d.activePlanId = d.plans[0]?.id || null;
    this.commit();
  },
  setActivePlan(id: string) { this.d.activePlanId = R(id); this.commit(); },
  loadExample(planId: string) {
    EXAMPLE_EDITAL.forEach((s, i) => {
      const sub = this.addSubject(planId, { name: s.name, weight: s.weight, color: COLORS[i % COLORS.length] }, true);
      sub.topics = this.parseTopics(s.topics.join('\n'));
    });
    this.generateCycle(planId);
  },

  /* ---------- disciplinas e tópicos ---------- */
  subjects(planId?: string | null) {
    const pid = planId ? R(planId) : this.d.activePlanId;
    return this.d.subjects.filter((s) => s.planId === pid).sort((a, b) => a.order - b.order);
  },
  subject(id: string | undefined): Subject | null { return byId(this.d.subjects, id); },
  addSubject(planId: string, s: { name: string; color?: string; weight?: number; difficulty?: number }, silent?: boolean) {
    planId = R(planId);
    const list = this.subjects(planId);
    const sub: Subject = {
      id: tmpId(), planId, name: s.name.trim(), color: s.color || COLORS[list.length % COLORS.length],
      weight: Number(s.weight) || 1, difficulty: C.clampRating(s.difficulty ?? 2), related: [], order: list.length, topics: [], createdAt: Date.now(),
    };
    this.d.subjects.push(sub);
    if (!silent) this.commit();
    return sub;
  },
  updateSubject(id: string, patch: Partial<Subject>) { Object.assign(this.subject(id)!, patch); this.commit(); },
  deleteSubject(id: string) {
    id = R(id);
    const d = this.d;
    d.subjects = d.subjects.filter((s) => s.id !== id);
    d.sessions = d.sessions.filter((s) => s.subjectId !== id);
    d.reviews = d.reviews.filter((r) => r.subjectId !== id);
    d.plans.forEach((p) => { p.cycle.items = p.cycle.items.filter((it) => it.subjectId !== id); });
    d.subjects.forEach((s) => { if (s.related) s.related = s.related.filter((x) => x !== id); });
    d.events.forEach((e) => { if (e.subjectId === id) e.subjectId = ''; });
    d.schedule.forEach((e) => { if (e.subjectId === id) e.subjectId = ''; });
    this.commit();
  },
  /* reordenação (arrastar e soltar): leva o item da posição `from` para `to` */
  reorderSubjects(from: number, to: number, planId?: string) {
    const list = this.subjects(planId);
    if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return;
    const [s] = list.splice(from, 1);
    list.splice(to, 0, s);
    list.forEach((x, k) => { x.order = k; });
    this.commit();
  },
  reorderTopics(subjectId: string, from: number, to: number) {
    const s = this.subject(subjectId);
    if (!s || from === to || from < 0 || to < 0 || from >= s.topics.length || to >= s.topics.length) return;
    const [t] = s.topics.splice(from, 1);
    s.topics.splice(to, 0, t);
    this.commit();
  },
  /* disciplinas afins (relação simétrica) */
  setRelated(id: string, relatedIds: string[]) {
    id = R(id);
    relatedIds = relatedIds.map(R);
    const subs = this.d.subjects.filter((s) => s.planId === this.subject(id)?.planId);
    subs.forEach((s) => {
      if (s.id === id) { s.related = relatedIds.filter((x) => x !== id); return; }
      const want = relatedIds.includes(s.id);
      const has = (s.related || []).includes(id);
      if (want && !has) s.related = [...(s.related || []), id];
      if (!want && has) s.related = (s.related || []).filter((x) => x !== id);
    });
    this.commit();
  },
  topic(subjectId: string, topicId: string): Topic | null {
    const s = this.subject(subjectId);
    return s ? byId(s.topics, topicId) : null;
  },

  /* roteiro do tópico: troca a lista de partes; com todas feitas, o tópico fica estudado */
  saveRoteiro(subjectId: string, topicId: string, names: string[], done: Set<string>) {
    const t = this.topic(subjectId, topicId);
    if (!t) return;
    t.steps = buildSteps(t.steps || [], names, new Set([...done].map(stepKey)), tmpId);
    if (!t.steps.length) delete t.steps;
    else if (!pendingSteps(t).length) t.teoria = true;
    this.commit();
  },

  /* Lê tópicos colados do edital (numerados ou não, um por linha ou no mesmo
     parágrafo). As regras ficam em lib/edital.ts. */
  parseTopics(text: string): Topic[] {
    return parseTopicsText(text).map((t) => ({ id: tmpId(), ...t, teoria: false, revisao: false, questoes: false, notes: '' }));
  },
  /* Conteúdo programático inteiro: reconhece as disciplinas sozinho (# continua valendo) */
  parseFullEdital(text: string) {
    return parseEditalText(text).map((b) => ({
      name: b.name,
      topics: b.topics.map((t) => ({ id: tmpId(), ...t, teoria: false, revisao: false, questoes: false, notes: '' })),
    }));
  },

  /* ---------- sessões de estudo ---------- */
  addSession(s: Partial<Session> & { markTopic?: boolean; reviewId?: string; createReviews?: boolean }) {
    const d = this.d;
    const { markTopic, reviewId, createReviews, ...rest } = s;
    // ids guardados fora do Store (cronômetro, tela aberta) podem ser provisórios já trocados
    (["planId", "subjectId", "topicId"] as const).forEach((k) => { if (rest[k]) rest[k] = R(rest[k]!); });
    const sess: Session = Object.assign({
      id: tmpId(), planId: d.activePlanId || '', subjectId: '', topicId: '', date: U.today(), startTime: '', minutes: 0,
      type: 'teoria', right: 0, wrong: 0, pageFrom: '', pageTo: '', notes: '', createdAt: Date.now(), source: 'manual',
    } as Session, rest);
    sess.minutes = Math.max(0, Math.round(Number(sess.minutes) || 0));
    sess.right = Math.max(0, Number(sess.right) || 0);
    sess.wrong = Math.max(0, Number(sess.wrong) || 0);
    d.sessions.push(sess);

    if (markTopic && sess.topicId) {
      const t = this.topic(sess.subjectId, sess.topicId);
      if (t) {
        if (sess.type === 'questoes') t.questoes = true;
        else if (sess.type === 'revisao') t.revisao = true;
        else if (!pendingSteps(t).length) t.teoria = true; // com roteiro, o tópico só fecha pelas partes
      }
    }
    if (reviewId) this.completeReview(reviewId, true, { right: sess.right, wrong: sess.wrong });
    if (d.settings.autoReviews && REVIEW_TRIGGER_TYPES.includes(sess.type) && sess.subjectId && createReviews !== false) {
      this.scheduleReviews(sess);
    }
    this.commit();
    return sess;
  },
  updateSession(id: string, patch: Partial<Session>) {
    const s = byId(this.d.sessions, id)!;
    Object.assign(s, patch);
    s.minutes = Math.max(0, Math.round(Number(s.minutes) || 0));
    this.commit();
  },
  deleteSession(id: string) {
    id = R(id);
    const d = this.d;
    d.sessions = d.sessions.filter((s) => s.id !== id);
    d.reviews = d.reviews.filter((r) => r.sessionId !== id || r.done);
    this.commit();
  },
  sessions(opts: { planId?: string; from?: string; to?: string; subjectId?: string; topicId?: string; type?: string } = {}) {
    return this.d.sessions.filter((s) =>
      (!opts.planId || s.planId === opts.planId) &&
      (!opts.from || s.date >= opts.from) &&
      (!opts.to || s.date <= opts.to) &&
      (!opts.subjectId || s.subjectId === opts.subjectId) &&
      (!opts.topicId || s.topicId === opts.topicId) &&
      (!opts.type || s.type === opts.type),
    );
  },

  /* ---------- revisões ---------- */
  scheduleReviews(sess: Session) {
    const ints = (this.d.settings.reviewIntervals || []).map(Number).filter((n) => n > 0);
    ints.forEach((n, i) => {
      const dueDate = U.addDays(sess.date, n);
      if (sess.topicId && this.hasPendingReviewNear(sess.subjectId, sess.topicId, dueDate)) return;
      this.d.reviews.push({
        id: tmpId(), planId: sess.planId, subjectId: sess.subjectId, topicId: sess.topicId || '', sessionId: sess.id,
        dueDate, interval: n, step: i + 1, done: false, doneAt: null, createdAt: Date.now(),
      });
    });
  },
  /* evita revisão duplicada do mesmo tópico (cronômetro e ciclo agendando juntos) */
  hasPendingReviewNear(subjectId: string, topicId: string, dueDate: string, days = 3) {
    return !!this.pendingReviewNear(subjectId, topicId, dueDate, days);
  },
  pendingReviewNear(subjectId: string, topicId: string, dueDate: string, days = 3) {
    return this.d.reviews.find((r) => !r.done && r.subjectId === subjectId && r.topicId === topicId && Math.abs(U.diffDays(r.dueDate, dueDate)) <= days);
  },
  /* dias até a prova do plano (null sem data) */
  daysToExam(planId?: string, from = U.today()) {
    const p = this.plan(planId);
    return p?.examDate ? U.diffDays(from, p.examDate) : null;
  },
  /* Revisão espaçada do ciclo: a primeira no dia seguinte; as próximas saem dos
     acertos de cada revisão (C.nextReviewInterval), encadeadas em completeReview */
  scheduleTopicReviews(planId: string, subjectId: string, topicId: string, date = U.today(), parts: string[] = []) {
    return this.pushCycleReview({ planId, subjectId, topicId, interval: C.nextReviewInterval(0, null, this.daysToExam(planId, date)), step: 1, date, parts });
  },
  /* agenda uma revisão do ciclo; se já houver outra do tópico por perto, junta as partes nela */
  pushCycleReview(o: { planId: string; subjectId: string; topicId: string; interval: number | null; step: number; date: string; parts?: string[]; prevId?: string }) {
    if (o.interval === null) return null;
    const dueDate = U.addDays(o.date, o.interval);
    const parts = o.parts || [];
    const near = this.pendingReviewNear(o.subjectId, o.topicId, dueDate, Math.max(1, Math.round(o.interval / 4)));
    if (near) {
      if (parts.length) near.parts = [...new Set([...(near.parts || []), ...parts])];
      return near;
    }
    const r: Review = {
      id: tmpId(), planId: o.planId, subjectId: o.subjectId, topicId: o.topicId, sessionId: '', dueDate, interval: o.interval, step: o.step,
      done: false, doneAt: null, createdAt: Date.now(), source: 'cycle', adaptive: true,
      ...(parts.length ? { parts } : {}), ...(o.prevId ? { prevId: o.prevId } : {}),
    };
    this.d.reviews.push(r);
    return r;
  },
  addReview(r: Partial<Review>) {
    this.d.reviews.push(Object.assign({ id: tmpId(), planId: this.d.activePlanId, done: false, doneAt: null, step: 0, interval: 0, sessionId: '', createdAt: Date.now() }, r) as Review);
    this.commit();
  },
  /* conclui a revisão; as do ciclo agendam a próxima conforme os acertos (devolvida) */
  completeReview(id: string, silent?: boolean, q: { right?: number; wrong?: number } = {}) {
    const r = byId(this.d.reviews, id);
    if (!r) return null;
    if ((q.right || 0) + (q.wrong || 0) > 0) { r.right = q.right || 0; r.wrong = q.wrong || 0; }
    r.done = true; r.doneAt = Date.now();
    if (r.topicId) { const t = this.topic(r.subjectId, r.topicId); if (t) t.revisao = true; }
    let next: Review | null = null;
    if (r.adaptive) {
      const total = (r.right || 0) + (r.wrong || 0);
      const accuracy = total ? (r.right || 0) / total : null;
      next = this.pushCycleReview({
        planId: r.planId, subjectId: r.subjectId, topicId: r.topicId, interval: C.nextReviewInterval(r.interval, accuracy, this.daysToExam(r.planId)),
        step: r.step + 1, date: U.today(), parts: r.parts, prevId: r.id,
      });
    }
    if (!silent) this.commit();
    return next;
  },
  undoReview(id: string) {
    const r = byId(this.d.reviews, id);
    if (!r) return;
    r.done = false; r.doneAt = null;
    this.d.reviews = this.d.reviews.filter((x) => x.prevId !== r.id || x.done); // a próxima que ela tinha gerado
    this.commit();
  },
  postponeReview(id: string, days: number) {
    const r = byId(this.d.reviews, id);
    if (r) { r.dueDate = U.addDays(U.today() > r.dueDate ? U.today() : r.dueDate, days); this.commit(); }
  },
  deleteReview(id: string) { this.d.reviews = this.d.reviews.filter((r) => r.id !== R(id)); this.commit(); },
  reviews(planId?: string) { const pid = planId ? R(planId) : this.d.activePlanId; return this.d.reviews.filter((r) => r.planId === pid); },
  pendingReviews(planId?: string, until?: string) {
    until = until || U.today();
    return this.reviews(planId).filter((r) => !r.done && r.dueDate <= until!).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  },

  /* ---------- ciclo de estudos ----------
     Fila circular de blocos (lib/cycle.ts tem as regras). O próximo bloco é o
     primeiro pendente; concluir avança, e ao fechar o último a volta termina,
     o contador de ciclos sobe e os status zeram. Nada depende de datas. */
  cycleConfig(planId?: string): CycleConfig {
    const p = this.plan(planId);
    return Object.assign({}, C.DEFAULT_CYCLE_CONFIG, p?.cycle.config || {});
  },
  cycleState(planId?: string) {
    const plan = this.plan(planId);
    if (!plan) return null;
    const items = (plan.cycle.items || []).map((it) => {
      const complete = C.isBlockClosed(it);
      return { ...it, kind: C.blockKind(it), done: complete ? it.minutes : 0, complete, skipped: !!it.skipped, doneAt: it.doneAt || null };
    });
    const currentIndex = C.nextBlockIndex(plan.cycle.items || []);
    return {
      plan, items, currentIndex,
      total: U.sum(items, (x) => x.minutes), done: U.sum(items, (x) => x.done),
      blocksDone: items.filter((x) => x.complete).length, blocks: items.length,
      loops: plan.cycle.loops || 0,
    };
  },
  /* Gera (ou regenera) o ciclo. Mantém ponteiros de tópico, histórico e voltas. */
  generateCycle(planId: string, cfg?: Partial<CycleConfig>, ratings?: Record<string, { weight: number; difficulty: number }>) {
    const plan = this.plan(planId)!;
    const config = Object.assign(this.cycleConfig(planId), cfg || {});
    const subs = this.subjects(planId);
    subs.forEach((s) => {
      const r = ratings?.[s.id];
      if (r) { s.weight = C.clampRating(r.weight); s.difficulty = C.clampRating(r.difficulty); }
    });
    const { counts, review } = C.computeCounts(subs.map((s) => ({ id: s.id, weight: s.weight, difficulty: s.difficulty ?? 2 })), config, this.d.settings.weeklyGoalMin);
    plan.cycle.config = config;
    this.setCycleCounts(planId, counts, review);
  },
  /* Ajuste manual da quantidade de blocos: remonta a sequência e recomeça a volta */
  setCycleCounts(planId: string, counts: Record<string, number>, review: number) {
    const plan = this.plan(planId)!;
    const config = this.cycleConfig(planId);
    const subs = this.subjects(planId);
    const related: C.Related = Object.fromEntries(subs.map((s) => [s.id, s.related || []]));
    const clean = Object.fromEntries(subs.map((s) => [s.id, Math.max(0, Math.round(counts[s.id] || 0))]));
    const seq = C.buildSequence(clean, Math.max(0, Math.round(review)), { related, order: subs.map((s) => s.id) });
    plan.cycle.items = C.sequenceToItems(seq, config.blockMinutes, tmpId);
    plan.cycle.config = config;
    plan.cycle.loopStartedAt = Date.now();
    this.commit();
  },
  setCycleItems(planId: string, items: CycleItem[]) {
    const p = this.plan(planId)!;
    p.cycle.items = items;
    p.cycle.loopStartedAt = Date.now();
    this.commit();
  },
  /* reordenação manual (arrastar e soltar) */
  reorderCycle(planId: string, from: number, to: number) {
    const items = this.plan(planId)!.cycle.items;
    if (from === to || from < 0 || to < 0 || from >= items.length || to >= items.length) return;
    const [it] = items.splice(from, 1);
    items.splice(to, 0, it);
    this.commit();
  },
  moveCycleItem(planId: string, id: string, dir: number) {
    const items = this.plan(planId)!.cycle.items;
    const i = items.findIndex((x) => x.id === R(id));
    if (i >= 0) this.reorderCycle(planId, i, i + dir);
  },
  removeCycleItem(planId: string, id: string) {
    const p = this.plan(planId)!;
    p.cycle.items = p.cycle.items.filter((x) => x.id !== id);
    this.commit();
  },
  setBlockMinutes(planId: string, minutes: number) {
    const p = this.plan(planId)!;
    const m = Math.max(5, Math.round(minutes) || 60);
    p.cycle.config = Object.assign(this.cycleConfig(planId), { blockMinutes: m });
    p.cycle.items.forEach((it) => { it.minutes = m; });
    this.commit();
  },
  /* zera a volta atual sem contar como ciclo completo */
  restartCycle(planId?: string) {
    const p = this.plan(planId)!;
    p.cycle.items.forEach((it) => { it.done = false; it.skipped = false; it.doneAt = null; });
    p.cycle.loopStartedAt = Date.now();
    this.commit();
  },
  logCycle(planId: string, e: Omit<CycleLogEntry, 'id' | 'at' | 'loop'>) {
    const p = this.plan(planId)!;
    const log = (p.cycle.log = p.cycle.log || []);
    log.push({ id: tmpId(), at: Date.now(), loop: p.cycle.loops || 0, ...e });
    if (log.length > 3000) p.cycle.log = log.slice(-3000);
  },
  /* fecha o bloco atual; se era o último, termina a volta */
  closeCycleBlock(planId: string, action: 'done' | 'skip', extra: { topicId?: string; topicFinished?: boolean; stepIds?: string[] } = {}) {
    const p = this.plan(planId);
    if (!p) return null;
    const i = C.nextBlockIndex(p.cycle.items);
    if (i < 0) return null;
    const it = p.cycle.items[i];
    const kind = C.blockKind(it);
    if (action === 'done') { it.done = true; it.skipped = false; } else { it.skipped = true; it.done = false; }
    it.doneAt = Date.now();
    let topicFinished = false;
    const t = action === 'done' && kind === 'subject' && extra.topicId ? this.topic(it.subjectId, extra.topicId) : null;
    if (t && !t.teoria) {
      const studied = pendingSteps(t).filter((s) => extra.stepIds?.includes(s.id));
      studied.forEach((s) => { s.done = true; });
      topicFinished = !!extra.topicFinished || (studied.length > 0 && !pendingSteps(t).length);
      if (topicFinished) t.teoria = true;
      if (topicFinished || studied.length) this.scheduleTopicReviews(p.id, it.subjectId, t.id, U.today(), studied.map((s) => s.name));
    }
    this.logCycle(p.id, { action, blockId: it.id, kind, subjectId: it.subjectId, topicId: extra.topicId || '', topicFinished });
    let loopFinished = false;
    if (C.nextBlockIndex(p.cycle.items) < 0) {
      loopFinished = true;
      p.cycle.loops = (p.cycle.loops || 0) + 1;
      p.cycle.items.forEach((x) => { x.done = false; x.skipped = false; x.doneAt = null; });
      p.cycle.loopStartedAt = Date.now();
    }
    this.commit();
    return { block: it, index: i, loopFinished, completedLoop: loopFinished ? p.cycle.loops - 1 : null, topicFinished };
  },
  completeCycleBlock(planId: string, opts: { topicId?: string; topicFinished?: boolean; stepIds?: string[] } = {}) { return this.closeCycleBlock(planId, 'done', opts); },
  skipCycleBlock(planId: string) { return this.closeCycleBlock(planId, 'skip'); },
  /* revisão feita num bloco de Revisão/Questões, com questões opcionais */
  completeCycleReview(planId: string, reviewId: string, q: { right?: number; wrong?: number } = {}) {
    const r = byId(this.d.reviews, reviewId);
    if (!r) return null;
    const right = Math.max(0, Math.round(Number(q.right) || 0)), wrong = Math.max(0, Math.round(Number(q.wrong) || 0));
    if (right || wrong) {
      r.right = right; r.wrong = wrong;
      // entra nas estatísticas de acerto como uma sessão de revisão sem tempo
      this.d.sessions.push({
        id: tmpId(), planId: r.planId, subjectId: r.subjectId, topicId: r.topicId, date: U.today(), startTime: '', minutes: 0,
        type: 'revisao', right, wrong, pageFrom: '', pageTo: '', notes: '', createdAt: Date.now(), source: 'ciclo',
      });
    }
    const next = this.completeReview(reviewId, true);
    this.logCycle(planId, { action: 'review', blockId: '', kind: 'review', subjectId: r.subjectId, topicId: r.topicId, reviewId, right, wrong });
    this.commit();
    return next;
  },
  /* fila de revisões do bloco de revisão: vencidas, as mais atrasadas primeiro,
     alternando as disciplinas (questões misturadas rendem mais que em sequência) */
  cycleReviewQueue(planId?: string, subjectId?: string) {
    return C.interleaveBySubject(this.pendingReviews(planId).filter((r) => !subjectId || r.subjectId === subjectId));
  },
  /* sem revisão pendente: disciplinas com menor taxa de acerto (sem dados por último) */
  weakestSubjects(planId?: string, n = 3) {
    return this.subjects(planId)
      .map((s) => ({ s, t: this.totals(this.sessions({ planId: s.planId, subjectId: s.id })) }))
      .sort((a, b) => (a.t.accuracy ?? 101) - (b.t.accuracy ?? 101) || b.s.weight - a.s.weight)
      .slice(0, n);
  },
  /* resumo de uma volta (padrão: a última completa) */
  cycleSummary(planId?: string, loop?: number) {
    const p = this.plan(planId);
    if (!p) return null;
    const l = loop ?? Math.max(0, (p.cycle.loops || 0) - 1);
    const log = (p.cycle.log || []).filter((e) => e.loop === l);
    const bySubject: Record<string, { done: number; skipped: number; topics: number; right: number; wrong: number; reviews: number }> = {};
    const row = (id: string) => (bySubject[id] = bySubject[id] || { done: 0, skipped: 0, topics: 0, right: 0, wrong: 0, reviews: 0 });
    let reviewBlocks = 0, skipped = 0, reviews = 0, right = 0, wrong = 0, topics = 0;
    log.forEach((e) => {
      if (e.action === 'review') { reviews++; right += e.right || 0; wrong += e.wrong || 0; const r = row(e.subjectId); r.reviews++; r.right += e.right || 0; r.wrong += e.wrong || 0; return; }
      if (e.action === 'skip') { skipped++; if (e.kind === 'subject') row(e.subjectId).skipped++; return; }
      if (e.kind === 'review') reviewBlocks++;
      else { const r = row(e.subjectId); r.done++; if (e.topicFinished) { r.topics++; topics++; } }
    });
    const q = right + wrong;
    return { loop: l, entries: log.length, bySubject, reviewBlocks, skipped, reviews, topics, right, wrong, accuracy: q ? Math.round((right / q) * 100) : null };
  },

  /* ---------- cronograma, horários, simulados, redações ---------- */
  upsert<K extends 'events' | 'schedule' | 'simulados' | 'essays' | 'essayThemes'>(collection: K, item: Partial<ProfileData[K][number]> & { id?: string }) {
    const arr = this.d[collection] as { id: string }[];
    if (item.id) {
      const i = arr.findIndex((x) => x.id === R(item.id!));
      if (i >= 0) { arr[i] = Object.assign(arr[i], item); this.commit(); return arr[i]; }
    }
    const obj = Object.assign({ id: tmpId(), createdAt: Date.now() }, item);
    arr.push(obj as { id: string });
    this.commit();
    return obj;
  },
  remove(collection: 'events' | 'schedule' | 'simulados' | 'essays' | 'essayThemes', id: string) {
    (this.d as unknown as Record<string, { id: string }[]>)[collection] = (this.d[collection] as { id: string }[]).filter((x) => x.id !== R(id));
    this.commit();
  },
  /* redações */
  essay(id: string) { return byId(this.d.essays, id); },
  updateEssay(id: string, patch: Partial<Essay>, touch = true) {
    const e = this.essay(id);
    if (!e) return;
    Object.assign(e, patch, touch ? { updatedAt: Date.now() } : {});
    this.commit();
  },
  addCorrection(id: string, c: Omit<EssayCorrection, 'id' | 'createdAt'>) {
    const e = this.essay(id);
    if (!e) return;
    e.corrections.push({ id: tmpId(), createdAt: Date.now(), ...c });
    e.status = 'corrigida';
    this.commit();
  },
  removeCorrection(id: string, cid: string) {
    const e = this.essay(id);
    if (!e) return;
    e.corrections = e.corrections.filter((c) => c.id !== R(cid));
    if (!e.corrections.length && e.status === 'corrigida') e.status = 'concluida';
    this.commit();
  },
  /* agendamentos do cronograma */
  addEvents(list: Omit<CalendarEvent, 'id' | 'createdAt'>[]) {
    list.forEach((e) => this.d.events.push({ id: tmpId(), createdAt: Date.now(), ...e } as CalendarEvent));
    this.commit();
  },
  setEventDone(id: string, done: boolean) {
    const ev = byId(this.d.events, id);
    if (ev) { ev.done = done; this.commit(); }
  },
  /* Preenche os horários fixos com as disciplinas do ciclo, a partir da etapa atual.
     Horários com disciplina própria são mantidos. Devolve quantos foram criados. */
  generateEventsFromCycle(from: string, weeks: number, clear: boolean) {
    const d = this.d;
    const cyc = this.cycleState();
    if (!cyc || !cyc.items.length) return 0;
    if (clear) d.events = d.events.filter((e) => !(e.generated && e.date >= from && !e.done));
    let idx = Math.max(0, cyc.currentIndex), n = 0;
    U.range(from, U.addDays(from, weeks * 7 - 1)).forEach((day) => {
      d.schedule.filter((b) => Number(b.weekday) === U.weekday(day)).sort((a, b) => a.start.localeCompare(b.start)).forEach((b) => {
        if (day === U.today() && b.end <= U.timeNow()) return;
        let sid = b.subjectId;
        let title = '';
        if (!sid) {
          const it = cyc.items[idx % cyc.items.length]; idx++;
          sid = it.subjectId;
          if (it.kind === 'review') title = 'Revisão/Questões';
        }
        d.events.push({
          id: tmpId(), createdAt: Date.now(), date: day, time: b.start, endTime: b.end, type: 'estudo', subjectId: sid, topicId: '',
          title: title || this.subject(sid)?.name || 'Estudo', notes: '', notify: false, done: false, generated: true,
        });
        n++;
      });
    });
    this.commit();
    return n;
  },
  /* horários da semana */
  addScheduleBlocks(list: Omit<ScheduleBlock, 'id' | 'createdAt'>[]) {
    list.forEach((b) => this.d.schedule.push({ id: tmpId(), createdAt: Date.now(), ...b } as ScheduleBlock));
    this.commit();
  },
  clearSchedule() { this.d.schedule = []; this.commit(); },
  /* horários fixos de um dia, sem os que já viraram agendamento gerado pelo ciclo */
  blocksForDay(day: string) {
    const d = this.d;
    const gen = d.events.filter((e) => e.date === day && e.generated).map((e) => e.time);
    return d.schedule.filter((b) => Number(b.weekday) === U.weekday(day) && !gen.includes(b.start)).sort((a, b) => a.start.localeCompare(b.start));
  },

  /* ---------- notificações internas ---------- */
  pushNotif(title: string, body = '') {
    const d = this.d; if (!d) return;
    d.notifications.unshift({ id: tmpId(), title, body, at: Date.now(), read: false });
    d.notifications = d.notifications.slice(0, 60);
    this.commit();
  },
  markNotifsRead() { this.d.notifications.forEach((n) => { n.read = true; }); this.commit(); },
  clearNotifs() { this.d.notifications = []; this.commit(); },

  /* ---------- estatísticas ---------- */
  minutesByDate(sessions: Session[]) { const m: Record<string, number> = {}; sessions.forEach((s) => { m[s.date] = (m[s.date] || 0) + s.minutes; }); return m; },
  streak() {
    const m = this.minutesByDate(this.d.sessions);
    let day = U.today();
    if (!m[day]) day = U.addDays(day, -1);
    let n = 0;
    while (m[day] > 0) { n++; day = U.addDays(day, -1); }
    return n;
  },
  maxStreak() {
    const days = Object.keys(this.minutesByDate(this.d.sessions)).sort();
    let best = 0, cur = 0, prev: string | null = null;
    days.forEach((d) => { cur = prev && U.diffDays(prev, d) === 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = d; });
    return best;
  },
  totals(sessions: Session[]): Totals {
    const minutes = U.sum(sessions, (s) => s.minutes);
    const right = U.sum(sessions, (s) => s.right), wrong = U.sum(sessions, (s) => s.wrong);
    const days = new Set(sessions.filter((s) => s.minutes > 0).map((s) => s.date)).size;
    return { minutes, right, wrong, questions: right + wrong, accuracy: right + wrong ? Math.round((right / (right + wrong)) * 100) : null, sessions: sessions.length, days };
  },
  topicStats(subjectId: string, topicId: string) { return this.totals(this.d.sessions.filter((s) => s.subjectId === subjectId && s.topicId === topicId)); },
  topicLastDate(subjectId: string, topicId: string) {
    const list = this.d.sessions.filter((s) => s.subjectId === subjectId && s.topicId === topicId).map((s) => s.date).sort();
    return list[list.length - 1] || '';
  },
  subjectProgress(sub: Subject) {
    const n = sub.topics.length, done = sub.topics.filter((t) => t.teoria).length;
    return { total: n, done, pct: n ? Math.round((done / n) * 100) : 0 };
  },
  editalProgress(planId?: string) {
    const subs = this.subjects(planId);
    const total = U.sum(subs, (s) => s.topics.length), done = U.sum(subs, (s) => s.topics.filter((t) => t.teoria).length);
    return { total, done, pct: total ? Math.round((done / total) * 100) : 0 };
  },

  /* conquistas calculadas a partir dos dados de um perfil */
  achievements() {
    const d = this.d;
    const t = this.totals(d.sessions);
    const hours = t.minutes / 60;
    const maxS = this.maxStreak();
    const reviewsDone = d.reviews.filter((r) => r.done).length;
    let bestEdital = 0;
    d.plans.forEach((p) => {
      const subs = d.subjects.filter((s) => s.planId === p.id);
      const tot = U.sum(subs, (s) => s.topics.length), dn = U.sum(subs, (s) => s.topics.filter((x) => x.teoria).length);
      if (tot) bestEdital = Math.max(bestEdital, dn / tot);
    });
    return [
      { id: 'first', icon: '1', title: 'Primeira sessão', desc: 'Registrar o primeiro estudo', ok: t.sessions >= 1 },
      { id: 'h10', icon: '10', title: '10 horas', desc: '10 horas estudadas', ok: hours >= 10 },
      { id: 'h50', icon: '50', title: '50 horas', desc: '50 horas estudadas', ok: hours >= 50 },
      { id: 'h100', icon: '100', title: '100 horas', desc: '100 horas estudadas', ok: hours >= 100 },
      { id: 'h500', icon: '500', title: '500 horas', desc: '500 horas estudadas', ok: hours >= 500 },
      { id: 's7', icon: '7d', title: 'Semana firme', desc: '7 dias seguidos estudando', ok: maxS >= 7 },
      { id: 's30', icon: '30d', title: 'Mês firme', desc: '30 dias seguidos estudando', ok: maxS >= 30 },
      { id: 'q100', icon: 'Q', title: '100 questões', desc: 'Resolver 100 questões', ok: t.questions >= 100 },
      { id: 'q1000', icon: 'Q+', title: '1.000 questões', desc: 'Resolver 1.000 questões', ok: t.questions >= 1000 },
      { id: 'rev10', icon: 'R', title: 'Revisor', desc: 'Concluir 10 revisões', ok: reviewsDone >= 10 },
      { id: 'ed50', icon: '½', title: 'Meio edital', desc: 'Estudar 50% do edital', ok: bestEdital >= 0.5 },
      { id: 'ed100', icon: '✓', title: 'Edital fechado', desc: 'Estudar 100% do edital', ok: bestEdital >= 1 },
      { id: 'essay', icon: 'Aa', title: 'Primeira redação', desc: 'Concluir uma redação', ok: d.essays.some((e) => e.status !== 'rascunho') },
      { id: 'sim5', icon: 'S', title: 'Simulador', desc: 'Registrar 5 simulados', ok: d.simulados.length >= 5 },
    ];
  },

  /* ---------- backup ----------
     Mesmo formato da versão original (root + data por perfil), então o arquivo
     exportado aqui também abre em versões antigas e vice-versa. */
  exportAll() {
    const me = this.me;
    const root = {
      version: SCHEMA, activeProfileId: me.id, theme: me.theme, challenges: [],
      profiles: [{ id: me.id, name: me.name, emoji: me.emoji || '', color: me.color || PROFILE_COLORS[0], pin: '', createdAt: me.createdAt, imported: false }],
    };
    return JSON.stringify({ app: 'marca-texto', schema: SCHEMA, exportedAt: new Date().toISOString(), root, data: { [me.id]: this.d } }, null, 1);
  },
  /* perfis de um arquivo de backup (os importados de outro aparelho ficam de fora) */
  backupProfiles(json: string): BackupProfile[] {
    let obj;
    try { obj = JSON.parse(json); } catch { throw new Error('O arquivo não é um JSON válido.'); }
    if (obj?.app !== 'marca-texto' || !obj.root || !obj.data) throw new Error('Arquivo não é um backup do Marca-Texto.');
    const profiles: { id: string; name: string; imported?: boolean }[] = Array.isArray(obj.root.profiles) ? obj.root.profiles : [];
    const list = profiles.filter((p) => !p.imported && obj.data[p.id]).map((p) => ({ id: p.id, name: p.name || 'Perfil', data: obj.data[p.id] }));
    if (!list.length) throw new Error('O backup não tem dados de nenhum perfil.');
    const active = obj.root.activeProfileId;
    return list.sort((a, b) => (b.id === active ? 1 : 0) - (a.id === active ? 1 : 0));
  },
  /* troca todos os dados da conta pelos de um perfil do backup */
  async importBackup(data: ProfileData) {
    await Sync.idle();
    Sync.stop();
    try { await api.importData(data); } finally { await this.reload(); }
  },
  /* apaga planos, sessões, revisões etc. (a conta continua) */
  async resetData() {
    await Sync.idle();
    Sync.stop();
    try { await api.resetData(); } finally { await this.reload(); }
  },
};

export type StoreType = typeof Store;
