/* Contas de redação usadas na lista e no editor */

import * as U from './utils';
import type { EssayCorrection, EssayStatus } from './types';

/* linhas estimadas como numa folha manuscrita: cada linha do texto ocupa ceil(caracteres / cpl) */
export function essayStats(text: string, cpl: number) {
  const t = text || '';
  const words = (t.trim().match(/\S+/g) || []).length;
  const paras = t.split(/\n+/).filter((p) => p.trim()).length;
  const lines = t ? t.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / cpl)), 0) : 0;
  return { words, chars: t.length, charsNoSpace: t.replace(/\s/g, '').length, paras, lines };
}

/* nota final; no modelo CEBRASPE desconta 2 × erros ÷ linhas */
export function scoreOf(c: Pick<EssayCorrection, 'scores' | 'mode' | 'errors' | 'lines'>) {
  const max = U.sum(c.scores, (x) => x.max);
  let total = U.sum(c.scores, (x) => x.score);
  if (c.mode === 'cebraspe' && c.lines) total = Math.max(0, total - (2 * (c.errors || 0)) / c.lines);
  return { total: Math.round(total * 100) / 100, max };
}

export const STATUS: Record<EssayStatus, [string, string]> = {
  rascunho: ['Rascunho', ''], concluida: ['Concluída', 'primary'], corrigida: ['Corrigida', 'ok'],
};

export const fmtScore = (n: number) => n.toLocaleString('pt-BR');
