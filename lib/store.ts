/* Camada de dados: perfis, planos, disciplinas, sessões, revisões etc.
   Tudo no localStorage, com as mesmas chaves da versão original
   (mt_root_v1 e mt_data_<perfil>), então os dados antigos continuam abrindo. */

import * as U from './utils';
import { toast } from './toast';
import type {
  CalendarEvent, Challenge, CycleItem, Essay, EssayCorrection, Plan, Profile, ProfileData, Review, Root, ScheduleBlock, Session, Settings, Subject, Topic, Totals,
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
    const plan = this.plan(planId)!;
    plan.cycle.items = this.subjects(planId).map((s) => ({ id: U.uid(), subjectId: s.id, minutes: s.weight >= 2 ? 90 : 60 }));
    this.commit();
  },

  /* ---------- disciplinas e tópicos ---------- */
  subjects(planId?: string | null) {
    const pid = planId || this.d.activePlanId;
    return this.d.subjects.filter((s) => s.planId === pid).sort((a, b) => a.order - b.order);
  },
  subject(id: string | undefined, pid?: string): Subject | null { return id ? this.data(pid).subjects.find((s) => s.id === id) || null : null; },
  addSubject(planId: string, s: { name: string; color?: string; weight?: number }, silent?: boolean) {
    const list = this.subjects(planId);
    const sub: Subject = {
      id: U.uid(), planId, name: s.name.trim(), color: s.color || COLORS[list.length % COLORS.length],
      weight: Number(s.weight) || 1, order: list.length, topics: [], createdAt: Date.now(),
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
    d.events.forEach((e) => { if (e.subjectId === id) e.subjectId = ''; });
    d.schedule.forEach((e) => { if (e.subjectId === id) e.subjectId = ''; });
    this.commit();
  },
  moveSubject(id: string, dir: number) {
    const list = this.subjects();
    const i = list.findIndex((s) => s.id === id), j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    list.forEach((s, k) => { s.order = k; });
    this.commit();
  },
  topic(subjectId: string, topicId: string, pid?: string): Topic | null {
    const s = this.subject(subjectId, pid);
    return s ? s.topics.find((t) => t.id === topicId) || null : null;
  },

  /* Lê um texto de edital e devolve tópicos com nível pela numeração.
     Também separa tópicos que vêm todos num parágrafo ("1 Tal. 2 Outro. 3 ..."). */
  parseTopics(text: string, splitInline?: boolean): Topic[] {
    const out: Topic[] = [];
    let lines = String(text || '').replace(/\r/g, '').split('\n').map((l) => l.trim()).filter(Boolean);
    if (splitInline) {
      const expanded: string[] = [];
      lines.forEach((l) => {
        l.split(/\s+(?=\d+(?:\.\d+)*\.?\s+[A-ZÁÉÍÓÚÂÊÔÃÕÇ])/).forEach((p) => { if (p.trim()) expanded.push(p.trim()); });
      });
      lines = expanded;
    }
    lines.forEach((line) => {
      const clean = line.replace(/^[-•*–]\s*/, '');
      const m = clean.match(/^(\d+(?:\.\d+)*)\.?\s*[-–:)]?\s*(.*)$/);
      let level = 1, num = '', name = clean;
      if (m && m[2]) { num = m[1]; level = Math.min(4, num.split('.').length); name = m[2]; }
      name = name.replace(/[.;]\s*$/, '').trim();
      if (!name) return;
      out.push({ id: U.uid(), num, name, level, teoria: false, revisao: false, questoes: false, notes: '' });
    });
    return out;
  },
  /* Importação completa: linhas começando com # viram disciplinas */
  parseFullEdital(text: string, splitInline?: boolean) {
    const blocks: { name: string; lines: string[] }[] = [];
    let cur: { name: string; lines: string[] } | null = null;
    String(text || '').replace(/\r/g, '').split('\n').forEach((raw) => {
      const line = raw.trim();
      if (!line) return;
      if (line.startsWith('#')) { cur = { name: line.replace(/^#+\s*/, '').replace(/:$/, ''), lines: [] }; blocks.push(cur); return; }
      if (!cur) { cur = { name: 'Disciplina sem nome', lines: [] }; blocks.push(cur); }
      cur.lines.push(line);
    });
    return blocks.map((b) => ({ name: b.name, topics: this.parseTopics(b.lines.join('\n'), splitInline) }));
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
        else t.teoria = true;
      }
    }
    if (reviewId) this.completeReview(reviewId, true);
    if (d.settings.autoReviews && REVIEW_TRIGGER_TYPES.includes(sess.type) && sess.subjectId && createReviews !== false) {
      this.scheduleReviews(sess);
    }
    this.checkCycleLoop(sess.planId);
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
      this.d.reviews.push({
        id: U.uid(), planId: sess.planId, subjectId: sess.subjectId, topicId: sess.topicId || '', sessionId: sess.id,
        dueDate: U.addDays(sess.date, n), interval: n, step: i + 1, done: false, doneAt: null, createdAt: Date.now(),
      });
    });
  },
  addReview(r: Partial<Review>) {
    this.d.reviews.push(Object.assign({ id: U.uid(), planId: this.d.activePlanId, done: false, doneAt: null, step: 0, interval: 0, sessionId: '', createdAt: Date.now() }, r) as Review);
    this.commit();
  },
  completeReview(id: string, silent?: boolean) {
    const r = this.d.reviews.find((x) => x.id === id);
    if (!r) return;
    r.done = true; r.doneAt = Date.now();
    if (r.topicId) { const t = this.topic(r.subjectId, r.topicId); if (t) t.revisao = true; }
    if (!silent) this.commit();
  },
  undoReview(id: string) { const r = this.d.reviews.find((x) => x.id === id); if (r) { r.done = false; r.doneAt = null; this.commit(); } },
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

  /* ---------- ciclo de estudos ---------- */
  cycleState(planId?: string) {
    const plan = this.plan(planId);
    if (!plan) return null;
    const items = plan.cycle.items || [];
    const since = plan.cycle.loopStartedAt || 0;
    const bySub: Record<string, number> = {};
    this.d.sessions.filter((s) => s.planId === plan.id && (s.createdAt || 0) >= since).forEach((s) => { bySub[s.subjectId] = (bySub[s.subjectId] || 0) + s.minutes; });
    const out = items.map((it) => {
      const avail = bySub[it.subjectId] || 0;
      const done = Math.min(it.minutes, avail);
      bySub[it.subjectId] = avail - done;
      return { ...it, done, complete: done >= it.minutes };
    });
    const currentIndex = out.findIndex((x) => !x.complete);
    return { plan, items: out, currentIndex, total: U.sum(out, (x) => x.minutes), done: U.sum(out, (x) => x.done), loops: plan.cycle.loops || 0 };
  },
  checkCycleLoop(planId: string) {
    const st = this.cycleState(planId);
    if (st && st.items.length && st.currentIndex === -1) {
      st.plan.cycle.loops = (st.plan.cycle.loops || 0) + 1;
      st.plan.cycle.loopStartedAt = Date.now() + 1;
      setTimeout(() => toast('Volta do ciclo concluída. Começando a volta ' + (st.plan.cycle.loops + 1) + '.', 'mark'), 300);
    }
  },
  /* etapas do ciclo */
  setCycleItems(planId: string, items: CycleItem[]) {
    const p = this.plan(planId)!;
    p.cycle.items = items;
    p.cycle.loopStartedAt = Date.now();
    this.commit();
  },
  upsertCycleItem(planId: string, item: { id?: string; subjectId: string; minutes: number }) {
    const items = this.plan(planId)!.cycle.items;
    const cur = item.id ? items.find((x) => x.id === item.id) : null;
    if (cur) Object.assign(cur, item);
    else items.push({ id: U.uid(), subjectId: item.subjectId, minutes: item.minutes });
    this.commit();
  },
  moveCycleItem(planId: string, id: string, dir: number) {
    const items = this.plan(planId)!.cycle.items;
    const i = items.findIndex((x) => x.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= items.length) return;
    [items[i], items[j]] = [items[j], items[i]];
    this.commit();
  },
  removeCycleItem(planId: string, id: string) {
    const p = this.plan(planId)!;
    p.cycle.items = p.cycle.items.filter((x) => x.id !== id);
    this.commit();
  },
  restartCycle(planId?: string) { const p = this.plan(planId)!; p.cycle.loopStartedAt = Date.now(); this.commit(); },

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
        if (!sid) { sid = cyc.items[idx % cyc.items.length].subjectId; idx++; }
        d.events.push({
          id: U.uid(), createdAt: Date.now(), date: day, time: b.start, endTime: b.end, type: 'estudo', subjectId: sid, topicId: '',
          title: this.subject(sid)?.name || 'Estudo', notes: '', notify: false, done: false, generated: true,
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
