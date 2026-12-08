'use client';

/* Gráficos em SVG: barras, rosca e mapa de constância, mais o tooltip global.
   Qualquer elemento com data-tip (e opcionalmente data-tip-title) mostra o tooltip. */

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import * as U from '@/lib/utils';

function barPath(x: number, y: number, w: number, h: number, r: number) {
  if (h <= 0) return '';
  r = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`;
}
function niceMax(v: number) {
  if (v <= 0) return 1;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

function useWidth(fallback = 640) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(320, el.clientWidth || fallback)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [fallback]);
  return [ref, w] as const;
}

export interface BarDatum { label: string; value: number; color?: string; tip?: string; tipTitle?: string }

export function Bars({ data, goal, fmt = String, minutes, height = 200, label = 'Gráfico de barras', maxLabels = 14 }: {
  data: BarDatum[]; goal?: number; fmt?: (v: number) => string; minutes?: boolean; height?: number; label?: string; maxLabels?: number;
}) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const H = height, padL = 40, padB = 26, padT = 10, padR = 8;
  const rawMax = Math.max(goal || 0, ...data.map((d) => d.value), 1);
  const rh = rawMax / 60;
  const maxV = minutes ? (rh <= 1 ? 60 : rh <= 2 ? 120 : Math.ceil(rh / 4) * 240) : niceMax(rawMax);
  const iw = W - padL - padR, ih = H - padT - padB;
  const slot = iw / Math.max(1, data.length);
  const bw = Math.max(4, Math.min(42, slot * 0.62));
  const every = Math.ceil(data.length / Math.min(maxLabels, Math.floor((W - 48) / 46)));
  const axis = (v: number) => (minutes ? (v % 60 === 0 ? v / 60 + 'h' : U.fmtMin(v)) : fmt(v));

  return (
    <div ref={ref} className="chart" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {[0, 1, 2, 3, 4].map((i) => {
          const y = padT + ih - (ih * i) / 4;
          return (
            <g key={i}>
              <line className={i === 0 ? 'baseline' : 'grid-line'} x1={padL} x2={W - padR} y1={y} y2={y} />
              <text className="axis" x={padL - 6} y={y + 4} textAnchor="end">{axis((maxV * i) / 4)}</text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.value / maxV) * ih;
          const x = padL + slot * i + (slot - bw) / 2;
          return (
            <g key={i}>
              <path className={'mark-bar' + (hover !== null && hover !== i ? ' dim' : '')} d={barPath(x, padT + ih - h, bw, h, 4)} fill={d.color || 'var(--series-1)'} />
              <rect className="hit" x={padL + slot * i} y={padT} width={slot} height={ih}
                data-tip-title={d.tipTitle || d.label} data-tip={d.tip || fmt(d.value)} onMouseEnter={() => setHover(i)} />
              {i % every === 0 && <text className="axis" x={x + bw / 2} y={H - 8} textAnchor="middle">{d.label}</text>}
            </g>
          );
        })}
        {goal ? (() => {
          const gy = padT + ih - (goal / maxV) * ih;
          return <>
            <line className="goal-line" x1={padL} x2={W - padR} y1={gy} y2={gy} />
            <text className="axis" x={W - padR} y={gy - 5} textAnchor="end">meta {fmt(goal)}</text>
          </>;
        })() : null}
      </svg>
    </div>
  );
}

/* Linha com pontos (ex.: evolução dos acertos por semana) */
export function Line({ points, max, fmt = String, height = 200, label = 'Gráfico de linha', color = 'var(--series-1)' }: {
  points: BarDatum[]; max?: number; fmt?: (v: number) => string; height?: number; label?: string; color?: string;
}) {
  const [ref, W] = useWidth();
  const H = height, padL = 40, padB = 26, padT = 12, padR = 14;
  const maxV = max || niceMax(Math.max(...points.map((p) => p.value), 1));
  const iw = W - padL - padR, ih = H - padT - padB;
  const step = points.length > 1 ? iw / (points.length - 1) : 0;
  const xy = points.map((p, i) => [padL + (points.length > 1 ? step * i : iw / 2), padT + ih - (p.value / maxV) * ih]);
  const every = Math.ceil(points.length / Math.min(10, Math.floor((W - 54) / 46)));
  return (
    <div ref={ref} className="chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {[0, 1, 2, 3, 4].map((i) => {
          const y = padT + ih - (ih * i) / 4;
          return (
            <g key={i}>
              <line className={i === 0 ? 'baseline' : 'grid-line'} x1={padL} x2={W - padR} y1={y} y2={y} />
              <text className="axis" x={padL - 6} y={y + 4} textAnchor="end">{fmt((maxV * i) / 4)}</text>
            </g>
          );
        })}
        {points.length > 0 && (
          <polyline fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" points={xy.map((p) => p.join(',')).join(' ')} />
        )}
        {points.map((p, i) => (
          <g key={i}>
            <circle cx={xy[i][0]} cy={xy[i][1]} r={4.5} fill={color} stroke="var(--surface)" strokeWidth={2} />
            <circle className="hit" r={14} cx={xy[i][0]} cy={xy[i][1]} data-tip-title={p.tipTitle || p.label} data-tip={p.tip || fmt(p.value)} />
            {(i % every === 0 || i === points.length - 1) && <text className="axis" x={xy[i][0]} y={H - 8} textAnchor="middle">{p.label}</text>}
          </g>
        ))}
      </svg>
    </div>
  );
}

/* Barras horizontais com rótulo e valor (ex.: tempo por disciplina) */
export function HBars({ rows }: { rows: { label: string; value: number; display: string; color: string; tip?: string }[] }) {
  if (!rows.length) return <p className="muted small">Sem dados no período.</p>;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="hbar">
      {rows.map((r, i) => (
        <div key={i} style={{ display: 'contents' }}>
          <div className="lbl" title={r.label}><i className="dot" style={{ background: r.color }} />{r.label}</div>
          <div className="track" data-tip-title={r.label} data-tip={r.tip || r.display}><i style={{ width: ((r.value / max) * 100).toFixed(1) + '%', background: r.color }} /></div>
          <div className="val">{r.display}</div>
        </div>
      ))}
    </div>
  );
}

export function Donut({ segments, fmt = String, center, centerSub = 'total', label = 'Distribuição' }: {
  segments: { label: string; value: number; color: string }[]; fmt?: (v: number) => string; center?: string; centerSub?: string; label?: string;
}) {
  const segs = segments.filter((x) => x.value > 0);
  const total = U.sum(segs, (x) => x.value);
  const R = 70, r = 46, C = 80;
  const p = (rad: number, a: number) => (C + rad * Math.cos(a)).toFixed(2) + ',' + (C + rad * Math.sin(a)).toFixed(2);
  let a0 = -Math.PI / 2;
  const gap = segs.length > 1 ? 0.025 : 0;
  const paths = segs.map((g) => {
    const a1 = a0 + (g.value / total) * Math.PI * 2;
    const s0 = a0 + gap / 2, s1 = Math.max(s0 + 0.001, a1 - gap / 2);
    const large = s1 - s0 > Math.PI ? 1 : 0;
    a0 = a1;
    const d = segs.length === 1
      ? `M${p(R, 0)}A${R},${R} 0 1 1 ${p(R, Math.PI)}A${R},${R} 0 1 1 ${p(R, 0)}M${p(r, 0)}A${r},${r} 0 1 0 ${p(r, Math.PI)}A${r},${r} 0 1 0 ${p(r, 0)}Z`
      : `M${p(R, s0)}A${R},${R} 0 ${large} 1 ${p(R, s1)}L${p(r, s1)}A${r},${r} 0 ${large} 0 ${p(r, s0)}Z`;
    return { g, d };
  });

  return (
    <div className="donut-wrap">
      <div className="chart">
        <svg viewBox="0 0 160 160" role="img" aria-label={label}>
          {!total
            ? <circle cx="80" cy="80" r={(R + r) / 2} fill="none" stroke="var(--surface-3)" strokeWidth={R - r} />
            : paths.map(({ g, d }, i) => (
              <path key={i} d={d} fill={g.color} fillRule="evenodd" style={{ cursor: 'pointer' }}
                data-tip-title={g.label} data-tip={fmt(g.value) + ' (' + U.pct(g.value, total) + '%)'} />
            ))}
          <text x="80" y="78" textAnchor="middle" style={{ font: '700 20px var(--font-display)', fill: 'var(--ink)' }}>{center || fmt(total)}</text>
          <text x="80" y="97" textAnchor="middle" style={{ fontSize: 11, fill: 'var(--muted)' }}>{centerSub}</text>
        </svg>
      </div>
      {segs.length
        ? <div className="legend">{segs.map((g, i) => <span key={i}><i className="dot" style={{ background: g.color }} />{g.label}<em>{fmt(g.value)}</em></span>)}</div>
        : <p className="muted small">Sem dados no período.</p>}
    </div>
  );
}

/* Mapa de constância: colunas = semanas, linhas = dias */
export function Heatmap({ minutesByDate, weeks = 20, goal = 120 }: { minutesByDate: Record<string, number>; weeks?: number; goal?: number }) {
  const today = U.today();
  const start = U.addDays(U.weekStart(today), -7 * (weeks - 1));
  const cells = Array.from({ length: weeks * 7 }, (_, i) => U.addDays(start, i));
  const mix = (n: number) => `color-mix(in srgb, var(--series-3) ${n}%, var(--surface-3))`;
  return (
    <>
      <div className="heat" role="img" aria-label={'Dias estudados nas últimas ' + weeks + ' semanas'}>
        {cells.map((d) => {
          if (d > today) return <i key={d} className="future" />;
          const m = minutesByDate[d] || 0;
          const l = m <= 0 ? 0 : m < goal * 0.25 ? 1 : m < goal * 0.6 ? 2 : m < goal ? 3 : 4;
          return <i key={d} data-l={l} data-tip-title={U.fmtDateLong(d)} data-tip={m ? U.fmtMin(m) + ' estudados' : 'Sem estudo'} />;
        })}
      </div>
      <div className="heat-legend">
        Menos <i style={{ background: 'var(--surface-3)' }} /><i style={{ background: mix(30) }} /><i style={{ background: mix(55) }} />
        <i style={{ background: mix(80) }} /><i style={{ background: 'var(--series-3)' }} /> Mais (meta diária: {U.fmtMin(goal)})
      </div>
    </>
  );
}

/* Tooltip global */
export function Tooltip() {
  const ref = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ title: string; body: string } | null>(null);
  useEffect(() => {
    const over = (e: MouseEvent) => {
      const t = (e.target as Element).closest?.('[data-tip]');
      setTip(t ? { title: t.getAttribute('data-tip-title') || '', body: t.getAttribute('data-tip') || '' } : null);
    };
    const move = (e: MouseEvent) => {
      const el = ref.current; if (!el || el.hidden) return;
      const w = el.offsetWidth, h = el.offsetHeight;
      let x = e.clientX + 14, y = e.clientY - h - 10;
      if (x + w > window.innerWidth - 8) x = e.clientX - w - 14;
      if (y < 8) y = e.clientY + 18;
      el.style.left = x + 'px'; el.style.top = y + 'px';
    };
    const hide = () => setTip(null);
    document.addEventListener('mouseover', over);
    document.addEventListener('mousemove', move);
    window.addEventListener('scroll', hide, true);
    return () => {
      document.removeEventListener('mouseover', over);
      document.removeEventListener('mousemove', move);
      window.removeEventListener('scroll', hide, true);
    };
  }, []);
  return (
    <div ref={ref} id="tooltip" className="viz-tooltip" role="status" hidden={!tip}>
      {tip?.title && <strong>{tip.title}</strong>}{tip?.body}
    </div>
  );
}
