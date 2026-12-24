'use client';

/* Reordenar listas arrastando pela alça de 6 pontinhos. Usa eventos de ponteiro
   (funciona com mouse e no toque do celular) e só a alça inicia o arraste.
   Ao pegar, uma cópia do item sobe e segue o ponteiro, o lugar dele fica marcado
   e os vizinhos deslizam para abrir espaço. Esc cancela.
   Teclado: com a alça em foco, ↑ e ↓ movem o item.

   Uma instância atende várias listas (ex.: os tópicos de cada disciplina):
   cada lista tem um `group` e os índices são relativos a ela. */

import { useEffect, useRef } from 'react';
import { flushSync } from 'react-dom';
import { dropIndex, shifts, type Box } from '@/lib/reorder';

const DROP_MS = 180;
const EDGE = 80; // distância da borda em que a página começa a rolar

interface Drag {
  group: string;
  from: number;
  over: number;
  rows: HTMLElement[];
  boxes: Box[]; // posições na página, medidas ao pegar
  ghost: HTMLElement;
  startY: number; // ponteiro na página ao pegar
  startScroll: number;
  y: number; // ponteiro na tela
  raf: number;
  dropping: boolean;
}

const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const rowsOf = (group: string) =>
  [...document.querySelectorAll<HTMLElement>('[data-reorder-group]')]
    .filter((el) => el.dataset.reorderGroup === group && el.offsetParent !== null)
    .sort((a, b) => Number(a.dataset.reorderIndex) - Number(b.dataset.reorderIndex));

/* cópia do item que segue o ponteiro; linha de tabela vai dentro de uma tabela com as mesmas colunas */
function makeGhost(row: HTMLElement) {
  const rect = row.getBoundingClientRect();
  const copy = row.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  delete copy.dataset.reorderGroup;
  delete copy.dataset.reorderIndex;

  let inner = copy;
  // numa tabela com rolagem lateral, mostra só a parte visível da linha
  let left = rect.left, right = rect.right;
  if (row instanceof HTMLTableRowElement) {
    const table = row.closest('table')!;
    inner = document.createElement('table');
    inner.className = table.className;
    inner.style.cssText = `width:${rect.width}px;table-layout:fixed`;
    [...(copy as HTMLTableRowElement).cells].forEach((c, i) => { c.style.width = c.style.minWidth = row.cells[i].getBoundingClientRect().width + 'px'; });
    const body = document.createElement('tbody');
    body.append(copy);
    inner.append(body);
    const view = table.parentElement!.getBoundingClientRect();
    left = Math.max(left, view.left);
    right = Math.min(right, view.right);
  } else {
    copy.style.width = rect.width + 'px';
  }
  inner.style.marginLeft = rect.left - left + 'px';

  const ghost = document.createElement('div');
  ghost.className = 'reorder-ghost' + (inner === copy ? '' : ' of-table');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.inert = true;
  ghost.style.cssText = `left:${left}px;top:${rect.top}px;width:${right - left}px;height:${rect.height}px`;
  const card = document.createElement('div');
  card.className = 'reorder-card';
  card.append(inner);
  ghost.append(card);
  return ghost;
}

export function useReorder(onMove: (group: string, from: number, to: number) => void) {
  const ref = useRef<Drag | null>(null);

  const clear = () => {
    const d = ref.current;
    if (!d) return;
    ref.current = null;
    cancelAnimationFrame(d.raf);
    document.body.classList.remove('reordering');
    d.rows.forEach((el) => {
      el.classList.remove('reorder-item', 'reorder-slot');
      el.style.translate = '';
    });
    d.ghost.remove();
  };
  // a tela saiu com um arraste em andamento
  useEffect(() => clear, []);

  const place = (d: Drag) => {
    // quanto o ponteiro andou na página, contando a rolagem
    const delta = d.y + window.scrollY - d.startY;
    d.ghost.style.translate = `0 ${delta - (window.scrollY - d.startScroll)}px`;
    const over = dropIndex(d.boxes, d.from, delta);
    if (over === d.over) return;
    d.over = over;
    shifts(d.boxes, d.from, over).forEach((s, i) => { d.rows[i].style.translate = s ? `0 ${s}px` : ''; });
  };

  /* a cada quadro: rola a página perto das bordas e reposiciona */
  const frame = () => {
    const d = ref.current;
    if (!d || d.dropping) return;
    const up = EDGE - d.y, down = d.y - (window.innerHeight - EDGE);
    if (up > 0) window.scrollBy(0, -Math.min(18, up / 4));
    else if (down > 0) window.scrollBy(0, Math.min(18, down / 4));
    place(d);
    d.raf = requestAnimationFrame(frame);
  };

  const drop = (commit: boolean) => {
    const d = ref.current;
    if (!d || d.dropping) return;
    d.dropping = true;
    cancelAnimationFrame(d.raf);
    if (!commit) { d.over = d.from; d.rows.forEach((el) => { el.style.translate = ''; }); }
    // a cópia desliza até o lugar marcado e só então a ordem muda de verdade
    const slot = shifts(d.boxes, d.from, d.over)[d.from];
    d.ghost.classList.add('dropping');
    d.ghost.style.translate = `0 ${d.startScroll - window.scrollY + slot}px`;
    setTimeout(() => {
      if (ref.current !== d) return;
      clear();
      if (d.over !== d.from && d.rows[d.from].isConnected) flushSync(() => onMove(d.group, d.from, d.over));
    }, calm() ? 0 : DROP_MS);
  };

  const handle = (group: string, index: number, count: number) => ({
    type: 'button' as const,
    className: 'grip',
    'aria-label': 'Arrastar para mudar a posição',
    title: 'Arraste para mudar a posição',
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0 || !e.isPrimary || ref.current) return;
      const rows = rowsOf(group);
      const row = rows[index];
      if (!row || rows.length !== count) return;
      e.preventDefault();
      e.currentTarget.focus({ preventScroll: true });
      e.currentTarget.setPointerCapture(e.pointerId);
      const boxes = rows.map((el) => { const r = el.getBoundingClientRect(); return { top: r.top + window.scrollY, bottom: r.bottom + window.scrollY }; });
      const ghost = makeGhost(row);
      document.body.append(ghost);
      document.body.classList.add('reordering');
      rows.forEach((el) => el.classList.add('reorder-item'));
      row.classList.add('reorder-slot');
      ref.current = { group, from: index, over: index, rows, boxes, ghost, startY: e.clientY + window.scrollY, startScroll: window.scrollY, y: e.clientY, raf: 0, dropping: false };
      ref.current.raf = requestAnimationFrame(() => { ghost.classList.add('lifted'); frame(); });
    },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => { if (ref.current) ref.current.y = e.clientY; },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      const d = ref.current;
      if (!d || d.dropping) return;
      d.y = e.clientY;
      place(d);
      drop(true);
    },
    onPointerCancel: () => drop(false),
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      if (ref.current) { if (e.key === 'Escape') { e.preventDefault(); drop(false); } return; }
      const to = e.key === 'ArrowUp' ? index - 1 : e.key === 'ArrowDown' ? index + 1 : -1;
      if (to < 0 || to >= count) return;
      e.preventDefault();
      const before = new Map(rowsOf(group).map((el) => [el, el.getBoundingClientRect().top + window.scrollY]));
      flushSync(() => onMove(group, index, to));
      const rows = rowsOf(group);
      // mantém o foco na alça do item movido
      rows[to]?.querySelector<HTMLElement>('.grip')?.focus();
      if (calm()) return;
      rows.forEach((el) => {
        const dy = (before.get(el) ?? NaN) - el.getBoundingClientRect().top - window.scrollY;
        if (dy) el.animate([{ translate: `0 ${dy}px` }, { translate: '0 0' }], { duration: DROP_MS, easing: 'ease-out' });
      });
    },
  });

  /* props do item (linha ou card) que recebe o arraste */
  const item = (group: string, index: number) => ({ 'data-reorder-group': group, 'data-reorder-index': index });

  return { handle, item };
}

export function GripIcon() {
  return (
    <svg viewBox="0 0 12 18" width="12" height="18" aria-hidden="true" style={{ fill: 'currentColor', stroke: 'none' }}>
      {[3, 9, 15].map((y) => [3, 9].map((x) => <circle key={x + '-' + y} cx={x} cy={y} r="1.6" />))}
    </svg>
  );
}
