/* Roteiro de um tópico: a lista de partes menores, em ordem de estudo, para um
   assunto grande demais para um bloco ("Java"). Regras puras, cobertas por
   lib/roteiro.test.ts. */

import { parseTopicsText } from './edital';
import type { Topic, TopicStep } from './types';

export const pendingSteps = (t: Pick<Topic, 'steps'> | null | undefined): TopicStep[] => t?.steps?.filter((s) => !s.done) || [];

const key = (name: string) => name.trim().toLowerCase();

const NUMBERED = /^(\d+(?:\.\d+)+\.?\s+|\d{1,3}\s*(?:[.)]\s*|[-–]\s+))/;
const BULLET = /^(?:[-*•▪●·]\s+|\[[ xX]?\]\s*)+/;

/* Texto escrito à mão ou colado de um chat → nomes das partes, uma por linha */
export function parseRoteiro(text: string): string[] {
  let lines = String(text || '').replace(/\r/g, '').split('\n')
    .map((l) => l.trim().replace(/\*\*|`/g, ''))
    .filter((l) => l && !/^(#|~~~|-{3,}$)/.test(l) && !/:$/.test(l));
  // tudo em uma linha só: separa como no edital (numeração, ";" ou ". ")
  if (lines.length === 1) lines = parseTopicsText(lines[0]).map((t) => t.name);
  // "1 Sintaxe ⏎ 2 Tipos": numeração sem pontuação só sai se for uma sequência
  const sequence = lines.length > 1 && lines.every((l, i) => l.startsWith(i + 1 + ' '));
  const names = lines.map((l, i) => {
    const s = l.replace(BULLET, '');
    return (sequence ? s.slice(String(i + 1).length) : s.replace(NUMBERED, '')).replace(/[\s.;,]+$/, '').trim();
  });
  const seen = new Set<string>();
  return names.filter((n) => n && !seen.has(key(n)) && !!seen.add(key(n)));
}

/* Lista nova de partes, mantendo o id das que já existiam com o mesmo nome */
export function buildSteps(old: TopicStep[], names: string[], done: Set<string>, uid: () => string): TopicStep[] {
  const byName = new Map(old.map((s) => [key(s.name), s]));
  return names.map((name) => ({ id: byName.get(key(name))?.id || uid(), name, done: done.has(key(name)) }));
}
export const stepKey = key;

export interface RoteiroContext {
  banca: string;
  cargo: string;
  subject: string;
  topic: string;
  notes: string;
  others: string[]; // demais tópicos da disciplina, para o roteiro não invadir
  blockMinutes: number;
}

/* O mesmo pedido serve para a IA do app (json) e para colar em um chat (texto) */
export function roteiroPrompt(c: RoteiroContext, format: 'json' | 'texto') {
  return [
    'Monte um roteiro de estudo para um tópico de edital de concurso público brasileiro.',
    '',
    'Disciplina: ' + c.subject,
    'Tópico: ' + c.topic,
    c.cargo ? 'Cargo: ' + c.cargo : null,
    c.banca ? 'Banca: ' + c.banca : null,
    c.notes ? 'Anotações do candidato: ' + c.notes : null,
    c.others.length ? 'Outros tópicos da mesma disciplina, que serão estudados à parte e não devem ser repetidos: ' + c.others.join('; ') : null,
    '',
    'Divida o tópico em partes menores, em ordem de estudo (do básico ao avançado).',
    'Cada parte deve caber em um bloco de ' + c.blockMinutes + ' minutos e ter um nome curto e específico.',
    'Inclua só o que costuma ser cobrado para esse cargo e banca, sem partes genéricas como "introdução", "revisão" ou "exercícios". Use entre 4 e 30 partes, conforme o tamanho do assunto.',
    format === 'json'
      ? 'Responda somente com um objeto JSON válido no formato {"partes": ["...", "..."]}.'
      : 'Responda somente com a lista, uma parte por linha, sem numeração nem comentários.',
  ].filter((l): l is string => typeof l === 'string').join('\n');
}
