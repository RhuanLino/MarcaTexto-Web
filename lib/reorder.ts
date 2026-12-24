/* Contas do arrastar para reordenar, com itens de alturas diferentes */

export interface Box { top: number; bottom: number }

/* índice em que o item `from` cairia depois de andar `delta` px: ele troca de lugar
   com um vizinho quando a sua borda passa do meio dele */
export function dropIndex(boxes: Box[], from: number, delta: number) {
  const top = boxes[from].top + delta, bottom = boxes[from].bottom + delta;
  const mid = (b: Box) => (b.top + b.bottom) / 2;
  let over = from;
  while (over < boxes.length - 1 && bottom > mid(boxes[over + 1])) over++;
  if (over === from) while (over > 0 && top < mid(boxes[over - 1])) over--;
  return over;
}

/* quanto cada item desliza (px) para mostrar `from` na posição `over` */
export function shifts(boxes: Box[], from: number, over: number) {
  const gap = boxes.length > 1 ? boxes[1].top - boxes[0].bottom : 0;
  const size = boxes[from].bottom - boxes[from].top + gap;
  return boxes.map((_, i) => {
    if (i === from) return over > from ? boxes[over].bottom - boxes[from].bottom : boxes[over].top - boxes[from].top;
    if (i > from && i <= over) return -size;
    if (i < from && i >= over) return size;
    return 0;
  });
}
