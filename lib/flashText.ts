/* Texto dos flashcards: regras puras, cobertas por lib/flashText.test.ts.
   - lacunas do cloze no formato do Anki: {{c1::resposta}} ou {{c1::resposta::dica}}
   - um Markdown pequeno (negrito, itálico, código, listas, títulos, links)
   - imagens e áudios guardados na API: ![nome](media:ID)
   - comparação da resposta digitada e leitura de listas coladas */

/* ---------- lacunas ---------- */
export function clozeNumbers(text: string): number[] {
  const out = new Set<number>();
  for (const m of text.matchAll(/\{\{c(\d{1,3})::/g)) { const n = Number(m[1]); if (n >= 1 && n <= 500) out.add(n); }
  return [...out].sort((a, b) => a - b);
}

/* envolve o trecho selecionado numa lacuna; same = repete o último número (mesmo cartão) */
export function wrapCloze(text: string, start: number, end: number, same = false) {
  const last = clozeNumbers(text).pop() || 0;
  const n = same ? Math.max(1, last) : last + 1;
  const open = '{{c' + n + '::';
  const inner = text.slice(start, end);
  return { text: text.slice(0, start) + open + inner + '}}' + text.slice(end), start: start + open.length, end: start + open.length + inner.length };
}

/* ---------- Markdown ---------- */
export interface Segment { text: string; cloze: boolean }

export type Inline =
  | { t: 'text'; text: string }
  | { t: 'br' }
  | { t: 'code'; text: string }
  | { t: 'media'; id: string; alt: string }
  | { t: 'link'; href: string; children: Inline[] }
  | { t: 'b' | 'i' | 'cloze'; children: Inline[] };

export type Block =
  | { t: 'p' | 'h'; children: Inline[] }
  | { t: 'ul' | 'ol'; items: Inline[][] }
  | { t: 'pre'; text: string };

/* marcas internas de início e fim da lacuna (área de uso privado do Unicode) */
const ON = '\uE000', OFF = '\uE001';
const MARKS = /[\uE000\uE001]/g;

/* Junta os trechos num texto só. Uma lacuna com várias linhas é fechada e reaberta
   em cada uma, para não atravessar parágrafos nem esconder o marcador da lista. */
export function joinSegments(segs: Segment[]) {
  return segs.map((s) => {
    const text = s.text.replace(/\r\n?/g, '\n').replace(MARKS, '');
    if (!s.cloze) return text;
    return ON + text.replace(/\n+(\s*(?:[-*]|\d+[.)])\s+|#{1,4}\s+)?/g, (nl, prefix = '') => OFF + nl.slice(0, nl.length - prefix.length) + prefix + ON) + OFF;
  }).join('');
}

const INLINE = /\uE000([^\uE001]*)\uE001|!\[([^\]\n]*)\]\(media:([\w-]+)\)|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|`([^`\n]+)`|\*\*([^\s*](?:[^\n]*?[^\s*])?)\*\*|\*([^\s*](?:[^*\n]*[^\s*])?)\*|(\n)/g;

export function parseInline(src: string): Inline[] {
  const out: Inline[] = [];
  const text = (s: string) => { const c = s.replace(MARKS, ''); if (c) out.push({ t: 'text', text: c }); };
  let pos = 0;
  for (const m of src.matchAll(INLINE)) {
    text(src.slice(pos, m.index));
    pos = m.index + m[0].length;
    if (m[1] !== undefined) { if (m[1]) out.push({ t: 'cloze', children: parseInline(m[1]) }); }
    else if (m[3] !== undefined) out.push({ t: 'media', id: m[3], alt: m[2] });
    else if (m[5] !== undefined) out.push({ t: 'link', href: m[5], children: parseInline(m[4]) });
    else if (m[6] !== undefined) out.push({ t: 'code', text: m[6].replace(MARKS, '') });
    else if (m[7] !== undefined) out.push({ t: 'b', children: parseInline(m[7]) });
    else if (m[8] !== undefined) out.push({ t: 'i', children: parseInline(m[8]) });
    else out.push({ t: 'br' });
  }
  text(src.slice(pos));
  return out;
}

export function parseBlocks(src: string): Block[] {
  const out: Block[] = [];
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  let para: string[] = [];
  const flush = () => { if (para.length) out.push({ t: 'p', children: parseInline(para.join('\n')) }); para = []; };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.startsWith('```')) {
      const end = lines.findIndex((l, j) => j > i && l.startsWith('```'));
      if (end > 0) {
        flush();
        out.push({ t: 'pre', text: lines.slice(i + 1, end).join('\n').replace(MARKS, '') });
        i = end;
        continue;
      }
    }
    if (!line.replace(MARKS, '').trim()) { flush(); continue; }
    const h = line.match(/^(\uE000?)#{1,4}\s+(.*)$/);
    if (h) { flush(); out.push({ t: 'h', children: parseInline(h[1] + h[2]) }); continue; }
    const li = line.match(/^(\uE000?)\s*(?:([-*])|\d+[.)])\s+(.*)$/);
    if (li) {
      flush();
      const t = li[2] ? 'ul' : 'ol';
      const last = out[out.length - 1];
      const prevIsItem = i > 0 && /^\uE000?\s*(?:[-*]|\d+[.)])\s+/.test(lines[i - 1]);
      const item = parseInline(li[1] + li[3]);
      if (last && last.t === t && prevIsItem) last.items.push(item);
      else out.push({ t, items: [item] });
      continue;
    }
    para.push(line);
  }
  flush();
  return out;
}

/* texto corrido para listas: sem marcação, com a lacuna mostrando a resposta */
export function plainText(src: string) {
  let s = src;
  for (let prev = ''; prev !== s;) { prev = s; s = s.replace(/\{\{c\d{1,3}::((?:(?!\{\{c\d|\}\})[\s\S])*?)(?:::(?:(?!\}\})[\s\S])*)?\}\}/g, '$1'); }
  return s.replace(/!\[([^\]\n]*)\]\(media:[\w-]+\)/g, (_, alt) => '[' + (alt || 'arquivo') + ']')
    .replace(/\[([^\]\n]+)\]\(https?:[^)]+\)/g, '$1').replace(/\*\*|`/g, '').replace(/\*([^\s*](?:[^*\n]*[^\s*])?)\*/g, '$1').replace(/^#{1,4}\s+/gm, '').replace(/\s+/g, ' ').trim();
}

/* ---------- resposta digitada ---------- */
export interface DiffPart { text: string; ok: boolean }

const fold = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/* compara letra a letra (maior subsequência em comum), sem diferenciar maiúsculas */
export function compareTyped(typed: string, expected: string): { ok: boolean; typed: DiffPart[]; expected: DiffPart[] } {
  const a = [...typed.replace(/\s+/g, ' ').trim()].slice(0, 500), b = [...expected.replace(/\s+/g, ' ').trim()].slice(0, 500);
  const same = (i: number, j: number) => a[i].toLowerCase() === b[j].toLowerCase();
  const L = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = same(i, j) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const ta: DiffPart[] = [], tb: DiffPart[] = [];
  const push = (arr: DiffPart[], ch: string, ok: boolean) => { const l = arr[arr.length - 1]; if (l && l.ok === ok) l.text += ch; else arr.push({ text: ch, ok }); };
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && same(i, j)) { push(ta, a[i++], true); push(tb, b[j++], true); }
    else if (j >= b.length || (i < a.length && L[i + 1][j] >= L[i][j + 1])) push(ta, a[i++], false);
    else push(tb, b[j++], false);
  }
  return { ok: fold(typed) === fold(expected), typed: ta, expected: tb };
}

/* ---------- lista colada (planilha, CSV ou texto exportado do Anki) ---------- */
export interface ImportRow { front: string; back: string }

/* Uma linha por cartão: frente e verso separados por tabulação ou ponto e vírgula.
   Campos entre aspas podem ter o separador e quebras de linha. */
export function parseImport(text: string): { rows: ImportRow[]; skipped: number } {
  const src = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').replace(/^(?:#[a-z ]+:.*\n)+/i, '');
  const sep = src.includes('\t') ? '\t' : ';';
  const table: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  const endCell = () => { row.push(cell.trim()); cell = ''; };
  const endRow = () => { endCell(); if (row.some(Boolean)) table.push(row); row = []; };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (ch === '"' && !cell.trim() && /"\s*(?:[\t;\n]|$)/.test(src.slice(i + 1))) { quoted = true; cell = ''; }
    else if (ch === sep) endCell();
    else if (ch === '\n') endRow();
    else cell += ch;
  }
  endRow();
  const rows = table.filter((r) => r[0] && r[1]).map((r) => ({ front: r[0], back: r[1] }));
  return { rows, skipped: table.length - rows.length };
}
