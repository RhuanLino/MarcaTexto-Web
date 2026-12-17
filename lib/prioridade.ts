/* Pré-edital: custo-benefício das disciplinas. Regras puras, como em cycle.ts.
   Quanto menos tópicos for preciso estudar para cada item (questão) da prova,
   mais cedo a disciplina deve ser estudada. */

export type Faixa = 'alta' | 'media' | 'baixa';

export interface PrioridadeEntrada { id: string; items?: number; topics: number }

export interface Prioridade {
  id: string;
  items: number;
  topics: number;
  topicsPerItem: number;
  faixa: Faixa;
}

/* A faixa compara os itens por tópico da disciplina com a média do plano. */
const ALTA = 1.25;
const BAIXA = 0.75;

export function rankPriority(list: PrioridadeEntrada[]): { ranked: Prioridade[]; missing: string[] } {
  const ok = list.filter((x) => (x.items || 0) > 0 && x.topics > 0);
  const missing = list.filter((x) => !ok.includes(x)).map((x) => x.id);
  const totalItems = ok.reduce((s, x) => s + x.items!, 0);
  const totalTopics = ok.reduce((s, x) => s + x.topics, 0);
  const average = totalTopics ? totalItems / totalTopics : 0;
  const ranked = ok
    .map((x) => {
      const relative = x.items! / x.topics / average;
      const faixa: Faixa = relative >= ALTA ? 'alta' : relative <= BAIXA ? 'baixa' : 'media';
      return { id: x.id, items: x.items!, topics: x.topics, topicsPerItem: x.topics / x.items!, faixa };
    })
    // empate no custo: vem primeiro a que vale mais itens
    .sort((a, b) => a.topicsPerItem - b.topicsPerItem || b.items - a.items);
  return { ranked, missing };
}
