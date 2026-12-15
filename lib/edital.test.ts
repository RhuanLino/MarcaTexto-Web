import { describe, expect, it } from 'vitest';
import { isUpperText, parseEditalText, parseTopicsText, prettyName } from './edital';

const names = (text: string) => parseEditalText(text).map((b) => b.name);
const nums = (text: string) => parseTopicsText(text).map((t) => t.num);

describe('disciplinas', () => {
  it('# continua valendo, um por disciplina', () => {
    const out = parseEditalText('# Língua Portuguesa\n1 Ortografia\n2 Crase\n# Direito Administrativo\n1 Atos');
    expect(out.map((b) => [b.name, b.topics.length])).toEqual([['Língua Portuguesa', 2], ['Direito Administrativo', 1]]);
  });

  it('# com os tópicos na mesma linha', () => {
    expect(parseEditalText('# Informática: 1 Redes. 2 Segurança.')[0]).toMatchObject({ name: 'Informática', topics: [{ name: 'Redes' }, { name: 'Segurança' }] });
  });

  it('estilo CEBRASPE: NOME EM MAIÚSCULAS: no meio do parágrafo', () => {
    const t = 'LÍNGUA PORTUGUESA: 1 Ortografia oficial. 2 Crase. RACIOCÍNIO LÓGICO: 1 Estruturas lógicas. 2 Lógica sentencial.';
    expect(names(t)).toEqual(['Língua Portuguesa', 'Raciocínio Lógico']);
    expect(parseEditalText(t)[0].topics.map((x) => x.name)).toEqual(['Ortografia oficial', 'Crase']);
  });

  it('linha toda em maiúsculas vira disciplina; títulos de grupo sem tópicos são descartados', () => {
    expect(names('CONHECIMENTOS BÁSICOS\nNOÇÕES DE DIREITO CONSTITUCIONAL\n1 Princípios\n2 Direitos')).toEqual(['Noções de Direito Constitucional']);
  });

  it('título em caixa mista seguido de lista que começa em 1', () => {
    const t = 'Língua Portuguesa\n1. Ortografia.\n2. Crase.\nDireito Constitucional\n1. Princípios.\n2. Direitos.';
    expect(names(t)).toEqual(['Língua Portuguesa', 'Direito Constitucional']);
  });

  it('ignora números de página', () => {
    const out = parseEditalText('INFORMÁTICA\n1 Redes\nPágina 12 de 40\n2 Segurança\n37');
    expect(out[0].topics.map((x) => x.name)).toEqual(['Redes', 'Segurança']);
  });
});

describe('tópicos', () => {
  it('numeração define nível, inclusive 2.1 e 3.1.1', () => {
    const out = parseTopicsText('1 A. 2 B. 2.1 C. 2.2 D. 3 E. 3.1 F. 3.1.1 G.');
    expect(out.map((t) => [t.num, t.level])).toEqual([['1', 1], ['2', 1], ['2.1', 2], ['2.2', 2], ['3', 1], ['3.1', 2], ['3.1.1', 3]]);
  });

  it('não confunde leis e artigos com numeração', () => {
    expect(nums('1 Agentes públicos. 2 Lei nº 8.112/1990 e Lei 9.784 de 1999. 3 Art. 37 da Constituição. 4 Controle.')).toEqual(['1', '2', '3', '4']);
  });

  it('aceita 1. / 1) / 1 - como marcador', () => {
    expect(nums('1. A\n2) B\n3 - C')).toEqual(['1', '2', '3']);
  });

  it('junta linhas quebradas pelo PDF', () => {
    const out = parseTopicsText('1 Compreensão e interpretação de\ntextos de gêneros variados.\n2 Ortografia ofi-\ncial.');
    expect(out.map((t) => t.name)).toEqual(['Compreensão e interpretação de textos de gêneros variados', 'Ortografia oficial']);
  });

  it('sem numeração: um por linha', () => {
    expect(parseTopicsText('Lei 8.112 de 1990\nRegimento interno\nCódigo de ética').map((t) => t.name)).toEqual(['Lei 8.112 de 1990', 'Regimento interno', 'Código de ética']);
  });

  it('sem numeração no mesmo parágrafo: separa por ponto e ponto e vírgula', () => {
    expect(parseTopicsText('Conceitos de internet. Correio eletrônico; procedimentos de backup.').map((t) => t.name))
      .toEqual(['Conceitos de internet', 'Correio eletrônico', 'Procedimentos de backup']);
  });
});

describe('nomes', () => {
  it('maiúsculas viram nome com iniciais maiúsculas, preposições em minúscula', () => {
    expect(prettyName('NOÇÕES DE DIREITO ADMINISTRATIVO:')).toBe('Noções de Direito Administrativo');
    expect(prettyName('Raciocínio Lógico')).toBe('Raciocínio Lógico');
    expect(isUpperText('Língua Portuguesa')).toBe(false);
  });
});
