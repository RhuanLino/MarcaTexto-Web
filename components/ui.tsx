'use client';

import { useEffect, useRef, useState } from 'react';
import { onToast, type ToastItem } from '@/lib/toast';
import { diffDays, initials, today } from '@/lib/utils';
import { EMOJIS, Store } from '@/lib/store';
import type { Profile, Review, Subject } from '@/lib/types';
import { Icon } from './Icon';

/* ---------- pequenos componentes ---------- */
export function Avatar({ p, size = '' }: { p: Pick<Profile, 'color' | 'emoji' | 'name'> | null; size?: '' | 'sm' | 'lg' }) {
  if (!p) return null;
  return <span className={'avatar ' + size} style={{ background: p.color }}>{p.emoji || initials(p.name)}</span>;
}

export function SubjectDot({ s }: { s: Subject | null | undefined }) {
  return s ? <i className="dot" style={{ background: s.color }} /> : null;
}

export const subjectName = (id?: string, fallback = 'Sem disciplina') => Store.subject(id)?.name || fallback;
export const topicName = (sid: string, tid: string) => {
  const t = tid ? Store.topic(sid, tid) : null;
  return t ? (t.num ? t.num + ' ' : '') + t.name : '';
};

/* aviso depois de concluir uma revisão do ciclo */
export function nextReviewMsg(next: Review | null | undefined) {
  if (!next) return 'Revisão concluída.';
  const days = diffDays(today(), next.dueDate);
  return 'Revisão concluída. Próxima ' + (days <= 1 ? 'amanhã' : 'em ' + days + ' dias') + ', conforme seus acertos.';
}

/* linha com as partes do roteiro cobertas por uma revisão */
export function ReviewParts({ parts }: { parts?: string[] }) {
  return parts?.length ? <div className="meta">Revisar: {parts.join(' · ')}</div> : null;
}

export function Swatches({ value, colors, onChange }: { value: string; colors: string[]; onChange: (c: string) => void }) {
  return (
    <div className="swatches">
      {colors.map((c) => (
        <button key={c} type="button" className={c === value ? 'on' : ''} style={{ background: c }} aria-label={'Cor ' + c} onClick={() => onChange(c)} />
      ))}
    </div>
  );
}

export function EmojiPick({ value, onChange }: { value: string; onChange: (e: string) => void }) {
  return (
    <div className="emoji-pick">
      {EMOJIS.map((e) => (
        <button key={e} type="button" className={e === value ? 'on' : ''} onClick={() => onChange(e)}>{e}</button>
      ))}
    </div>
  );
}

/* ---------- toast ---------- */
export function Toaster() {
  const [items, setItems] = useState<(ToastItem & { fading?: boolean })[]>([]);
  useEffect(() => onToast((t) => {
    setItems((l) => [...l, t]);
    setTimeout(() => setItems((l) => l.map((x) => (x.id === t.id ? { ...x, fading: true } : x))), 3400);
    setTimeout(() => setItems((l) => l.filter((x) => x.id !== t.id)), 3800);
  }), []);
  return (
    <div id="toast-root" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={'toast ' + t.kind} style={t.fading ? { opacity: 0, transition: 'opacity .3s' } : undefined}>
          <span>{t.msg}</span>
        </div>
      ))}
    </div>
  );
}

/* ---------- modal ---------- */
export interface ModalAction {
  label: React.ReactNode;
  cls?: string;
  left?: boolean;
  /* devolver false mantém o modal aberto */
  onClick?: () => boolean | void | Promise<boolean | void>;
  type?: 'button' | 'submit';
  form?: string;
}

/* top: fica por cima de outro modal aberto (confirmação, PIN) */
export function Modal({ title, size = '', children, actions = [], onClose, sticky, top }: {
  title: React.ReactNode; size?: '' | 'wide' | 'xl'; children: React.ReactNode; actions?: ModalAction[]; onClose: () => void; sticky?: boolean; top?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (!top && document.querySelector('.modal-backdrop.top')) return; // o Esc fecha só o modal de cima
      onClose();
    };
    document.addEventListener('keydown', onKey);
    const first = ref.current?.querySelector<HTMLElement>('input:not([type=hidden]), select, textarea');
    const t = setTimeout(() => first?.focus(), 30);
    return () => { document.removeEventListener('keydown', onKey); clearTimeout(t); };
  }, [onClose, top]);

  return (
    <div className={'modal-backdrop' + (top ? ' top' : '')} onMouseDown={(e) => { if (e.target === e.currentTarget && !sticky) onClose(); }}>
      <div ref={ref} className={'modal ' + size} role="dialog" aria-modal="true" aria-labelledby="mt-modal-title">
        <div className="modal-head">
          <h2 id="mt-modal-title">{title}</h2>
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Fechar"><Icon name="close" /></button>
        </div>
        <div className="modal-body">{children}</div>
        {actions.length > 0 && (
          <div className="modal-foot">
            {actions.map((a, i) => (
              <button
                key={i}
                type={a.type || 'button'}
                form={a.form}
                className={'btn ' + (a.cls || '') + (a.left ? ' left' : '')}
                onClick={a.type === 'submit' ? undefined : async () => {
                  if (a.onClick) { const r = await a.onClick(); if (r === false) return; }
                  onClose();
                }}
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- popover ancorado ---------- */
export function Popover({ anchor, onClose, children, placement = 'below' }: {
  anchor: HTMLElement; onClose: () => void; children: React.ReactNode; placement?: 'below' | 'above';
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    const p = ref.current!;
    const r = anchor.getBoundingClientRect();
    const w = p.offsetWidth, h = p.offsetHeight;
    if (placement === 'above') setPos({ left: Math.max(10, r.left), top: Math.max(10, r.top - h - 8) });
    else setPos({ left: Math.min(window.innerWidth - w - 10, Math.max(10, r.right - w)), top: Math.min(window.innerHeight - h - 10, r.bottom + 8) });
    const away = (e: MouseEvent) => { if (!p.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose(); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [anchor, onClose, placement]);

  return (
    <div ref={ref} className="popover" style={pos ? { left: pos.left, top: pos.top } : { visibility: 'hidden' }}>
      {children}
    </div>
  );
}
