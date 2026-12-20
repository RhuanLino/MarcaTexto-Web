'use client';

/* Diálogos usados em várias telas: novo plano, registrar estudo, perfil, PIN e confirmação.
   Qualquer componente chama useDialogs().openSession(...) etc. */

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { COLORS, PROFILE_COLORS, REVIEW_TRIGGER_TYPES, STUDY_TYPES, Store } from '@/lib/store';
import { toast } from '@/lib/toast';
import * as U from '@/lib/utils';
import type { Plan, Profile, Session, Subject } from '@/lib/types';
import { Timer, type TimerMode } from '@/lib/timer';
import { Icon } from './Icon';
import { pendingSteps } from '@/lib/roteiro';
import { EmojiPick, Modal, Swatches, subjectName } from './ui';

export interface SessionOpts {
  session?: Session;
  subjectId?: string;
  topicId?: string;
  type?: string;
  minutes?: number;
  reviewId?: string;
  source?: string;
  title?: string;
  date?: string;
  startTime?: string;
  onSaved?: () => void;
  /* mostra o botão "Descartar tempo" (registro vindo do cronômetro) */
  discard?: () => void;
}

export interface StartPreset { subjectId?: string; topicId?: string; type?: string; minutes?: number; reviewId?: string; mode?: TimerMode }

interface Dialogs {
  /* novo plano (sem argumento) ou editar um existente */
  openPlan: (plan?: Plan | null) => void;
  openSession: (o?: SessionOpts) => void;
  /* escolher modo e começar o cronômetro */
  openStart: (preset?: StartPreset) => void;
  /* encerra o cronômetro e abre o registro já preenchido */
  finishTimer: () => void;
  openProfile: (p?: Profile | null, onDone?: (p: Profile) => void) => void;
  /* nova disciplina (sem argumento) ou editar uma existente */
  openSubject: (s?: Subject | null, onDone?: (s: Subject) => void) => void;
  askPin: (p: Profile) => Promise<boolean>;
  confirm: (message: string, o?: { title?: string; ok?: string; danger?: boolean }) => Promise<boolean>;
  /* troca o perfil em uso: pede o PIN e avisa se houver cronômetro em andamento */
  switchProfile: (id: string, skipPin?: boolean) => Promise<void>;
}

const Ctx = createContext<Dialogs | null>(null);
export const useDialogs = () => useContext(Ctx)!;

type Open =
  | { kind: 'plan'; plan: Plan | null }
  | { kind: 'session'; opts: SessionOpts }
  | { kind: 'start'; preset: StartPreset }
  | { kind: 'profile'; prof: Profile | null; onDone?: (p: Profile) => void }
  | { kind: 'subject'; sub: Subject | null; onDone?: (s: Subject) => void }
  | { kind: 'pin'; prof: Profile; resolve: (ok: boolean) => void }
  | { kind: 'confirm'; message: string; o: { title?: string; ok?: string; danger?: boolean }; resolve: (ok: boolean) => void };

export function DialogsProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState<Open | null>(null);
  const router = useRouter();
  const close = useCallback(() => setOpen(null), []);

  const api = useMemo<Dialogs>(() => {
    const askPin = (prof: Profile) => (prof.pin ? new Promise<boolean>((resolve) => setOpen({ kind: 'pin', prof, resolve })) : Promise.resolve(true));
    const confirm: Dialogs['confirm'] = (message, o = {}) => new Promise((resolve) => setOpen({ kind: 'confirm', message, o, resolve }));
    return {
    openPlan: (plan = null) => setOpen({ kind: 'plan', plan }),
    openSession: (opts = {}) => {
      if (!Store.plan()) { toast('Crie um plano de estudos antes de registrar.', 'bad'); router.push('/plano'); return; }
      setOpen({ kind: 'session', opts });
    },
    openStart: (preset = {}) => {
      if (Timer.active) { router.push('/cronometro'); toast('Já existe um cronômetro em andamento.', 'mark'); return; }
      if (!Store.plan()) { router.push('/plano'); return; }
      setOpen({ kind: 'start', preset });
    },
    finishTimer: () => {
      const st = Timer.state;
      if (!st) return;
      Timer.pause();
      setOpen({
        kind: 'session',
        opts: {
          minutes: Timer.studiedMinutes(), subjectId: st.subjectId, topicId: st.topicId, type: st.type, date: st.date,
          startTime: st.startClock, reviewId: st.reviewId, source: 'timer', title: 'Registrar estudo do cronômetro',
          onSaved: () => Timer.reset(), discard: () => Timer.reset(),
        },
      });
    },
    openSubject: (sub = null, onDone) => setOpen({ kind: 'subject', sub, onDone }),
    openProfile: (prof = null, onDone) => setOpen({ kind: 'profile', prof, onDone }),
    askPin,
    confirm,
    switchProfile: async (id, skipPin = false) => {
      const p = Store.profile(id);
      if (!p) return;
      if (!skipPin && !(await askPin(p))) return;
      if (Timer.active && Timer.state!.profileId !== id) {
        const ok = await confirm('Há um cronômetro em andamento no perfil atual. Trocar de perfil vai descartá-lo. Continuar?', { danger: true, ok: 'Trocar e descartar' });
        if (!ok) return;
        Timer.reset();
      }
      Store.setActive(id);
      toast('Agora estudando como ' + p.name + '.', 'ok');
    },
  };
  }, [router]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div id="modal-root">
        {open?.kind === 'plan' && <PlanModal plan={open.plan} onClose={close} />}
        {open?.kind === 'session' && <SessionModal opts={open.opts} onClose={close} />}
        {open?.kind === 'subject' && <SubjectModal sub={open.sub} onDone={open.onDone} onClose={close} />}
        {open?.kind === 'start' && <StartModal preset={open.preset} onClose={close} />}
        {open?.kind === 'profile' && <ProfileModal prof={open.prof} onDone={open.onDone} onClose={close} />}
        {open?.kind === 'pin' && <PinModal prof={open.prof} resolve={open.resolve} onClose={close} />}
        {open?.kind === 'confirm' && (
          <Modal
            top
            title={open.o.title || 'Confirmar'}
            onClose={() => { open.resolve(false); close(); }}
            actions={[
              { label: 'Cancelar', onClick: () => { open.resolve(false); } },
              { label: open.o.ok || 'Confirmar', cls: open.o.danger ? 'danger' : 'primary', onClick: () => { open.resolve(true); } },
            ]}
          >
            <p>{open.message}</p>
          </Modal>
        )}
      </div>
    </Ctx.Provider>
  );
}

/* ---------- novo plano ---------- */
function PlanModal({ plan, onClose }: { plan: Plan | null; onClose: () => void }) {
  const router = useRouter();
  const [f, setF] = useState({ name: plan?.name || '', banca: plan?.banca || '', cargo: plan?.cargo || '', examDate: plan?.examDate || '', example: false });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  return (
    <Modal
      title={plan ? 'Editar plano' : 'Novo plano de estudos'}
      onClose={onClose}
      actions={[
        { label: 'Cancelar' },
        {
          label: plan ? 'Salvar' : 'Criar plano', cls: 'primary', onClick: () => {
            if (!f.name.trim()) { toast('Dê um nome ao plano.', 'bad'); return false; }
            if (plan) {
              Store.updatePlan(plan.id, { name: f.name.trim(), cargo: f.cargo, banca: f.banca, examDate: f.examDate });
              toast('Plano atualizado.', 'ok');
              return;
            }
            const np = Store.addPlan(f);
            if (f.example) Store.loadExample(np.id);
            toast('Plano criado.', 'ok');
            if (!f.example) router.push('/edital');
          },
        },
      ]}
    >
      <div className="form-grid">
        <label className="field full"><span>Nome do plano</span><input className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} placeholder="Ex.: Polícia Federal, Agente Administrativo" /></label>
        <label className="field"><span>Cargo</span><input className="input" value={f.cargo} onChange={(e) => set({ cargo: e.target.value })} placeholder="Ex.: Agente" /></label>
        <label className="field"><span>Banca</span><input className="input" value={f.banca} onChange={(e) => set({ banca: e.target.value })} placeholder="Ex.: CEBRASPE, FGV, FCC" /></label>
        <label className="field"><span>Data da prova</span>
          <input className="input" type="date" value={f.examDate} onChange={(e) => set({ examDate: e.target.value })} />
          <small>Deixe em branco se o edital ainda não saiu.</small>
        </label>
        {!plan && (
          <label className="check full"><input type="checkbox" checked={f.example} onChange={(e) => set({ example: e.target.checked })} /> Começar com um edital de exemplo (5 disciplinas de nível superior) para ver o app funcionando</label>
        )}
      </div>
    </Modal>
  );
}

/* ---------- registrar ou editar sessão de estudo ---------- */
function SessionModal({ opts, onClose }: { opts: SessionOpts; onClose: () => void }) {
  const editing = opts.session || null;
  const s = Store.settings;
  const init = editing || { date: opts.date || U.today(), startTime: opts.startTime || '', minutes: opts.minutes ?? 60, subjectId: opts.subjectId || '', topicId: opts.topicId || '', type: opts.type || 'teoria', right: 0, wrong: 0, pageFrom: '', pageTo: '', notes: '' };
  const [f, setF] = useState({
    date: init.date, startTime: init.startTime, subjectId: init.subjectId, topicId: init.topicId, type: init.type as string,
    h: Math.floor(init.minutes / 60), m: init.minutes % 60,
    right: init.right ? String(init.right) : '', wrong: init.wrong ? String(init.wrong) : '',
    pageFrom: init.pageFrom, pageTo: init.pageTo, notes: init.notes,
    markTopic: true, createReviews: s.autoReviews,
  });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const subs = Store.subjects();
  const sub = Store.subject(f.subjectId);

  const save = () => {
    const minutes = (Number(f.h) || 0) * 60 + (Number(f.m) || 0);
    if (!f.subjectId) { toast('Escolha a disciplina.', 'bad'); return false; }
    if (minutes <= 0 && !(Number(f.right) + Number(f.wrong))) { toast('Informe o tempo estudado ou as questões feitas.', 'bad'); return false; }
    if (f.pageFrom !== '' && f.pageTo !== '' && Number(f.pageTo) < Number(f.pageFrom)) { toast('A página final não pode ser menor que a inicial.', 'bad'); return false; }
    const data = {
      date: f.date || U.today(), startTime: f.startTime, subjectId: f.subjectId, topicId: f.topicId, type: f.type as Session['type'], minutes,
      right: Number(f.right) || 0, wrong: Number(f.wrong) || 0, pageFrom: f.pageFrom, pageTo: f.pageTo, notes: f.notes.trim(),
    };
    if (editing) { Store.updateSession(editing.id, data); toast('Sessão atualizada.', 'ok'); }
    else {
      Store.addSession({ ...data, markTopic: f.markTopic, createReviews: f.createReviews, reviewId: opts.reviewId || '', source: opts.source || 'manual' });
      toast('Estudo registrado: ' + U.fmtMin(minutes) + ' de ' + subjectName(data.subjectId) + '.', 'ok');
    }
    opts.onSaved?.();
  };

  return (
    <Modal
      title={opts.title || (editing ? 'Editar sessão de estudo' : 'Registrar estudo')}
      size="wide"
      sticky={opts.source === 'timer'}
      onClose={onClose}
      actions={[
        ...(opts.discard ? [{
          label: confirmDiscard ? 'Confirmar descarte' : 'Descartar tempo', cls: 'danger', left: true,
          onClick: () => { if (!confirmDiscard) { setConfirmDiscard(true); return false; } opts.discard!(); },
        }] : []),
        { label: 'Cancelar' },
        { label: editing ? 'Salvar alterações' : 'Registrar estudo', cls: 'primary', onClick: save },
      ]}
    >
      <form className="form-grid" autoComplete="off" onSubmit={(e) => e.preventDefault()}>
        <label className="field"><span>Data</span><input className="input" type="date" value={f.date} max={U.addDays(U.today(), 1)} onChange={(e) => set({ date: e.target.value })} required /></label>
        <label className="field"><span>Hora de início</span><input className="input" type="time" value={f.startTime} onChange={(e) => set({ startTime: e.target.value })} /></label>
        <label className="field"><span>Disciplina</span>
          <select className="input" value={f.subjectId} onChange={(e) => set({ subjectId: e.target.value, topicId: '' })} required>
            <option value="">Escolha a disciplina</option>
            {subs.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </label>
        <label className="field"><span>Tópico do edital</span>
          <select className="input" value={f.topicId} onChange={(e) => set({ topicId: e.target.value })}>
            {!sub ? <option value="">Escolha a disciplina primeiro</option> : <>
              <option value="">Disciplina em geral (sem tópico)</option>
              {sub.topics.map((t) => (
                <option key={t.id} value={t.id}>{'  '.repeat(Math.max(0, t.level - 1)) + (t.num ? t.num + ' ' : '') + t.name + (t.teoria ? ' ✓' : '')}</option>
              ))}
            </>}
          </select>
        </label>
        <label className="field"><span>Tipo de estudo</span>
          <select className="input" value={f.type} onChange={(e) => set({ type: e.target.value })}>
            {STUDY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </label>
        <div className="field"><span>Tempo estudado</span>
          <div className="row" style={{ flexWrap: 'nowrap' }}>
            <input className="input num" type="number" min={0} max={23} value={f.h} aria-label="Horas" style={{ width: 80 }} onChange={(e) => set({ h: Number(e.target.value) })} /><span className="muted">h</span>
            <input className="input num" type="number" min={0} max={59} value={f.m} aria-label="Minutos" style={{ width: 80 }} onChange={(e) => set({ m: Number(e.target.value) })} /><span className="muted">min</span>
          </div>
        </div>
        <label className="field"><span>Questões certas</span><input className="input num" type="number" min={0} value={f.right} placeholder="0" onChange={(e) => set({ right: e.target.value })} /></label>
        <label className="field"><span>Questões erradas</span><input className="input num" type="number" min={0} value={f.wrong} placeholder="0" onChange={(e) => set({ wrong: e.target.value })} /></label>
        <label className="field"><span>Página inicial</span><input className="input num" type="number" min={0} value={f.pageFrom} onChange={(e) => set({ pageFrom: e.target.value })} /></label>
        <label className="field"><span>Página final</span><input className="input num" type="number" min={0} value={f.pageTo} onChange={(e) => set({ pageTo: e.target.value })} /></label>
        <label className="field full"><span>Anotações</span><textarea className="input" rows={2} value={f.notes} placeholder="O que ficou de dúvida, material usado, etc." onChange={(e) => set({ notes: e.target.value })} /></label>
        {!editing && (
          <div className="full stack" style={{ gap: 8 }}>
            {f.topicId && <label className="check"><input type="checkbox" checked={f.markTopic} onChange={(e) => set({ markTopic: e.target.checked })} /> Marcar o tópico no edital conforme o tipo de estudo</label>}
            {pendingSteps(sub?.topics.find((t) => t.id === f.topicId)).length > 0 && <span className="muted small">Este tópico tem roteiro: a teoria só é marcada quando todas as partes forem concluídas.</span>}
            {REVIEW_TRIGGER_TYPES.includes(f.type) && !opts.reviewId && (
              <label className="check"><input type="checkbox" checked={f.createReviews} onChange={(e) => set({ createReviews: e.target.checked })} /> Agendar revisões em {s.reviewIntervals.join(', ')} dias</label>
            )}
          </div>
        )}
      </form>
    </Modal>
  );
}

/* ---------- criar ou editar perfil ---------- */
function ProfileModal({ prof, onDone, onClose }: { prof: Profile | null; onDone?: (p: Profile) => void; onClose: () => void }) {
  const [f, setF] = useState({
    name: prof?.name || '', emoji: prof?.emoji ?? '📚',
    color: prof?.color || PROFILE_COLORS[Store.root.profiles.length % PROFILE_COLORS.length], pin: prof?.pin || '',
  });
  return (
    <Modal
      title={prof ? 'Editar perfil' : 'Novo perfil'}
      onClose={onClose}
      actions={[{ label: 'Cancelar' }, {
        label: prof ? 'Salvar perfil' : 'Criar perfil', cls: 'primary', onClick: () => {
          if (!f.name.trim()) { toast('Informe um nome.', 'bad'); return false; }
          if (f.pin && !/^\d{4}$/.test(f.pin)) { toast('O PIN precisa ter 4 números.', 'bad'); return false; }
          let res: Profile;
          if (prof) { Store.updateProfile(prof.id, { name: f.name.trim(), emoji: f.emoji, color: f.color, pin: f.pin }); res = prof; }
          else res = Store.createProfile(f);
          onDone?.(res);
        },
      }]}
    >
      <div className="stack">
        <label className="field"><span>Nome</span><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <div className="field"><span>Ícone</span><EmojiPick value={f.emoji} onChange={(emoji) => setF({ ...f, emoji })} /></div>
        <div className="field"><span>Cor</span><Swatches value={f.color} colors={PROFILE_COLORS} onChange={(color) => setF({ ...f, color })} /></div>
        <label className="field"><span>PIN de 4 dígitos (opcional)</span>
          <input className="input num" inputMode="numeric" maxLength={4} value={f.pin} placeholder="Para outra pessoa não entrar no seu perfil por engano" onChange={(e) => setF({ ...f, pin: e.target.value })} />
          <small>Não é uma senha forte: os dados ficam neste navegador.</small>
        </label>
      </div>
    </Modal>
  );
}

/* ---------- PIN ---------- */
function PinModal({ prof, resolve, onClose }: { prof: Profile; resolve: (ok: boolean) => void; onClose: () => void }) {
  const [pin, setPin] = useState('');
  const submit = () => {
    if (pin === prof.pin) { resolve(true); onClose(); return true; }
    toast('PIN incorreto.', 'bad'); return false;
  };
  return (
    <Modal
      top
      title={'PIN de ' + prof.name}
      onClose={() => { resolve(false); onClose(); }}
      actions={[{ label: 'Cancelar', onClick: () => { resolve(false); } }, { label: 'Entrar', cls: 'primary', onClick: submit }]}
    >
      <label className="field"><span>Digite o PIN</span>
        <input className="input num" inputMode="numeric" maxLength={4} type="password" autoComplete="off" value={pin}
          onChange={(e) => setPin(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
      </label>
    </Modal>
  );
}

/* ---------- selects de disciplina, tópico e tipo (usados também no cronômetro) ---------- */
export function SubjectSelect({ value, onChange, emptyLabel = 'Sem disciplina', required }: { value: string; onChange: (id: string) => void; emptyLabel?: string; required?: boolean }) {
  return (
    <select className="input" value={value} required={required} onChange={(e) => onChange(e.target.value)}>
      <option value="">{emptyLabel}</option>
      {Store.subjects().map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
    </select>
  );
}

export function TopicSelect({ subjectId, value, onChange }: { subjectId: string; value: string; onChange: (id: string) => void }) {
  const sub = Store.subject(subjectId);
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {!sub ? <option value="">Escolha a disciplina primeiro</option> : <>
        <option value="">Disciplina em geral (sem tópico)</option>
        {sub.topics.map((t) => (
          <option key={t.id} value={t.id}>{'\u00a0\u00a0'.repeat(Math.max(0, t.level - 1)) + (t.num ? t.num + ' ' : '') + t.name + (t.teoria ? ' ✓' : '')}</option>
        ))}
      </>}
    </select>
  );
}

export function TypeSelect({ value, onChange }: { value: string; onChange: (t: string) => void }) {
  return (
    <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
      {STUDY_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
    </select>
  );
}

/* ---------- escolher modo antes de iniciar o cronômetro ---------- */
function StartModal({ preset, onClose }: { preset: StartPreset; onClose: () => void }) {
  const router = useRouter();
  const c = Store.settings.pomodoro;
  const [f, setF] = useState({
    subjectId: preset.subjectId || '', topicId: preset.topicId || '', type: preset.type || 'teoria',
    mode: (preset.mode || 'pomodoro') as TimerMode, minutes: preset.minutes || 50,
  });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  return (
    <Modal
      title="Começar a estudar"
      onClose={onClose}
      actions={[{ label: 'Cancelar' }, {
        label: <><Icon name="play" />Começar</>, cls: 'mark', onClick: () => {
          Timer.start({ ...f, reviewId: preset.reviewId });
          router.push('/cronometro');
        },
      }]}
    >
      <div className="form-grid">
        <label className="field"><span>Disciplina</span><SubjectSelect value={f.subjectId} onChange={(subjectId) => set({ subjectId, topicId: '' })} /></label>
        <label className="field"><span>Tópico</span><TopicSelect subjectId={f.subjectId} value={f.topicId} onChange={(topicId) => set({ topicId })} /></label>
        <label className="field"><span>Tipo de estudo</span><TypeSelect value={f.type} onChange={(type) => set({ type })} /></label>
        <label className="field"><span>Modo</span>
          <select className="input" value={f.mode} onChange={(e) => set({ mode: e.target.value as TimerMode })}>
            <option value="pomodoro">Pomodoro ({c.focus}/{c.short} min)</option>
            <option value="stopwatch">Cronômetro livre</option>
            <option value="countdown">Temporizador</option>
          </select>
        </label>
        {f.mode === 'countdown' && (
          <label className="field"><span>Duração do temporizador (min)</span>
            <input className="input num" type="number" min={1} value={f.minutes} onChange={(e) => set({ minutes: Number(e.target.value) })} />
          </label>
        )}
      </div>
    </Modal>
  );
}

/* ---------- disciplina ---------- */
function SubjectModal({ sub, onDone, onClose }: { sub: Subject | null; onDone?: (s: Subject) => void; onClose: () => void }) {
  const [f, setF] = useState({
    name: sub?.name || '', weight: String(Math.min(3, Math.max(1, Math.round(sub?.weight ?? 2)))), difficulty: String(sub?.difficulty ?? 2),
    color: sub?.color || COLORS[Store.subjects().length % COLORS.length], topics: '',
  });
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  return (
    <Modal
      title={sub ? 'Editar disciplina' : 'Nova disciplina'}
      onClose={onClose}
      actions={[{ label: 'Cancelar' }, {
        label: sub ? 'Salvar' : 'Adicionar disciplina', cls: 'primary', onClick: () => {
          if (!f.name.trim()) { toast('Informe o nome da disciplina.', 'bad'); return false; }
          let res: Subject;
          if (sub) { Store.updateSubject(sub.id, { name: f.name.trim(), weight: Number(f.weight) || 1, difficulty: Number(f.difficulty) || 2, color: f.color }); res = sub; }
          else {
            res = Store.addSubject(Store.d.activePlanId!, { name: f.name, weight: Number(f.weight), difficulty: Number(f.difficulty), color: f.color }, true);
            if (f.topics.trim()) res.topics = Store.parseTopics(f.topics);
            Store.commit();
          }
          toast(sub ? 'Disciplina atualizada.' : 'Disciplina adicionada.', 'ok');
          onDone?.(res);
        },
      }]}
    >
      <div className="form-grid">
        <label className="field full"><span>Nome</span><input className="input" required value={f.name} placeholder="Ex.: Direito Constitucional" onChange={(e) => set({ name: e.target.value })} /></label>
        <label className="field"><span>Peso na prova</span>
          <select className="input" value={f.weight} onChange={(e) => set({ weight: e.target.value })}>
            <option value="1">1 · Baixo</option><option value="2">2 · Médio</option><option value="3">3 · Alto (muitas questões)</option>
          </select>
        </label>
        <label className="field"><span>Sua dificuldade</span>
          <select className="input" value={f.difficulty} onChange={(e) => set({ difficulty: e.target.value })}>
            <option value="1">1 · Domino</option><option value="2">2 · Médio</option><option value="3">3 · Estou cru</option>
          </select>
          <small>Peso × dificuldade = blocos no ciclo.</small>
        </label>
        <div className="field"><span>Cor</span><Swatches value={f.color} colors={COLORS} onChange={(color) => set({ color })} /></div>
        {!sub && (
          <label className="field full"><span>Tópicos do edital (opcional, um por linha)</span>
            <textarea className="input" rows={6} value={f.topics} placeholder={'1 Princípios fundamentais\n2 Direitos e garantias fundamentais\n2.1 Direitos individuais'} onChange={(e) => set({ topics: e.target.value })} />
          </label>
        )}
      </div>
    </Modal>
  );
}
