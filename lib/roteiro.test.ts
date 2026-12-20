import { describe, expect, it } from 'vitest';
import { buildSteps, parseRoteiro, pendingSteps, roteiroPrompt } from './roteiro';

describe('parseRoteiro', () => {
  it('uma parte por linha, limpando o que vem de um chat', () => {
    const chat = 'Aqui está o roteiro:\n\n## Java\n1. **Sintaxe básica**\n2) Orientação a objetos.\n- Coleções\n* [ ] Streams e `lambdas`\n';
    expect(parseRoteiro(chat)).toEqual(['Sintaxe básica', 'Orientação a objetos', 'Coleções', 'Streams e lambdas']);
  });

  it('numeração sem pontuação só sai quando é uma sequência', () => {
    expect(parseRoteiro('1 Sintaxe\n2 Tipos')).toEqual(['Sintaxe', 'Tipos']);
    expect(parseRoteiro('3 pilares da OO\nInterfaces')).toEqual(['3 pilares da OO', 'Interfaces']);
  });

  it('linha única é separada como no edital', () => {
    expect(parseRoteiro('1 Sintaxe. 2 Classes. 3 Exceções.')).toEqual(['Sintaxe', 'Classes', 'Exceções']);
    expect(parseRoteiro('Herança; Polimorfismo')).toEqual(['Herança', 'Polimorfismo']);
  });

  it('ignora linhas vazias e repetidas', () => {
    expect(parseRoteiro('Herança\n\nherança\nInterfaces')).toEqual(['Herança', 'Interfaces']);
    expect(parseRoteiro('')).toEqual([]);
  });
});

describe('partes do tópico', () => {
  let n = 0;
  const uid = () => 'n' + ++n;

  it('mantém o id das partes que continuam na lista', () => {
    const old = [{ id: 'a', name: 'Herança', done: true }, { id: 'b', name: 'Interfaces', done: false }];
    const out = buildSteps(old, ['herança', 'Exceções'], new Set(['herança']), uid);
    expect(out).toEqual([{ id: 'a', name: 'herança', done: true }, { id: 'n1', name: 'Exceções', done: false }]);
    expect(pendingSteps({ steps: out }).map((s) => s.name)).toEqual(['Exceções']);
    expect(pendingSteps({})).toEqual([]);
  });

  it('o pedido leva o contexto do concurso e do bloco', () => {
    const p = roteiroPrompt({ banca: 'CEBRASPE', cargo: '', subject: 'TI', topic: 'Java', notes: '', others: ['SQL'], blockMinutes: 60 }, 'texto');
    expect(p).toContain('Tópico: Java');
    expect(p).toContain('Banca: CEBRASPE');
    expect(p).not.toContain('Cargo:');
    expect(p).toContain('SQL');
    expect(p).toContain('60 minutos');
  });
});
