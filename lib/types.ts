/* Tipos dos dados de estudo. Os formatos seguem os da Greefy API (que repete os
   nomes de campos da versão em HTML/JS puro), então backups antigos continuam valendo. */

export type ISODate = string; // yyyy-mm-dd

/* o que o avatar precisa para se desenhar */
export interface Persona { name: string; emoji: string; color: string }

/* conta logada (GET /api/me) */
export interface Account extends Persona {
  id: string;
  email: string;
  theme: 'light' | 'dark' | null;
  activePlanId: string | null;
  createdAt: number;
}

export type ChallengeMetric = 'minutes' | 'questions' | 'accuracy' | 'days' | 'sessions';

export interface ChallengeParticipant extends Persona { id: string }

/* desafio entre contas (GET /api/challenges) */
export interface Challenge {
  id: string;
  createdAt: number;
  title: string;
  metric: ChallengeMetric;
  goal: number; // em minutos quando a medida é tempo; 0 = sem meta
  start: ISODate;
  end: ISODate;
  ownerId: string;
  participants: ChallengeParticipant[];
}

/* linha do ranking de um desafio, calculada pela API a partir das sessões */
export interface RankingEntry {
  participant: ChallengeParticipant;
  minutes: number;
  questions: number;
  right: number;
  wrong: number;
  accuracy: number | null; // 0 a 1
  days: number;
  sessions: number;
  value: number; // número da medida do desafio (acertos em %)
}

/* Bloco do ciclo de estudos. O ciclo é uma fila circular: o próximo bloco é
   sempre o primeiro ainda pendente, sem vínculo com datas ou dias da semana.
   Itens antigos (ciclo por minutos) não têm `kind` e contam como bloco de disciplina. */
export type CycleBlockKind = 'subject' | 'review';

export interface CycleItem {
  id: string;
  subjectId: string; // vazio nos blocos de Revisão/Questões
  minutes: number; // duração do bloco
  kind?: CycleBlockKind;
  done?: boolean;
  skipped?: boolean;
  doneAt?: number | null;
}

export interface CycleConfig {
  blockMinutes: number;
  /* score: blocos = peso × dificuldade; hours: total de horas repartido pela pontuação */
  /* week: cabe nas horas da meta semanal; score: um bloco por ponto; hours: total de horas fixo */
  mode: 'week' | 'score' | 'hours';
  totalHours: number;
  reviewPct: number; // % do total de blocos que são de Revisão/Questões
  finalStretch: boolean; // modo reta final: mais revisão
  finalStretchPct: number;
}

/* Histórico do ciclo (para estatísticas e resumo de cada volta, nunca para cobrar prazo) */
export interface CycleLogEntry {
  id: string;
  at: number;
  loop: number; // índice da volta (0 = primeira)
  action: 'done' | 'skip' | 'review';
  blockId: string;
  kind: CycleBlockKind;
  subjectId: string;
  topicId?: string;
  topicFinished?: boolean;
  reviewId?: string;
  right?: number;
  wrong?: number;
}

export interface PlanCycle {
  items: CycleItem[];
  loopStartedAt: number;
  loops: number; // ciclos completos
  config?: CycleConfig;
  log?: CycleLogEntry[];
}

export interface Plan {
  id: string;
  name: string;
  banca: string;
  cargo: string;
  examDate: ISODate | '';
  createdAt: number;
  cycle: PlanCycle;
}

/* parte do roteiro de um tópico grande (lib/roteiro.ts) */
export interface TopicStep { id: string; name: string; done: boolean }

export interface Topic {
  id: string;
  num: string;
  name: string;
  level: number;
  teoria: boolean;
  revisao: boolean;
  questoes: boolean;
  notes: string;
  steps?: TopicStep[];
}

export interface Subject {
  id: string;
  planId: string;
  name: string;
  color: string;
  weight: number; // peso na prova, 1 (baixo) a 3 (alto)
  difficulty?: number; // 1 = domina, 3 = está cru (padrão 2)
  items?: number; // itens (questões) que a disciplina vale na prova, usado no pré-edital
  related?: string[]; // disciplinas afins, que o ciclo evita colocar lado a lado
  order: number;
  topics: Topic[]; // na ordem do edital; o ponteiro é o primeiro com teoria = false
  createdAt: number;
}

export type StudyType =
  | 'teoria' | 'questoes' | 'revisao' | 'videoaula' | 'lei' | 'leitura' | 'resumo' | 'simulado';

export interface Session {
  id: string;
  planId: string;
  subjectId: string;
  topicId: string;
  date: ISODate;
  startTime: string;
  minutes: number;
  type: StudyType;
  right: number;
  wrong: number;
  pageFrom: string;
  pageTo: string;
  notes: string;
  createdAt: number;
  source: string;
}

export interface Review {
  id: string;
  planId: string;
  subjectId: string;
  topicId: string;
  sessionId: string;
  dueDate: ISODate;
  interval: number;
  step: number;
  done: boolean;
  doneAt: number | null;
  createdAt: number;
  note?: string; // revisões manuais
  parts?: string[]; // partes do roteiro cobertas, quando o tópico tem um
  adaptive?: boolean; // revisão do ciclo cuja próxima data sai dos acertos (lib/cycle.ts)
  prevId?: string; // revisão que gerou esta
  source?: 'cycle'; // agendada ao concluir um tópico no ciclo
  right?: number; // questões feitas na revisão (opcional)
  wrong?: number;
}

export interface CalendarEvent {
  id: string;
  date: ISODate;
  time?: string;
  endTime?: string;
  title: string;
  subjectId?: string;
  topicId?: string;
  type?: string;
  notes?: string;
  notify?: boolean;
  done?: boolean;
  generated?: boolean; // criado por "Gerar pelo ciclo"
  group?: string; // agendamentos criados juntos (repetição semanal)
  createdAt?: number;
  [key: string]: unknown;
}

export interface ScheduleBlock {
  id: string;
  weekday: number;
  start: string;
  end: string;
  label?: string;
  subjectId?: string; // vazio: segue o ciclo
  notify?: boolean;
  createdAt?: number;
  [key: string]: unknown;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  at: number;
  read: boolean;
}

export interface Settings {
  dailyGoalMin: number;
  weeklyGoalMin: number;
  weekStudyDays: number[];
  pomodoro: { focus: number; short: number; long: number; every: number; autoBreak: boolean; autoFocus: boolean };
  autoReviews: boolean;
  reviewIntervals: number[];
  notify: { enabled: boolean; sound: boolean; scheduleLead: number; eventLead: number; reviewTime: string; goalTime: string };
  ai: { provider: 'anthropic' | 'openai' | 'gemini'; apiKey: string; model: string };
  essayCharsPerLine: number;
}

export interface Simulado {
  id: string;
  planId: string;
  name: string;
  date: ISODate;
  banca: string;
  minutes: number; // tempo de prova
  total: number; // 0: usa certas + erradas
  right: number;
  wrong: number;
  notes: string;
  perSubject: { subjectId: string; right: number; wrong: number }[];
  createdAt?: number;
}

export interface EssayTheme { id: string; title: string; text: string; custom: boolean }

export type EssayStatus = 'rascunho' | 'concluida' | 'corrigida';
export interface EssayCriterion { name: string; max: number }

/* resposta da IA, como pedida em lib/ai.ts */
export interface EssayAIData {
  criterios: { nome: string; nota: number; max: number; comentario: string }[];
  erros_lingua?: number;
  lista_erros?: { trecho: string; correcao: string; tipo: string }[];
  pontos_fortes?: string[];
  pontos_a_melhorar?: string[];
  comentario_geral?: string;
  sugestao_reescrita?: string;
}

export interface EssayCorrection {
  id: string;
  by: string;
  ai: boolean;
  mode: string; // 'criterios' | 'cebraspe'
  scores: (EssayCriterion & { score: number; comment?: string })[];
  errors: number; // NE (CEBRASPE)
  lines: number; // TL (CEBRASPE)
  comments: string;
  aiData?: EssayAIData;
  createdAt: number;
}

export interface Essay {
  id: string;
  title: string;
  themeId: string;
  themeText: string;
  model: string; // chave de ESSAY_MODELS
  criteria: EssayCriterion[];
  maxLines: number;
  timeLimit: number; // minutos; 0 = sem regressivo
  text: string;
  status: EssayStatus;
  timeSpentSec: number;
  corrections: EssayCorrection[];
  createdAt: number;
  updatedAt: number;
}

export interface ProfileData {
  schema: number;
  settings: Settings;
  plans: Plan[];
  activePlanId: string | null;
  subjects: Subject[];
  sessions: Session[];
  reviews: Review[];
  events: CalendarEvent[];
  schedule: ScheduleBlock[];
  simulados: Simulado[];
  essays: Essay[];
  essayThemes: EssayTheme[];
  notifications: Notification[];
}

export interface Totals {
  minutes: number;
  right: number;
  wrong: number;
  questions: number;
  accuracy: number | null;
  sessions: number;
  days: number;
}
