/* Janela flutuante (Document Picture-in-Picture): fica por cima dos outros programas.
   Só existe no Chrome e no Edge para computador, e só abre a partir de um clique. */

import { useSyncExternalStore } from 'react';
import { toast } from './toast';

interface DocumentPip { requestWindow(o?: { width?: number; height?: number }): Promise<Window> }
const api = () => (typeof window === 'undefined' ? undefined : (window as unknown as { documentPictureInPicture?: DocumentPip }).documentPictureInPicture);

let win: Window | null = null;
let opening = false;
let orphan: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

/* leva para a janela os mesmos estilos, fontes e tema do app */
function dress(w: Window) {
  document.querySelectorAll('link[rel="stylesheet"], style').forEach((el) => w.document.head.append(w.document.importNode(el, true)));
  const from = document.documentElement, to = w.document.documentElement;
  to.className = from.className;
  to.lang = from.lang;
  w.document.title = 'Cronômetro | Marca-Texto';
  w.document.body.className = 'pip-body';
}

export const Pip = {
  supported: () => !!api(),
  get window() { return win; },
  async open() {
    const pip = api();
    if (!pip || win || opening) return;
    opening = true;
    try {
      const w = await pip.requestWindow({ width: 320, height: 210 });
      dress(w);
      w.addEventListener('pagehide', () => { if (win === w) { win = null; emit(); } });
      win = w;
      emit();
    } catch {
      toast('O navegador não abriu a janela flutuante. Tente pelo botão na tela do cronômetro.', 'bad');
    } finally { opening = false; }
  },
  close() { win?.close(); },
  /* a tela que desenha a janela avisa que está viva; se sumir de vez (e não só
     remontar), a janela fecha para não ficar vazia */
  attach() {
    clearTimeout(orphan);
    return () => { orphan = setTimeout(() => Pip.close(), 100); };
  },
};

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };
export const usePipWindow = () => useSyncExternalStore(subscribe, () => win, () => null);
