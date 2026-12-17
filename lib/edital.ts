/* Leitura do conteúdo programático colado do PDF do edital, com o mínimo de
   formatação manual. Regras puras (sem DOM), cobertas por lib/edital.test.ts.

   Disciplinas são reconhecidas por:
   - linha começando com #            (# Direito Constitucional)
   - NOME EM MAIÚSCULAS seguido de :  (LÍNGUA PORTUGUESA: 1 Compreensão...), mesmo no meio do parágrafo
   - linha toda em maiúsculas          (DIREITO ADMINISTRATIVO)
   - linha curta seguida de uma lista que começa em 1 (Raciocínio Lógico ⏎ 1 Proposições...)
   Títulos sem tópicos (CONHECIMENTOS BÁSICOS, ANEXO II...) são descartados.

   Tópicos: numerados (1, 2, 2.1, 1.2.3) no mesmo parágrafo ou um por linha; sem
   numeração, um por linha ou separados por ponto/ponto e vírgula. Linhas quebradas
   pelo PDF são juntadas de volta. */

export interface ParsedTopic { num: string; name: string; level: number }
export interface ParsedSubject { name: string; topics: ParsedTopic[] }

const UP = 'A-ZÁÉÍÓÚÂÊÔÃÕÀÇÜ';
const LETTERS = /[A-Za-zÀ-ÖØ-öø-ÿ]/g;
const NOISE = /^(p[áa]gina\s+\d+(\s+de\s+\d+)?|\d+|\d+\s*\/\s*\d+)$/i;
const LOWER_WORDS = new Set(['a', 'à', 'ao', 'aos', 'as', 'às', 'com', 'da', 'das', 'de', 'do', 'dos', 'e', 'em', 'na', 'nas', 'no', 'nos', 'o', 'os', 'ou', 'para', 'por', 'sobre']);

/* maiúsculas em pelo menos 85% das letras */
export function isUpperText(s: string) {
  const letters = s.match(LETTERS) || [];
  if (letters.length < 3) return false;
  const up = letters.filter((c) => c !== c.toLowerCase()).length;
  return up / letters.length >= 0.85;
}

/* LÍNGUA PORTUGUESA → Língua Portuguesa; nomes já em caixa mista ficam como estão */
export function prettyName(s: string) {
  let name = s.replace(/^#+\s*/, '').replace(/\s+/g, ' ').replace(/[\s:.;–-]+$/, '').trim();
  if (isUpperText(name)) {
    name = name.toLowerCase().split(' ').map((w, i) => {
      if (i > 0 && LOWER_WORDS.has(w)) return w;
      if (/^(i{1,3}|iv|v|vi{1,3}|ix|x)$/.test(w)) return w.toUpperCase(); // algarismos romanos
      return w.charAt(0).toUpperCase() + w.slice(1);
    }).join(' ');
  }
  return name;
}

const cleanName = (s: string) => s
  .replace(/^[-•*–·▪●]\s*/, '')
  .replace(/^[a-z]\)\s+/, '')
  .replace(/\s+/g, ' ')
  .replace(/[\s.;,]+$/, '')
  .trim();

/* junta linhas quebradas pelo PDF: hífen no fim da linha e linhas que começam em minúscula */
function joinWrapped(lines: string[]) {
  const out: string[] = [];
  lines.forEach((line) => {
    const prev = out[out.length - 1];
    if (prev !== undefined && /[a-zà-ÿ]-$/.test(prev) && /^[a-zà-ÿ]/.test(line)) out[out.length - 1] = prev.slice(0, -1) + line;
    else if (prev !== undefined && /^[a-zà-ÿ(,]/.test(line)) out[out.length - 1] = prev + ' ' + line;
    else out.push(line);
  });
  return out;
}

/* marcadores de numeração em sequência plausível (1, 2, 2.1, 2.2, 3...),
   para não confundir "Lei 8.112" ou "art. 37" com tópicos */
const MARKER = new RegExp('(?:^|\\s)(\\d{1,2}(?:\\.\\d{1,2})*)(?:\\.|\\)|\\s*[-–])?\\s+(?=["“(' + UP + '])', 'g');

function numberedMarkers(flat: string) {
  const found: { num: string; start: number; end: number }[] = [];
  let lastTop = 0;
  for (const m of flat.matchAll(MARKER)) {
    const parts = m[1].split('.').map(Number);
    const ok = !found.length ? parts[0] <= 3 : parts[0] === lastTop + 1 || (parts[0] === lastTop && parts.length > 1);
    if (!ok) continue;
    const start = m.index! + (m[0].length - m[0].trimStart().length);
    found.push({ num: m[1], start, end: m.index! + m[0].length });
    lastTop = parts[0];
  }
  return found;
}

/* corpo de uma disciplina → tópicos */
export function parseTopicsText(text: string): ParsedTopic[] {
  const lines = String(text || '').replace(/\r/g, '').replace(/ /g, ' ').split('\n').map((l) => l.trim()).filter((l) => l && !NOISE.test(l));
  if (!lines.length) return [];
  const joined = joinWrapped(lines);
  const flat = joined.join(' ');
  const marks = numberedMarkers(flat);

  if (marks.length >= 2 || (marks.length === 1 && joined.length === 1)) {
    const out: ParsedTopic[] = [];
    const pre = cleanName(flat.slice(0, marks[0].start));
    if (pre.length > 3) out.push({ num: '', name: pre, level: 1 });
    marks.forEach((m, i) => {
      const name = cleanName(flat.slice(m.end, i + 1 < marks.length ? marks[i + 1].start : undefined));
      if (name) out.push({ num: m.num, name, level: Math.min(4, m.num.split('.').length) });
    });
    return out;
  }

  // sem numeração: um por linha, ou separados por ";" / ". " dentro do parágrafo
  const items = joined.length > 1 ? joined : joined[0].split(new RegExp(';\\s+|\\.\\s+(?=[' + UP + '])'));
  return items.map(cleanName).filter(Boolean).map((name) => ({ num: '', name: name.charAt(0).toUpperCase() + name.slice(1), level: 1 }));
}

/* texto inteiro → disciplinas com tópicos */
export function parseEditalText(text: string): ParsedSubject[] {
  const lines = String(text || '').replace(/\r/g, '').replace(/ /g, ' ').split('\n').map((l) => l.trim());
  const blocks: { name: string; body: string[] }[] = [];
  let cur: { name: string; body: string[] } | null = null;
  const open = (name: string) => { cur = { name, body: [] }; blocks.push(cur); return cur; };
  const add = (s: string) => { s = s.trim(); if (!s) return; (cur || open('Disciplina sem nome')).body.push(s); };
  const nextLine = (i: number) => { for (let j = i + 1; j < lines.length; j++) if (lines[j] && !NOISE.test(lines[j])) return lines[j]; return ''; };
  // "NOME EM MAIÚSCULAS:" no início da linha ou depois do fim de uma frase
  const inlineHead = new RegExp('(^|[.;]\\s+)([' + UP + '][' + UP + '0-9 ,/()ºª°–-]*[' + UP + ')])\\s*:\\s*', 'g');

  lines.forEach((line, i) => {
    if (!line || NOISE.test(line)) return;
    if (line.startsWith('#')) {
      const m = line.match(/^#+\s*(.+?)\s*:\s+(\S.*)$/);
      if (m) { open(prettyName(m[1])); add(m[2]); } else open(prettyName(line));
      return;
    }
    // cabeçalhos com dois-pontos dentro da linha
    let last = 0, hit = false;
    for (const m of line.matchAll(inlineHead)) {
      const name = m[2];
      if (!isUpperText(name) || name.length > 120) continue;
      add(line.slice(last, m.index! + m[1].length));
      open(prettyName(name));
      last = m.index! + m[0].length;
      hit = true;
    }
    if (hit) { add(line.slice(last)); return; }
    // linha toda em maiúsculas, sem numeração
    if (isUpperText(line) && line.length <= 120 && !/^\d/.test(line)) { open(prettyName(line)); return; }
    // título em caixa mista seguido de lista que começa em 1
    if (line.length <= 80 && !/^\d/.test(line) && !/[.;,]$/.test(line) && /^1(\.|\)|\s|-|–)/.test(nextLine(i)) && !/^1\.\d/.test(nextLine(i))) {
      open(prettyName(line));
      return;
    }
    add(line);
  });

  const parsed = blocks.map((b) => ({ name: b.name, topics: parseTopicsText(b.body.join('\n')) }));
  // títulos de grupo (CONHECIMENTOS BÁSICOS...) não têm tópicos
  return parsed.some((b) => b.topics.length) ? parsed.filter((b) => b.topics.length) : parsed;
}
