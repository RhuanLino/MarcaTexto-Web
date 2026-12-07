/* Tipos dos dados salvos no navegador. Os formatos são os mesmos da versão
   em HTML/JS puro, então backups e dados do localStorage continuam valendo. */

export type ISODate = string; // yyyy-mm-dd

export interface Profile {
  id: string;
  name: string;
  emoji: string;
  color: string;
  pin: string;
  createdAt: number;
  imported: boolean;
  importedAt?: number;
}

export interface Challenge {
  id: string;
  createdAt: number;
  participants: string[];
  [key: string]: unknown;
}

export interface Root {
  version: number;
  activeProfileId: string | null;
  profiles: Profile[];
  theme: 'light' | 'dark' | null;
  challenges: Challenge[];
}

export interface CycleItem {
  id: string;
  subjectId: string;
  minutes: number;
}

export interface Plan {
  id: string;
  name: string;
  banca: string;
  cargo: string;
  examDate: ISODate | '';
  createdAt: number;
  cycle: { items: CycleItem[]; loopStartedAt: number; loops: number };
}

export interface Topic {
  id: string;
  num: string;
  name: string;
  level: number;
  teoria: boolean;
  revisao: boolean;
  questoes: boolean;
  notes: string;
}

export interface Subject {
  id: string;
  planId: string;
  name: string;
  color: string;
  weight: number;
  order: number;
  topics: Topic[];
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
  subjectId?: string;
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

export interface EssayTheme { id: string; title: string; text: string; custom: boolean }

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
  simulados: { id: string; planId: string; [key: string]: unknown }[];
  essays: { id: string; status: string; [key: string]: unknown }[];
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
