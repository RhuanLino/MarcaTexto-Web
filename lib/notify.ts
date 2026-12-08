/* Avisos: dentro do app sempre (toast + som); no sistema se houver permissão.
   Lembretes agendados (horários fixos, agendamentos, revisões do dia e meta diária)
   são conferidos a cada 20 s enquanto o app estiver aberto, numa aba ou instalado. */

import { Store } from './store';
import { toast } from './toast';
import * as U from './utils';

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

/* Pede permissão para notificações do sistema; devolve o estado final */
export async function requestNotify() {
  if (typeof Notification === 'undefined') {
    toast('Este navegador não suporta notificações do sistema. Os avisos vão aparecer dentro do app.', 'bad');
    return 'unsupported';
  }
  let p: NotificationPermission;
  try { p = await Notification.requestPermission(); } catch { p = Notification.permission; }
  if (p === 'granted') toast('Notificações ativadas.', 'ok');
  else toast('As notificações foram bloqueadas. Libere nas configurações do navegador para este site.', 'bad');
  return p;
}

export interface ShowOpts { tag?: string; beep?: 'tick' | 'break' | 'end'; sound?: boolean; system?: boolean; force?: boolean; silentLog?: boolean }

export function show(title: string, body = '', opts: ShowOpts = {}) {
  const s = Store.d ? Store.settings.notify : { sound: true, enabled: false };
  if (!opts.silentLog) Store.pushNotif(title, body);
  toast(title + (body ? ': ' + body : ''), 'mark');
  if (s.sound && opts.sound !== false) beep(opts.beep || 'tick');
  if (notifyPermission() === 'granted' && (opts.force || (s.enabled && document.visibilityState !== 'visible') || opts.system)) {
    systemNotification(title, { body, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png', tag: opts.tag });
  }
}

/* Pelo service worker quando houver (obrigatório no Android); senão direto */
async function systemNotification(title: string, o: NotificationOptions) {
  try {
    const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) { await reg.showNotification(title, o); return; }
  } catch { /* tenta direto abaixo */ }
  try { new Notification(title, o); } catch { /* sem notificação do sistema */ }
}

/* ---------- lembretes agendados ---------- */

/* lembretes já disparados hoje, por perfil (para não repetir) */
function firedStore(pid: string) {
  const key = 'mt_fired_' + pid;
  let obj: { date: string; keys: string[] };
  try { obj = JSON.parse(localStorage.getItem(key) || 'null') || { date: '', keys: [] }; } catch { obj = { date: '', keys: [] }; }
  if (obj.date !== U.today()) obj = { date: U.today(), keys: [] };
  return {
    has: (k: string) => obj.keys.includes(k),
    add: (k: string) => { obj.keys.push(k); try { localStorage.setItem(key, JSON.stringify(obj)); } catch { /* ok */ } },
  };
}

export function reminderTick() {
  const me = Store.me;
  if (!Store.loaded || !me || me.imported) return;
  const d = Store.d;
  const n = d.settings.notify;
  if (!n.enabled) return;
  const fired = firedStore(me.id);
  const today = U.today();
  const wd = U.weekday(today);
  const now = U.hmToMin(U.timeNow());
  const subName = (id?: string) => Store.subject(id)?.name || '';

  // horários fixos da semana: aviso antes e na hora de começar
  d.schedule.filter((b) => Number(b.weekday) === wd && b.notify !== false).forEach((b) => {
    const st = U.hmToMin(b.start);
    const label = b.label || subName(b.subjectId) || 'Estudo';
    const lead = Number(n.scheduleLead) || 0;
    if (lead > 0 && now >= st - lead && now < st && !fired.has('pre-' + b.id)) {
      fired.add('pre-' + b.id);
      show('Daqui a ' + (st - now) + ' min: ' + label, 'Horário de estudo das ' + b.start + ' às ' + b.end + '.', { tag: 'sched-' + b.id });
    }
    if (now >= st && now < st + 10 && !fired.has('start-' + b.id)) {
      fired.add('start-' + b.id);
      show('Hora de estudar: ' + label, 'Bloco das ' + b.start + ' às ' + b.end + '. Abra o cronômetro para registrar.', { tag: 'sched-' + b.id, beep: 'end' });
    }
  });

  // agendamentos de hoje no cronograma
  d.events.filter((e) => e.date === today && e.time && e.notify && !e.done).forEach((e) => {
    const st = U.hmToMin(e.time!);
    const lead = Number(n.eventLead) || 0;
    if (now >= st - lead && now < st + 10 && !fired.has('ev-' + e.id)) {
      fired.add('ev-' + e.id);
      const mins = st - now;
      show((mins > 0 ? 'Em ' + mins + ' min: ' : 'Agora: ') + e.title, (subName(e.subjectId) ? subName(e.subjectId) + '. ' : '') + 'Agendado para ' + e.time + '.', { tag: 'ev-' + e.id });
    }
  });

  // resumo do dia: revisões pendentes e contagem para a prova
  if (now >= U.hmToMin(n.reviewTime || '08:00') && !fired.has('reviews')) {
    fired.add('reviews');
    const plan = Store.plan();
    const pend = plan ? Store.pendingReviews() : [];
    let msg = '';
    if (pend.length) msg += U.plural(pend.length, 'revisão pendente', 'revisões pendentes') + ' para hoje. ';
    if (plan?.examDate) {
      const days = U.diffDays(today, plan.examDate);
      if (days >= 0 && days <= 30) msg += days === 0 ? 'A prova é hoje!' : 'Faltam ' + U.plural(days, 'dia', 'dias') + ' para a prova.';
    }
    if (msg) show('Bom dia de estudos', msg.trim(), { tag: 'reviews' });
  }

  // meta diária ainda aberta
  if (now >= U.hmToMin(n.goalTime || '21:00') && !fired.has('goal')) {
    fired.add('goal');
    const studied = U.sum(Store.sessions({ from: today, to: today }), (x) => x.minutes);
    const goal = d.settings.dailyGoalMin;
    if ((d.settings.weekStudyDays || []).includes(wd) && goal && studied < goal) {
      show('Meta do dia ainda aberta', 'Você estudou ' + U.fmtMin(studied) + ' de ' + U.fmtMin(goal) + '. Faltam ' + U.fmtMin(goal - studied) + '.', { tag: 'goal' });
    }
  }
}

/* Liga a conferência periódica; devolve a função que desliga */
export function startReminders() {
  const first = setTimeout(reminderTick, 1500);
  const every = setInterval(reminderTick, 20000);
  const onVisible = () => { if (document.visibilityState === 'visible') reminderTick(); };
  document.addEventListener('visibilitychange', onVisible);
  return () => { clearTimeout(first); clearInterval(every); document.removeEventListener('visibilitychange', onVisible); };
}

/* Service worker: modo offline e clique nas notificações. Só em produção,
   para não guardar em cache os arquivos do servidor de desenvolvimento. */
export function registerServiceWorker() {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => { /* sem offline */ });
}
