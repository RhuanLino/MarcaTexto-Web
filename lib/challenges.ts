'use client';

/* Desafios entre contas (tela de Competição e painel). Ficam só na API: aqui
   guardamos a última lista carregada, com o ranking de cada desafio, que a API
   calcula a partir das sessões de estudo dos participantes. */

import { useEffect, useSyncExternalStore } from 'react';
import { api } from './api';
import { Store } from './store';
import { Sync } from './sync';
import type { Challenge, ChallengeMetric, RankingEntry } from './types';

export interface ChallengeView extends Challenge { ranking: RankingEntry[] | null }

const listeners = new Set<() => void>();
let list: ChallengeView[] | null = null;
let owner = '';
let error = '';
let loading = false;
let version = 0;

function emit() { version++; listeners.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); }

export const Challenges = {
  /* null enquanto não carregou */
  get list() { return owner === Store.user?.id ? list : null; },
  get error() { return error; },
  get loading() { return loading; },
  subscribe(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; },
  getVersion() { return version; },

  /* force: busca de novo mesmo já tendo a lista (o ranking muda a cada estudo) */
  async load(force = false) {
    const me = Store.user?.id;
    if (!me || loading || (!force && owner === me && list)) return;
    loading = true; emit();
    try {
      await Sync.idle(); // sessões recém-registradas entram no ranking
      const cs = await api.challenges();
      const rankings = await Promise.all(cs.map((c) => api.ranking(c.id).catch(() => null)));
      list = cs.map((c, i) => ({ ...c, ranking: rankings[i] }));
      owner = me;
      error = '';
    } catch (e) {
      error = (e as Error).message;
    }
    loading = false; emit();
  },
  async create(c: { title: string; metric: ChallengeMetric; goal: number; start: string; end: string; participantEmails: string[] }) {
    await api.createChallenge(c);
    await this.load(true);
  },
  async remove(id: string) {
    await api.deleteChallenge(id);
    list = (list || []).filter((c) => c.id !== id); emit();
  },
  async leave(id: string) {
    await api.leaveChallenge(id);
    list = (list || []).filter((c) => c.id !== id); emit();
  },
};

/* refresh: recarrega ao abrir a tela (padrão: só se ainda não carregou) */
export function useChallenges(refresh = false) {
  useSyncExternalStore(Challenges.subscribe, Challenges.getVersion, () => -1);
  useEffect(() => { Challenges.load(refresh); }, [refresh]);
  return Challenges;
}
