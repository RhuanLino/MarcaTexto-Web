import { describe, expect, it } from 'vitest';
import { rankPriority } from './prioridade';

describe('rankPriority', () => {
  it('põe primeiro quem exige menos tópicos por item', () => {
    const { ranked } = rankPriority([
      { id: 'const', items: 10, topics: 40 },
      { id: 'port', items: 20, topics: 10 },
      { id: 'info', items: 10, topics: 15 },
    ]);
    expect(ranked.map((r) => r.id)).toEqual(['port', 'info', 'const']);
    expect(ranked.map((r) => r.faixa)).toEqual(['alta', 'media', 'baixa']);
    expect(ranked[0].topicsPerItem).toBe(0.5);
  });

  it('no empate, prefere a que vale mais itens', () => {
    const { ranked } = rankPriority([{ id: 'a', items: 5, topics: 10 }, { id: 'b', items: 10, topics: 20 }]);
    expect(ranked.map((r) => r.id)).toEqual(['b', 'a']);
  });

  it('separa disciplinas sem itens ou sem tópicos', () => {
    const { ranked, missing } = rankPriority([{ id: 'a', topics: 5 }, { id: 'b', items: 5, topics: 0 }]);
    expect(ranked).toEqual([]);
    expect(missing).toEqual(['a', 'b']);
  });
});
