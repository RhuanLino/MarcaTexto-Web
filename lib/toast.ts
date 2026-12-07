/* Avisos rápidos (toast). Qualquer módulo chama toast(); o <Toaster> mostra. */

export type ToastKind = '' | 'ok' | 'bad' | 'mark';
export interface ToastItem { id: number; msg: string; kind: ToastKind }

type Listener = (t: ToastItem) => void;
const listeners = new Set<Listener>();
let seq = 0;

export function toast(msg: string, kind: ToastKind = '') {
  const t = { id: ++seq, msg, kind };
  listeners.forEach((fn) => fn(t));
}

export function onToast(fn: Listener) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
