'use client';

/* Reordenar listas arrastando pela alça de 6 pontinhos. Usa eventos de ponteiro
   (funciona com mouse e no toque do celular) e só a alça inicia o arraste.
   Teclado: com a alça em foco, ↑ e ↓ movem o item.

   Uma instância atende várias listas (ex.: os tópicos de cada disciplina):
   cada lista tem um `group` e os índices são relativos a ela. */

import { useRef, useState } from 'react';

type Drag = { group: string; from: number; over: number };

export function useReorder(onMove: (group: string, from: number, to: number) => void) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const ref = useRef<Drag | null>(null);
  const set = (d: Drag | null) => { ref.current = d; setDrag(d); };

  const targetAt = (x: number, y: number, group: string) => {
    const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-reorder-index]');
    if (!el || el.dataset.reorderGroup !== group) return null;
    return Number(el.dataset.reorderIndex);
  };

  const handle = (group: string, index: number, count: number) => ({
    type: 'button' as const,
    className: 'grip',
    'aria-label': 'Arrastar para mudar a posição',
    title: 'Arraste para mudar a posição',
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      set({ group, from: index, over: index });
    },
    onPointerMove: (e: React.PointerEvent<HTMLButtonElement>) => {
      const d = ref.current;
      if (!d) return;
      // rola a página quando o ponteiro chega perto da borda
      if (e.clientY < 70) window.scrollBy(0, -14);
      else if (e.clientY > window.innerHeight - 70) window.scrollBy(0, 14);
      const over = targetAt(e.clientX, e.clientY, d.group);
      if (over !== null && over !== d.over) set({ ...d, over });
    },
    onPointerUp: () => {
      const d = ref.current;
      set(null);
      if (d && d.over !== d.from) onMove(d.group, d.from, d.over);
    },
    onPointerCancel: () => set(null),
    onKeyDown: (e: React.KeyboardEvent<HTMLButtonElement>) => {
      const to = e.key === 'ArrowUp' ? index - 1 : e.key === 'ArrowDown' ? index + 1 : -1;
      if (to < 0 || to >= count) return;
      e.preventDefault();
      onMove(group, index, to);
      // mantém o foco na alça do item movido
      const btn = e.currentTarget;
      requestAnimationFrame(() => {
        const row = btn.closest('[data-reorder-group]')?.parentElement?.querySelector<HTMLElement>(`[data-reorder-group="${group}"][data-reorder-index="${to}"] .grip`);
        row?.focus();
      });
    },
  });

  /* props do item (linha ou card) que recebe o arraste */
  const item = (group: string, index: number) => {
    let cls = '';
    if (drag && drag.group === group) {
      if (drag.from === index) cls = ' reorder-dragging';
      else if (drag.over === index) cls = drag.over > drag.from ? ' reorder-over after' : ' reorder-over before';
    }
    return { 'data-reorder-group': group, 'data-reorder-index': index, cls };
  };

  return { handle, item, dragging: !!drag };
}

export function GripIcon() {
  return (
    <svg viewBox="0 0 12 18" width="12" height="18" aria-hidden="true" style={{ fill: 'currentColor', stroke: 'none' }}>
      {[3, 9, 15].map((y) => [3, 9].map((x) => <circle key={x + '-' + y} cx={x} cy={y} r="1.6" />))}
    </svg>
  );
}
