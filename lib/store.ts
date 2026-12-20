/* Camada de dados: perfis, planos, disciplinas, sessões, revisões etc.
   Tudo no localStorage, com as mesmas chaves da versão original
   (mt_root_v1 e mt_data_<perfil>), então os dados antigos continuam abrindo. */

import * as U from './utils';
import * as C from './cycle';
import { parseEditalText, parseTopicsText } from './edital';
import { buildSteps, pendingSteps, stepKey } from './roteiro';
import { toast } from './toast';
import type {
  CalendarEvent, Challenge, CycleConfig, CycleItem, CycleLogEntry, Essay, EssayCorrection, Plan, Profile, ProfileData, Review, Root, ScheduleBlock, Session, Settings, Subject, Topic, Totals,
} from './types';

const ROOT_KEY = 'mt_root_v1';
const DATA_PREFIX = 'mt_data_';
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

const DEFAULT_THEMES = [
  { title: 'Inteligência artificial no serviço público', text: 'Considerando o uso crescente de ferramentas de inteligência artificial na administração pública, redija um texto dissertativo abordando: os ganhos de eficiência possíveis; os riscos para a transparência e para a proteção de dados dos cidadãos; e medidas para um uso responsável.' },
  { title: 'Transparência e controle social', text: 'Redija um texto dissertativo sobre a importância da transparência na gestão pública para o controle social, abordando os instrumentos existentes, os obstáculos à participação do cidadão e propostas para fortalecê-la.' },
  { title: 'Segurança pública nas grandes cidades', text: 'Discorra sobre os desafios da segurança pública nas grandes cidades brasileiras, tratando das causas da violência urbana, do papel da integração entre os órgãos de segurança e de políticas de prevenção.' },
  { title: 'Desinformação e democracia', text: 'Elabore um texto dissertativo-argumentativo sobre os impactos da desinformação nas redes sociais para o debate democrático e sobre formas de combatê-la sem ferir a liberdade de expressão.' },
  { title: 'Envelhecimento da população', text: 'Discuta os efeitos do envelhecimento populacional brasileiro sobre a previdência, a saúde pública e o mercado de trabalho, apresentando possíveis respostas do Estado.' },
  { title: 'Saneamento básico como direito', text: 'Redija um texto sobre o acesso ao saneamento básico no Brasil, relacionando-o à saúde pública, à desigualdade regional e às metas de universalização.' },
  { title: 'Proteção de dados pessoais', text: 'Disserte sobre a proteção de dados pessoais no Brasil, abordando os direitos do titular, os deveres dos órgãos públicos e privados e os desafios de fiscalização.' },
  { title: 'Mobilidade urbana', text: 'Escreva um texto dissertativo sobre mobilidade urbana sustentável, tratando do transporte coletivo, do uso de bicicletas e do planejamento das cidades.' },
];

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

function defaultData(): ProfileData {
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
    essayThemes: DEFAULT_THEMES.map((t) => ({ id: U.uid(), title: t.title, text: t.text, custom: false })),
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
const cache: Record<string, ProfileData> = {};
let version = 0;

function safeGet(key: string) { try { return localStorage.getItem(key); } catch { return null; } }
function safeSet(key: string, val: string) {
  try { localStorage.setItem(key, val); return true; } catch {
    toast('Não foi possível salvar: o armazenamento do navegador está cheio. Exporte um backup e apague dados antigos.', 'bad');
    return false;
  }
}

const ARRAY_KEYS = ['plans', 'subjects', 'sessions', 'reviews', 'events', 'schedule', 'simulados', 'essays', 'essayThemes', 'notifications'] as const;

export const Store = {
  root: null as unknown as Root,
  loaded: false,

  /* ---------- reatividade (para useSyncExternalStore) ---------- */
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  getVersion() { return version; },
  emit() { version++; listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); },

  load() {
    let r: Partial<Root> | null = null;
    try { r = JSON.parse(safeGet(ROOT_KEY) || 'null'); } catch { r = null; }
    this.root = Object.assign({ version: SCHEMA, activeProfileId: null, profiles: [], theme: null, challenges: [] }, r || {}) as Root;
    if (!this.root.challenges) this.root.challenges = [];
    if (this.root.activeProfileId && !this.profile(this.root.activeProfileId)) this.root.activeProfileId = null;
    this.loaded = true;
    return this;
  },
  saveRoot() { safeSet(ROOT_KEY, JSON.stringify(this.root)); },
  data(pid?: string | null): ProfileData {
    pid = pid || this.root.activeProfileId;
    if (!pid) return null as unknown as ProfileData;
    if (cache[pid]) return cache[pid];
    let d: ProfileData | null = null;
    try { d = JSON.parse(safeGet(DATA_PREFIX + pid) || 'null'); } catch { d = null; }
    d = d || defaultData();
    d.settings = deepMerge(defaultSettings(), d.settings || {});
    ARRAY_KEYS.forEach((k) => { if (!Array.isArray(d![k])) (d as unknown as Record<string, unknown[]>)[k] = []; });
    cache[pid] = d;
    return d;
  },
  save(pid?: string | null) {
    pid = pid || this.root.activeProfileId;
    if (!pid || !cache[pid]) return;
    safeSet(DATA_PREFIX + pid, JSON.stringify(cache[pid]));
    this.emit();
  },
  commit() { this.save(); },

  get d() { return this.data(); },
  get me() { return this.profile(this.root.activeProfileId); },
  get settings() { return this.d.settings; },

  /* ---------- tema ---------- */
  setTheme(t: 'light' | 'dark') { this.root.theme = t; this.saveRoot(); this.emit(); },

  /* ---------- perfis ---------- */
  profile(id: string | null | undefined): Profile | null { return this.root.profiles.find((p) => p.id === id) || null; },
  localProfiles() { return this.root.profiles.filter((p) => !p.imported); },
  createProfile(p: { name: string; emoji?: string; color?: string; pin?: string }) {
    const prof: Profile = {
      id: U.uid(), name: p.name.trim(), emoji: p.emoji || '', color: p.color || PROFILE_COLORS[this.root.profiles.length % PROFILE_COLORS.length],
      pin: p.pin || '', createdAt: Date.now(), imported: false,
    };
    this.root.profiles.push(prof);
    cache[prof.id] = defaultData();
    this.save(prof.id);
    this.saveRoot();
    return prof;
  },
  updateProfile(id: string, patch: Partial<Profile>) { Object.assign(this.profile(id)!, patch); this.saveRoot(); this.emit(); },
  deleteProfile(id: string) {
    this.root.profiles = this.root.profiles.filter((p) => p.id !== id);
    try { localStorage.removeItem(DATA_PREFIX + id); } catch { /* ok */ }
    delete cache[id];
    this.root.challenges.forEach((c) => { c.participants = c.participants.filter((x) => x !== id); });
    if (this.root.activeProfileId === id) this.root.activeProfileId = this.localProfiles()[0]?.id || null;
    this.saveRoot();
    this.emit();
  },
  setActive(id: string | null) { this.root.activeProfileId = id; this.saveRoot(); this.emit(); },

  /* ---------- planos (concursos) ---------- */
  plans() { return this.d.plans; },
  plan(id?: string | null): Plan | null { const d = this.d; return d.plans.find((p) => p.id === (id || d.activePlanId)) || null; },
  addPlan(p: { name: string; banca?: string; cargo?: string; examDate?: string }) {
    const plan: Plan = {
      id: U.uid(), name: p.name.trim(), banca: p.banca || '', cargo: p.cargo || '', examDate: p.examDate || '',
      createdAt: Date.now(), cycle: { items: [], loopStartedAt: Date.now(), loops: 0 },
    };
    this.d.plans.push(plan);
    this.d.activePlanId = plan.id;
    this.commit();
    return plan;
  },
  updatePlan(id: string, patch: Partial<Plan>) { Object.assign(this.plan(id)!, patch); this.commit(); },
  deletePlan(id: string) {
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
  setActivePlan(id: string) { this.d.activePlanId = id; this.commit(); },
  loadExample(planId: string) {
    EXAMPLE_EDITAL.forEach((s, i) => {
      const sub = this.addSubject(planId, { name: s.name, weight: s.weight, color: COLORS[i % COLORS.length] }, true);
      sub.topics = this.parseTopics(s.topics.join('\n'));
    });
    this.generateCycle(planId);
  },

  /* ---------- disciplinas e tópicos ---------- */
  subjects(planId?: string | null) {
    const pid = planId || this.d.activePlanId;
    return this.d.subjects.filter((s) => s.planId === pid).sort((a, b) => a.order - b.order);
  },
  subject(id: string | undefined, pid?: string): Subject | null { return id ? this.data(pid).subjects.find((s) => s.id === id) || null : null; },
  addSubject(planId: string, s: { name: string; color?: string; weight?: number; difficulty?: number }, silent?: boolean) {
    const list = this.subjects(planId);
    const sub: Subject = {
      id: U.uid(), planId, name: s.name.trim(), color: s.color || COLORS[list.length % COLORS.length],
      weight: Number(s.weight) || 1, difficulty: C.clampRating(s.difficulty ?? 2), related: [], order: list.length, topics: [], createdAt: Date.now(),
    };
    this.d.subjects.push(sub);
    if (!silent) this.commit();
    return sub;
  },
  updateSubject(id: string, patch: Partial<Subject>) { Object.assign(this.subject(id)!, patch); this.commit(); },
  deleteSubject(id: string) {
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
  topic(subjectId: string, topicId: string, pid?: string): Topic | null {
    const s = this.subject(subjectId, pid);
    return s ? s.topics.find((t) => t.id === topicId) || null : null;
  },

  /* roteiro do tópico: troca a lista de partes; com todas feitas, o tópico fica estudado */
  saveRoteiro(subjectId: string, topicId: string, names: string[], done: Set<string>) {
    const t = this.topic(subjectId, topicId);
    if (!t) return;
    t.steps = buildSteps(t.steps || [], names, new Set([...done].map(stepKey)), U.uid);
    if (!t.steps.length) delete t.steps;
    else if (!pendingSteps(t).length) t.teoria = true;
    this.commit();
  },

  /* Lê tópicos colados do edital (numerados ou não, um por linha ou no mesmo
     parágrafo). As regras ficam em lib/edital.ts. */
  parseTopics(text: string): Topic[] {
    return parseTopicsText(text).map((t) => ({ id: U.uid(), ...t, teoria: false, revisao: false, questoes: false, notes: '' }));
  },
  /* Conteúdo programático inteiro: reconhece as disciplinas sozinho (# continua valendo) */
  parseFullEdital(text: string) {
    return parseEditalText(text).map((b) => ({
      name: b.name,
      topics: b.topics.map((t) => ({ id: U.uid(), ...t, teoria: false, revisao: false, questoes: false, notes: '' })),
    }));
  },

  /* ---------- sessões de estudo ---------- */
  addSession(s: Partial<Session> & { markTopic?: boolean; reviewId?: string; createReviews?: boolean }) {
    const d = this.d;
    const { markTopic, reviewId, createReviews, ...rest } = s;
    const sess: Session = Object.assign({
      id: U.uid(), planId: d.activePlanId || '', subjectId: '', topicId: '', date: U.today(), startTime: '', minutes: 0,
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
    const s = this.d.sessions.find((x) => x.id === id)!;
    Object.assign(s, patch);
    s.minutes = Math.max(0, Math.round(Number(s.minutes) || 0));
    this.commit();
  },
  deleteSession(id: string) {
    const d = this.d;
    d.sessions = d.sessions.filter((s) => s.id !== id);
    d.reviews = d.reviews.filter((r) => r.sessionId !== id || r.done);
    this.commit();
  },
  sessions(opts: { planId?: string; from?: string; to?: string; subjectId?: string; topicId?: string; type?: string } = {}, pid?: string) {
    return this.data(pid).sessions.filter((s) =>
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
        id: U.uid(), planId: sess.planId, subjectId: sess.subjectId, topicId: sess.topicId || '', sessionId: sess.id,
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
      id: U.uid(), planId: o.planId, subjectId: o.subjectId, topicId: o.topicId, sessionId: '', dueDate, interval: o.interval, step: o.step,
      done: false, doneAt: null, createdAt: Date.now(), source: 'cycle', adaptive: true,
      ...(parts.length ? { parts } : {}), ...(o.prevId ? { prevId: o.prevId } : {}),
    };
    this.d.reviews.push(r);
    return r;
  },
  addReview(r: Partial<Review>) {
    this.d.reviews.push(Object.assign({ id: U.uid(), planId: this.d.activePlanId, done: false, doneAt: null, step: 0, interval: 0, sessionId: '', createdAt: Date.now() }, r) as Review);
    this.commit();
  },
  /* conclui a revisão; as do ciclo agendam a próxima conforme os acertos (devolvida) */
  completeReview(id: string, silent?: boolean, q: { right?: number; wrong?: number } = {}) {
    const r = this.d.reviews.find((x) => x.id === id);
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
    const r = this.d.reviews.find((x) => x.id === id);
    if (!r) return;
    r.done = false; r.doneAt = null;
    this.d.reviews = this.d.reviews.filter((x) => x.prevId !== id || x.done); // a próxima que ela tinha gerado
    this.commit();
  },
  postponeReview(id: string, days: number) {
    const r = this.d.reviews.find((x) => x.id === id);
    if (r) { r.dueDate = U.addDays(U.today() > r.dueDate ? U.today() : r.dueDate, days); this.commit(); }
  },
  deleteReview(id: string) { this.d.reviews = this.d.reviews.filter((r) => r.id !== id); this.commit(); },
  reviews(planId?: string) { const pid = planId || this.d.activePlanId; return this.d.reviews.filter((r) => r.planId === pid); },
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
    plan.cycle.items = C.sequenceToItems(seq, config.blockMinutes, U.uid);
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
    const i = items.findIndex((x) => x.id === id);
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
    log.push({ id: U.uid(), at: Date.now(), loop: p.cycle.loops || 0, ...e });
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
    const r = this.d.reviews.find((x) => x.id === reviewId);
    if (!r) return null;
    const right = Math.max(0, Math.round(Number(q.right) || 0)), wrong = Math.max(0, Math.round(Number(q.wrong) || 0));
    if (right || wrong) {
      r.right = right; r.wrong = wrong;
      // entra nas estatísticas de acerto como uma sessão de revisão sem tempo
      this.d.sessions.push({
        id: U.uid(), planId: r.planId, subjectId: r.subjectId, topicId: r.topicId, date: U.today(), startTime: '', minutes: 0,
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
      const i = arr.findIndex((x) => x.id === item.id);
      if (i >= 0) { arr[i] = Object.assign(arr[i], item); this.commit(); return arr[i]; }
    }
    const obj = Object.assign({ id: U.uid(), createdAt: Date.now() }, item);
    arr.push(obj as { id: string });
    this.commit();
    return obj;
  },
  remove(collection: 'events' | 'schedule' | 'simulados' | 'essays' | 'essayThemes', id: string) {
    (this.d as unknown as Record<string, { id: string }[]>)[collection] = (this.d[collection] as { id: string }[]).filter((x) => x.id !== id);
    this.commit();
  },
  /* redações */
  essay(id: string) { return this.d.essays.find((e) => e.id === id) || null; },
  updateEssay(id: string, patch: Partial<Essay>, touch = true) {
    const e = this.essay(id);
    if (!e) return;
    Object.assign(e, patch, touch ? { updatedAt: Date.now() } : {});
    this.commit();
  },
  addCorrection(id: string, c: Omit<EssayCorrection, 'id' | 'createdAt'>) {
    const e = this.essay(id);
    if (!e) return;
    e.corrections.push({ id: U.uid(), createdAt: Date.now(), ...c });
    e.status = 'corrigida';
    this.commit();
  },
  removeCorrection(id: string, cid: string) {
    const e = this.essay(id);
    if (!e) return;
    e.corrections = e.corrections.filter((c) => c.id !== cid);
    if (!e.corrections.length && e.status === 'corrigida') e.status = 'concluida';
    this.commit();
  },
  /* agendamentos do cronograma */
  addEvents(list: Omit<CalendarEvent, 'id' | 'createdAt'>[]) {
    list.forEach((e) => this.d.events.push({ id: U.uid(), createdAt: Date.now(), ...e } as CalendarEvent));
    this.commit();
  },
  setEventDone(id: string, done: boolean) {
    const ev = this.d.events.find((x) => x.id === id);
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
          id: U.uid(), createdAt: Date.now(), date: day, time: b.start, endTime: b.end, type: 'estudo', subjectId: sid, topicId: '',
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
    list.forEach((b) => this.d.schedule.push({ id: U.uid(), createdAt: Date.now(), ...b } as ScheduleBlock));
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
    d.notifications.unshift({ id: U.uid(), title, body, at: Date.now(), read: false });
    d.notifications = d.notifications.slice(0, 60);
    this.commit();
  },
  markNotifsRead() { this.d.notifications.forEach((n) => { n.read = true; }); this.commit(); },
  clearNotifs() { this.d.notifications = []; this.commit(); },

  /* ---------- desafios entre perfis ---------- */
  addChallenge(c: Omit<Challenge, 'id' | 'createdAt'>) { this.root.challenges.push({ id: U.uid(), createdAt: Date.now(), ...c } as Challenge); this.saveRoot(); this.emit(); },
  deleteChallenge(id: string) { this.root.challenges = this.root.challenges.filter((c) => c.id !== id); this.saveRoot(); this.emit(); },

  /* ---------- estatísticas ---------- */
  minutesByDate(sessions: Session[]) { const m: Record<string, number> = {}; sessions.forEach((s) => { m[s.date] = (m[s.date] || 0) + s.minutes; }); return m; },
  streak(pid?: string) {
    const m = this.minutesByDate(this.data(pid).sessions);
    let day = U.today();
    if (!m[day]) day = U.addDays(day, -1);
    let n = 0;
    while (m[day] > 0) { n++; day = U.addDays(day, -1); }
    return n;
  },
  maxStreak(pid?: string) {
    const days = Object.keys(this.minutesByDate(this.data(pid).sessions)).sort();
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
  achievements(pid?: string) {
    const d = this.data(pid);
    const t = this.totals(d.sessions);
    const hours = t.minutes / 60;
    const maxS = this.maxStreak(pid);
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

  /* ---------- backup ---------- */
  exportAll() {
    const out = { app: 'marca-texto', schema: SCHEMA, exportedAt: new Date().toISOString(), root: this.root, data: {} as Record<string, ProfileData> };
    this.root.profiles.forEach((p) => { out.data[p.id] = this.data(p.id); });
    return JSON.stringify(out, null, 1);
  },
  importAll(json: string) {
    const obj = JSON.parse(json);
    if (obj.app !== 'marca-texto' || !obj.root || !obj.data) throw new Error('Arquivo não é um backup do Marca-Texto.');
    Object.keys(cache).forEach((k) => delete cache[k]);
    try { Object.keys(localStorage).filter((k) => k.startsWith(DATA_PREFIX)).forEach((k) => localStorage.removeItem(k)); } catch { /* ok */ }
    this.root = obj.root;
    if (!this.root.challenges) this.root.challenges = [];
    Object.keys(obj.data).forEach((pid) => { cache[pid] = obj.data[pid]; safeSet(DATA_PREFIX + pid, JSON.stringify(obj.data[pid])); });
    this.saveRoot();
    this.load();
    this.emit();
  },
  /* Exporta só o necessário para outra pessoa competir com você em outro aparelho */
  exportProfileForRanking(pid: string) {
    const p = this.profile(pid)!, d = this.data(pid);
    const slim = Object.assign(defaultData(), {
      settings: { dailyGoalMin: d.settings.dailyGoalMin, weeklyGoalMin: d.settings.weeklyGoalMin },
      plans: d.plans, subjects: d.subjects, sessions: d.sessions,
      reviews: d.reviews.map((r) => ({ id: r.id, done: r.done, planId: r.planId, subjectId: r.subjectId, topicId: r.topicId, dueDate: r.dueDate })),
      simulados: d.simulados, essays: d.essays.map((e) => ({ id: e.id, title: e.title, status: e.status, createdAt: e.createdAt })), essayThemes: [],
    });
    return JSON.stringify({ app: 'marca-texto', kind: 'competidor', exportedAt: new Date().toISOString(), profile: { id: p.id, name: p.name, emoji: p.emoji, color: p.color }, data: slim });
  },
  importCompetitor(json: string) {
    const obj = JSON.parse(json);
    if (obj.app !== 'marca-texto' || obj.kind !== 'competidor') throw new Error('Este arquivo não é um perfil de competidor do Marca-Texto.');
    const local = this.profile(obj.profile.id);
    if (local && !local.imported) throw new Error('Esse perfil já existe neste aparelho como perfil local.');
    if (local) Object.assign(local, obj.profile, { imported: true, importedAt: Date.now() });
    else this.root.profiles.push(Object.assign({}, obj.profile, { imported: true, importedAt: Date.now(), createdAt: Date.now() }));
    obj.data.settings = deepMerge(defaultSettings(), obj.data.settings || {});
    cache[obj.profile.id] = obj.data;
    safeSet(DATA_PREFIX + obj.profile.id, JSON.stringify(obj.data));
    this.saveRoot();
    this.emit();
    return obj.profile as Profile;
  },
  resetProfileData(pid: string) { cache[pid] = defaultData(); this.save(pid); },
};

export type StoreType = typeof Store;
