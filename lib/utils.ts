/* Utilidades puras: datas, formatação e coleções (sem DOM) */

const pad = (n: number) => String(n).padStart(2, '0');

export const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
export const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 9);

/* ---------- datas (fuso local, formato yyyy-mm-dd) ---------- */
export const toISO = (d: Date = new Date()) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
export const today = () => toISO(new Date());
export const parse = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (iso: string, n: number) => { const d = parse(iso); d.setDate(d.getDate() + n); return toISO(d); };
export const addMonths = (iso: string, n: number) => { const d = parse(iso); d.setDate(1); d.setMonth(d.getMonth() + n); return toISO(d); };
export const diffDays = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / 86400000);
export const weekStart = (iso?: string) => { const d = parse(iso || today()); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return toISO(d); };
export const monthStart = (iso?: string) => (iso || today()).slice(0, 8) + '01';
export const monthEnd = (iso?: string) => { const d = parse(monthStart(iso)); d.setMonth(d.getMonth() + 1); d.setDate(0); return toISO(d); };
export const range = (from: string, to: string) => { const out: string[] = []; let c = from; while (c <= to) { out.push(c); c = addDays(c, 1); } return out; };
export const weekday = (iso: string) => parse(iso).getDay();
export const timeNow = () => { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
export const hmToMin = (hm: string) => { if (!hm) return 0; const [h, m] = hm.split(':').map(Number); return h * 60 + (m || 0); };
export const minToHM = (min: number) => { min = ((min % 1440) + 1440) % 1440; return pad(Math.floor(min / 60)) + ':' + pad(min % 60); };

export const fmtDate = (iso: string) => { if (!iso) return ''; const [y, m, d] = iso.split('-'); return d + '/' + m + '/' + y; };
export const fmtDateShort = (iso: string) => { if (!iso) return ''; const [, m, d] = iso.split('-'); return d + '/' + m; };
export const fmtDateLong = (iso: string) => { const d = parse(iso); return WEEKDAYS[d.getDay()] + ', ' + d.getDate() + ' de ' + MONTHS[d.getMonth()]; };
export const fmtMonth = (iso: string) => { const d = parse(iso); return MONTHS[d.getMonth()].replace(/^./, (c) => c.toUpperCase()) + ' de ' + d.getFullYear(); };
export const relDay = (iso: string) => {
  const diff = diffDays(today(), iso);
  if (diff === 0) return 'hoje';
  if (diff === 1) return 'amanhã';
  if (diff === -1) return 'ontem';
  if (diff > 1 && diff < 7) return 'em ' + diff + ' dias';
  if (diff < -1 && diff > -30) return 'há ' + -diff + ' dias';
  return fmtDate(iso);
};
export const fmtDateTime = (ts: number) => { const d = new Date(ts); return fmtDate(toISO(d)) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };

/* ---------- tempo ---------- */
export const fmtMin = (min: number, opts?: { zero?: string }) => {
  min = Math.round(min || 0);
  if (min <= 0) return opts && opts.zero !== undefined ? opts.zero : '0min';
  const h = Math.floor(min / 60), m = min % 60;
  if (!h) return m + 'min';
  if (!m) return h + 'h';
  return h + 'h' + pad(m);
};
export const fmtHours = (min: number) => (Math.round((min / 60) * 10) / 10).toLocaleString('pt-BR') + 'h';
export const fmtClock = (sec: number) => {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return (h ? h + ':' + pad(m) : pad(m)) + ':' + pad(s);
};
export const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
export const fmtNum = (n: number) => (n || 0).toLocaleString('pt-BR');

/* ---------- coleções ---------- */
export const sum = <T>(arr: T[], fn?: (x: T) => number) => arr.reduce((s, x) => s + (Number(fn ? fn(x) : x) || 0), 0);
export const groupBy = <T>(arr: T[], fn: (x: T) => string) => {
  const m: Record<string, T[]> = {};
  arr.forEach((x) => { const k = fn(x); (m[k] = m[k] || []).push(x); });
  return m;
};
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const clone = <T>(o: T): T => JSON.parse(JSON.stringify(o));

/* ---------- texto ---------- */
export const initials = (name: string) => (name || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
export const plural = (n: number, one: string, many: string) => n + ' ' + (n === 1 ? one : many);
export const slug = (s: string) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

/* ---------- arquivos (navegador) ---------- */
export function download(filename: string, text: string, type = 'application/json') {
  const blob = new Blob([text], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function pickFile(accept = ''): Promise<{ name: string; text: string } | null> {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = accept;
    inp.onchange = () => {
      const f = inp.files?.[0]; if (!f) return resolve(null);
      const r = new FileReader();
      r.onload = () => resolve({ name: f.name, text: String(r.result) });
      r.readAsText(f);
    };
    inp.click();
  });
}

export const greeting = () => { const h = new Date().getHours(); return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite'; };
