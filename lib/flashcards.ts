'use client';

/* Flashcards (baralhos, notas e estudo). Ficam só na API, que escolhe o cartão da vez
   e calcula os intervalos (FSRS ou SM-2); por isso não passam pelo Store nem pelo Sync.
   Os formatos seguem os DTOs Flash* da Greefy API. */

import { useEffect, useSyncExternalStore } from 'react';
import { ApiError, http } from './api';
import { Store } from './store';
import { Sync, isTmp } from './sync';
import type { Segment } from './flashText';

export interface Counts { newCards: number; learning: number; review: number }

export interface Deck {
  id: string; name: string; description: string; parentId: string | null; planId: string | null; subjectId: string | null;
  counts: Counts; // já com os limites do dia e os sub-baralhos
  totalCards: number; ownOptions: boolean; createdAt: number;
}
export interface DeckInput { name: string; description?: string; parentId?: string; planId?: string; subjectId?: string }

export interface DeckOptions {
  newPerDay: number; reviewsPerDay: number; desiredRetention: number; algorithm: 'fsrs' | 'sm2';
  learningSteps: number[]; relearningSteps: number[]; // minutos
  newOrder: 'added' | 'random'; newReviewMix: 'mix' | 'new_first' | 'reviews_first';
  buryNewSiblings: boolean; buryReviewSiblings: boolean; leechAction: 'tag' | 'suspend'; maxInterval: number;
  [key: string]: unknown; // as demais voltam para a API como vieram
}

export type NoteType = 'basic' | 'basic_reversed' | 'basic_optional_reversed' | 'basic_type' | 'cloze' | 'image_occlusion';
export const NOTE_TYPES: { id: NoteType; label: string; hint: string }[] = [
  { id: 'basic', label: 'Frente e verso', hint: 'Um cartão: pergunta na frente, resposta no verso.' },
  { id: 'basic_reversed', label: 'Frente e verso + invertido', hint: 'Dois cartões: um em cada sentido.' },
  { id: 'basic_type', label: 'Digitar a resposta', hint: 'Você escreve a resposta e o app compara com o verso.' },
  { id: 'cloze', label: 'Lacunas', hint: 'Esconde trechos do texto. Cada número vira um cartão.' },
  { id: 'image_occlusion', label: 'Oclusão de imagem', hint: 'Cobre partes de um esquema ou mapa. Cada área vira um cartão.' },
];

/* medidas em frações da imagem (0 a 1) */
export interface Occlusion {
  group: number; shape: 'rect' | 'ellipse' | 'polygon';
  x?: number | null; y?: number | null; width?: number | null; height?: number | null; points?: { x: number; y: number }[] | null; label?: string | null;
}
export interface NoteFields {
  front?: string | null; back?: string | null; addReverse?: boolean | null; text?: string | null; extra?: string | null; header?: string | null;
  mediaId?: string | null; occlusionMode?: 'hide_all' | 'hide_one' | null; occlusions?: Occlusion[] | null;
}
export type CardState = 'new' | 'learning' | 'review' | 'relearning';
export interface Card {
  id: string; ord: number; state: CardState; dueAt: number | null; dueDate: string | null; intervalDays: number;
  reps: number; lapses: number; suspended: boolean; buriedUntil: string | null; flag: number;
}
export interface NoteInput { deckId: string; topicId?: string | null; type: NoteType; fields: NoteFields; tags: string[] }
export interface Note extends NoteInput { id: string; cards: Card[]; createdAt: number; updatedAt: number }

export type Rating = 1 | 2 | 3 | 4;
export interface StudyCard {
  id: string; noteId: string; deckId: string; topicId: string | null; type: NoteType; ord: number; queue: 'new' | 'learning' | 'review';
  flag: number; tags: string[]; question: Segment[]; answer: Segment[]; extra: string | null; typeAnswer: string | null;
  image: { mediaId: string; mode: 'hide_all' | 'hide_one'; group: number; occlusions: Occlusion[] } | null;
  reps: number; lapses: number; buttons: { rating: Rating; name: string; label: string }[];
}
export interface Study { card: StudyCard | null; counts: Counts; finished: boolean; nextLearningAt: number | null; canUndo: boolean }

export interface DayStats { date: string; newCards: number; learning: number; review: number; again: number; timeMs: number }
export interface FlashStats {
  today: DayStats; retention: number | null; streak: number; history: DayStats[]; forecast: { date: string; reviews: number }[];
  cards: { newCards: number; learning: number; young: number; mature: number; suspended: number; total: number };
}

const BASE = '/api/flashcards';
const enc = encodeURIComponent;
const query = (o: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams();
  Object.entries(o).forEach(([k, v]) => { if (v !== undefined && v !== '') q.set(k, String(v)); });
  return q.size ? '?' + q : '';
};

/* disciplinas e tópicos recém-criados ainda podem ter id provisório: espera o definitivo */
async function realId(id?: string | null) {
  if (!id) return null;
  if (isTmp(Sync.resolve(id))) await Sync.idle();
  const r = Sync.resolve(id);
  return isTmp(r) ? null : r;
}
const deckBody = async (d: DeckInput) => ({ ...d, name: d.name.trim(), parentId: d.parentId || null, planId: await realId(d.planId), subjectId: await realId(d.subjectId) });
const noteBody = async (n: NoteInput) => ({ deckId: n.deckId, topicId: await realId(n.topicId), type: n.type, fields: n.fields, tags: n.tags });

export const flash = {
  decks: () => http.get<Deck[]>(BASE + '/decks'),
  createDeck: async (d: DeckInput) => http.post<Deck>(BASE + '/decks', await deckBody(d)),
  updateDeck: async (id: string, d: DeckInput) => http.put<Deck>(BASE + '/decks/' + enc(id), await deckBody(d)),
  deleteDeck: (id: string) => http.del(BASE + '/decks/' + enc(id)),
  options: (id: string) => http.get<{ options: DeckOptions; own: boolean; inheritedFrom: string | null }>(BASE + '/decks/' + enc(id) + '/options'),
  saveOptions: (id: string, o: DeckOptions) => http.put<unknown>(BASE + '/decks/' + enc(id) + '/options', o),
  clearOptions: (id: string) => http.del<unknown>(BASE + '/decks/' + enc(id) + '/options'),
  extend: (id: string, more: { newCards?: number; reviews?: number }) => http.post<Deck>(BASE + '/decks/' + enc(id) + '/extend', more),
  unbury: (id: string) => http.post<Deck>(BASE + '/decks/' + enc(id) + '/unbury'),

  notes: (f: { deckId?: string; q?: string; tag?: string; state?: string; page?: number; size?: number }) =>
    http.get<{ items: Note[]; total: number; page: number; size: number }>(BASE + '/notes' + query(f)),
  note: (id: string) => http.get<Note>(BASE + '/notes/' + enc(id)),
  createNote: async (n: NoteInput) => http.post<Note>(BASE + '/notes', await noteBody(n)),
  createNotes: async (list: NoteInput[]) => http.post<Note[]>(BASE + '/notes/batch', await Promise.all(list.map(noteBody))),
  updateNote: async (id: string, n: NoteInput) => http.put<Note>(BASE + '/notes/' + enc(id), await noteBody(n)),
  deleteNote: (id: string) => http.del(BASE + '/notes/' + enc(id)),
  tags: () => http.get<string[]>(BASE + '/tags'),

  study: (deckId: string) => http.get<Study>(BASE + '/decks/' + enc(deckId) + '/study'),
  /* reps identifica a resposta: reenviar a mesma dá 409 em vez de contar duas vezes */
  answer: (card: StudyCard, rating: Rating, timeMs: number, deckId: string) =>
    http.post<{ leech: boolean; next: Study }>(BASE + '/cards/' + enc(card.id) + '/answer', { rating, timeMs: Math.max(0, Math.round(timeMs)), deckId, reps: card.reps }),
  undo: (deckId: string) => http.post<Study>(BASE + '/study/undo' + query({ deckId })),
  patchCard: (id: string, p: { suspended?: boolean; buried?: boolean; flag?: number }) => http.patch<Card>(BASE + '/cards/' + enc(id), p),

  stats: (deckId = '', days = 30) => http.get<FlashStats>(BASE + '/stats' + query({ deckId, days })),
  upload: (file: File) => http.post<{ id: string; name: string }>(BASE + '/media' + query({ name: file.name.slice(0, 200) }), file),
};

export const flashError = (e: unknown) => (e instanceof ApiError && e.status === 404 ? 'Não encontrado no servidor. ' : '') + ((e as Error)?.message || 'Erro inesperado.');

/* ---------- imagens e áudios ---------- */
export interface Media { url: string; type: string }
const media = new Map<string, Promise<Media>>();
let mediaOwner = '';
export function loadMedia(id: string): Promise<Media> {
  const me = Store.user?.id || '';
  if (mediaOwner !== me) {
    media.forEach((p) => p.then((m) => URL.revokeObjectURL(m.url), () => {}));
    media.clear();
    mediaOwner = me;
  }
  let p = media.get(id);
  if (!p) {
    p = http.blob(BASE + '/media/' + enc(id)).then((b) => ({ url: URL.createObjectURL(b), type: b.type }));
    media.set(id, p);
    p.catch(() => media.delete(id)); // falhou: tenta de novo na próxima vez
  }
  return p;
}

/* ---------- árvore de baralhos ---------- */
export interface DeckRow { deck: Deck; depth: number; path: string; children: number }

/* baralhos na ordem da árvore; os de dentro de um recolhido ficam de fora */
export function deckRows(decks: Deck[], collapsed: Set<string> = new Set()): DeckRow[] {
  const ids = new Set(decks.map((d) => d.id));
  const kids = new Map<string, Deck[]>();
  decks.forEach((d) => { const k = d.parentId && ids.has(d.parentId) ? d.parentId : ''; kids.set(k, [...(kids.get(k) || []), d]); });
  const out: DeckRow[] = [];
  const walk = (parent: string, depth: number, prefix: string) => {
    (kids.get(parent) || []).slice().sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { numeric: true })).forEach((deck) => {
      const path = prefix + deck.name;
      out.push({ deck, depth, path, children: kids.get(deck.id)?.length || 0 });
      if (!collapsed.has(deck.id)) walk(deck.id, depth + 1, path + ' › ');
    });
  };
  walk('', 0, '');
  return out;
}

/* ids do baralho e de tudo que está dentro dele */
export function deckSubtree(decks: Deck[], id: string) {
  const out = new Set([id]);
  for (let size = 0; size !== out.size;) { size = out.size; decks.forEach((d) => { if (d.parentId && out.has(d.parentId)) out.add(d.id); }); }
  return out;
}

/* cartões para hoje: os baralhos principais já somam os de dentro, com os limites do dia */
export function cardsToday(decks: Deck[]) {
  const ids = new Set(decks.map((d) => d.id));
  return decks.filter((d) => !d.parentId || !ids.has(d.parentId))
    .reduce((n, { counts: c }) => n + c.newCards + c.learning + c.review, 0);
}

/* baralho de uma disciplina, o mais alto na árvore; sem disciplina, o primeiro da lista */
export function deckForSubject(decks: Deck[], subjectId: string): Deck | null {
  const rows = deckRows(decks);
  if (!subjectId) return rows[0]?.deck || null;
  return rows.filter((r) => r.deck.subjectId === subjectId).sort((a, b) => a.depth - b.depth)[0]?.deck || null;
}

/* ---------- lista de baralhos em memória, usada em mais de uma tela ---------- */
const listeners = new Set<() => void>();
let list: Deck[] | null = null;
let owner = '';
let error = '';
let version = 0;
let request = 0;
let loading: Promise<void> | null = null;
const emit = () => { version++; listeners.forEach((fn) => fn()); };

export const Decks = {
  get list() { return owner === Store.user?.id ? list : null; },
  get error() { return error; },
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  getVersion() { return version; },
  async load() {
    const me = Store.user?.id;
    if (!me) return;
    const mine = ++request;
    try {
      const got = await flash.decks();
      if (mine !== request) return; // chegou depois de um pedido mais novo
      list = got; owner = me; error = '';
    } catch (e) {
      if (mine !== request) return;
      error = e instanceof ApiError && e.status === 404 ? 'O servidor ainda não tem os flashcards. Atualize a API e tente de novo.' : (e as Error).message;
    }
    emit();
  },
};

/* várias telas abertas juntas pedem a lista ao mesmo tempo: um pedido só */
const loadOnce = () => (loading ??= Decks.load().finally(() => { loading = null; }));

export function useDecks() {
  useSyncExternalStore(Decks.subscribe, Decks.getVersion, () => -1);
  useEffect(() => { loadOnce(); }, []);
  return Decks;
}
