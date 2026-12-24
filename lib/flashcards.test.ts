import { describe, expect, it } from 'vitest';
import { cardsToday, deckForSubject, deckRows, deckSubtree, type Deck } from './flashcards';

const deck = (id: string, name: string, parentId: string | null = null) => ({ id, name, parentId }) as Deck;
const decks = [deck('c', 'Crase', 'p'), deck('p', 'Português'), deck('d', 'Direito'), deck('x', 'Exceções', 'c'), deck('o', 'Órfão', 'sumiu')];

describe('árvore de baralhos', () => {
  it('ordena por nome, com os sub-baralhos logo abaixo do pai', () => {
    expect(deckRows(decks).map((r) => [r.path, r.depth])).toEqual([
      ['Direito', 0], ['Órfão', 0], ['Português', 0], ['Português › Crase', 1], ['Português › Crase › Exceções', 2],
    ]);
  });
  it('esconde o que está dentro de um baralho recolhido', () => {
    expect(deckRows(decks, new Set(['p'])).map((r) => r.deck.id)).toEqual(['d', 'o', 'p']);
  });
  it('junta todos os níveis de dentro', () => {
    expect([...deckSubtree(decks, 'p')].sort()).toEqual(['c', 'p', 'x']);
  });
});

describe('cartões de hoje', () => {
  const counts = (newCards: number, learning: number, review: number) => ({ newCards, learning, review });
  it('soma só os baralhos principais, que já incluem os de dentro', () => {
    const list = [{ ...deck('p', 'Português'), counts: counts(3, 1, 4) }, { ...deck('c', 'Crase', 'p'), counts: counts(3, 0, 2) }, { ...deck('o', 'Órfão', 'sumiu'), counts: counts(0, 0, 10) }];
    expect(cardsToday(list)).toBe(18);
    expect(cardsToday([])).toBe(0);
  });
});

describe('baralho da disciplina', () => {
  const list = [
    { ...deck('a', 'Anotações'), subjectId: null }, { ...deck('s', 'Atos', 'a'), subjectId: 'dir' },
    { ...deck('z', 'Direito'), subjectId: 'dir' },
  ];
  it('prefere o mais alto na árvore', () => expect(deckForSubject(list, 'dir')?.id).toBe('z'));
  it('não inventa: disciplina sem baralho fica sem', () => expect(deckForSubject(list, 'port')).toBeNull());
  it('sem disciplina, usa o primeiro', () => expect(deckForSubject(list, '')?.id).toBe('a'));
});
