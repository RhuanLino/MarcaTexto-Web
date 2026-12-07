/* Avisos: dentro do app sempre (toast + som); no sistema se houver permissão.
   Por enquanto só o necessário para o cronômetro; os lembretes agendados
   (js/notify.js: horários, revisões, meta diária) ainda não foram migrados. */

import { Store } from './store';
import { toast } from './toast';

let ac: AudioContext | null = null;

/* Som gerado com Web Audio, sem arquivos */
export function beep(kind: 'tick' | 'break' | 'end' = 'tick') {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    ac = ac || new Ctx();
    const notes = kind === 'break' ? [660, 880] : kind === 'end' ? [880, 660, 880] : [740];
    notes.forEach((f, i) => {
      const o = ac!.createOscillator(), g = ac!.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const t0 = ac!.currentTime + i * 0.22;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.3, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
      o.connect(g); g.connect(ac!.destination);
      o.start(t0); o.stop(t0 + 0.22);
    });
  } catch { /* sem áudio */ }
}

export const notifyPermission = () => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission);

export interface ShowOpts { tag?: string; beep?: 'tick' | 'break' | 'end'; sound?: boolean; system?: boolean; force?: boolean; silentLog?: boolean }

export function show(title: string, body = '', opts: ShowOpts = {}) {
  const s = Store.d ? Store.settings.notify : { sound: true, enabled: false };
  if (!opts.silentLog) Store.pushNotif(title, body);
  toast(title + (body ? ': ' + body : ''), 'mark');
  if (s.sound && opts.sound !== false) beep(opts.beep || 'tick');
  if (notifyPermission() === 'granted' && (opts.force || (s.enabled && document.visibilityState !== 'visible') || opts.system)) {
    try {
      new Notification(title, { body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: opts.tag });
    } catch { /* sem notificação do sistema (ex.: Android exige service worker) */ }
  }
}
