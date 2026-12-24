'use client';

/* Abas da tela Revisões. São separadas de propósito: estudar os cartões não conclui
   a revisão do tópico, nem o contrário. */

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cardsToday, useDecks } from '@/lib/flashcards';
import { Store } from '@/lib/store';
import { useStore } from '@/lib/useStore';

export function ReviewTabs() {
  useStore();
  const decks = useDecks();
  const path = usePathname();
  if (!Store.loaded || !Store.me) return null;
  const tab = (href: string, label: string, n: number) => (
    <Link href={href} className={path === href ? 'on' : ''} aria-current={path === href ? 'page' : undefined}>
      {label}{n > 0 && <span className="num" aria-label={n + ' para hoje'}>{n}</span>}
    </Link>
  );
  return (
    <nav className="rev-tabs" aria-label="Tipo de revisão">
      {tab('/revisoes', 'Tópicos', Store.plan() ? Store.pendingReviews().length : 0)}
      {tab('/revisoes/flashcards', 'Flashcards', cardsToday(decks.list || []))}
    </nav>
  );
}
